'use strict'
// 🍅 Pomodoro site blocker (Adi, 2026-12-21): a Chrome extension in extension/ that blocks the sites on
// its list while a focus block runs on the tracker's timer. These tests run its rules and its service
// worker in a vm with a fake `chrome`, next to the real FocusCore, so a timer change can't break it quietly.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { startServer, openBrowser, SKIP } = require('./prod-server')

const ROOT = path.join(__dirname, '..')
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8')
const MIN = 60000

function sandbox(files, extra) {
  const sb = Object.assign({}, extra)
  vm.createContext(sb)
  for (const f of files) vm.runInContext(read(f), sb)
  return sb
}
const core = sandbox(['js/dates.js', 'apps/focus-core.js', 'extension/rules.js'], { URL })
const C = core.FocusCore, R = core.BlockerRules

test('the extension reads the same localStorage key the timer writes', () => {
  assert.equal(R.STATE_KEY, C.KEYS.state)
})

test('blocking is on only while a focus block runs, and ends with the block', () => {
  const set = C.settings(), now = Date.now()
  const idle = C.state({}, set, now)
  assert.equal(R.blockUntil(idle, now), 0, 'idle timer')
  const running = C.start(idle, set, now)
  assert.equal(R.blockUntil(running, now), now + 25 * MIN, 'focus block running')
  assert.equal(R.blockUntil(running, now + 25 * MIN), 0, 'its time ran out')
  assert.equal(R.blockUntil(C.pause(running, set, now + MIN), now + MIN), 0, 'paused')
  const brk = C.start(C.advance(running, set, now + 25 * MIN, true).state, set, now + 25 * MIN)
  assert.equal(brk.mode, 'short')
  assert.equal(R.blockUntil(brk, now + 26 * MIN), 0, 'break running')
  for (const bad of [null, 'x', [], { mode: 'focus', status: 'running', endAt: 'soon' }]) assert.equal(R.blockUntil(bad, now), 0)
})

test('what is typed in the popup becomes a bare domain, or nothing', () => {
  assert.equal(R.cleanDomain('youtube.com'), 'youtube.com')
  assert.equal(R.cleanDomain('  https://www.YouTube.com/watch?v=1 '), 'youtube.com')
  assert.equal(R.cleanDomain('http://m.reddit.com:443/r/x'), 'm.reddit.com')
  assert.equal(R.cleanDomain('x.com#top'), 'x.com')
  for (const bad of ['', 'youtube', 'not a site', 'https://', '<b>.com']) assert.equal(R.cleanDomain(bad), '', bad)
})

test('a host is listed when it is a listed site or one of its subdomains, never a look-alike', () => {
  const sites = ['youtube.com', 'x.com']
  for (const h of ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'X.com']) assert.ok(R.isListed(h, sites), h)
  for (const h of ['notyoutube.com', 'youtube.co', 'max.com', '']) assert.ok(!R.isListed(h, sites), h)
})

// Adi (2026-12-21): two tiers per site. 🚫 full block: the site doesn't open. 🎯 focus mode: it opens with
// distractions hidden (YouTube only for now). Listing youtube.com used to shut YouTube completely.
test('each listed site has a tier, and older bare-domain lists read the way they used to', () => {
  const plain = v => JSON.parse(JSON.stringify(v))
  assert.deepEqual(plain(R.entries({ sites: [{ d: 'reddit.com', tier: 'full' }, { d: 'youtube.com', tier: 'focus' }] })),
    [{ d: 'reddit.com', tier: 'full' }, { d: 'youtube.com', tier: 'focus' }])
  assert.deepEqual(plain(R.entries({ sites: [{ d: 'reddit.com', tier: 'focus' }] })), [{ d: 'reddit.com', tier: 'full' }], 'only YouTube has a focus mode')
  assert.deepEqual(plain(R.entries({ sites: ['youtube.com', 'reddit.com'] })), [{ d: 'youtube.com', tier: 'focus' }, { d: 'reddit.com', tier: 'full' }], 'bare youtube.com reads as focus mode')
  assert.deepEqual(plain(R.entries({ sites: ['youtube.com'], ytFocus: false })), [{ d: 'youtube.com', tier: 'full' }], 'unless the old switch was off')
  assert.deepEqual(plain(R.entries({ sites: [null, 7, { tier: 'full' }] })), [])
  assert.deepEqual(plain(R.entries(null)), [])
  assert.ok(R.hasFocusMode('youtube.com') && R.hasFocusMode('m.youtube.com') && !R.hasFocusMode('notyoutube.com'))
})

test('only full-block sites go to the 🍅 page, and YouTube focus mode needs YouTube in the focus tier and a running block', () => {
  const now = 1000, until = now + MIN
  const sites = [{ d: 'youtube.com', tier: 'focus' }, { d: 'reddit.com', tier: 'full' }, { d: 'notyoutube.com', tier: 'full' }]
  assert.deepEqual([...R.blockedSites({ sites })], ['reddit.com', 'notyoutube.com'])
  assert.deepEqual([...R.blockedSites({ sites: [{ d: 'youtube.com', tier: 'full' }] })], ['youtube.com'], 'full-block YouTube is blocked like any site')
  assert.ok(R.youtubeFocus({ until, sites }, now))
  assert.ok(!R.youtubeFocus({ until: 0, sites }, now), 'no block running')
  assert.ok(!R.youtubeFocus({ until: now - 1, sites }, now), 'block ended')
  assert.ok(!R.youtubeFocus({ until, sites: [{ d: 'reddit.com', tier: 'full' }] }, now), 'YouTube not listed: left alone')
  assert.ok(!R.youtubeFocus({ until, sites: [{ d: 'youtube.com', tier: 'full' }] }, now), 'full block wins')
  assert.ok(!R.youtubeFocus(null, now))
})

test('the blocked page only offers a plain web address back', () => {
  assert.equal(R.originalUrl('#https://www.youtube.com/watch?v=1#t=5').href, 'https://www.youtube.com/watch?v=1#t=5')
  for (const bad of ['', '#', '#javascript:alert(1)', '#chrome://settings', '#not a url']) assert.equal(R.originalUrl(bad), null, bad)
})

// A fake of the few chrome.* calls the service worker makes, with storage that fires onChanged like Chrome's.
function fakeChrome(now) {
  const store = {}, listeners = {}, log = { rules: [], badge: '', alarms: {}, moved: [] }
  const tabs = [{ id: 7, url: 'https://www.reddit.com/r/all' }, { id: 8, url: 'https://notreddit.com/' }, { id: 9, url: 'https://github.com/' }, { id: 10, url: 'https://www.youtube.com/watch?v=1' }]
  const on = name => ({ addListener: fn => { listeners[name] = fn } })
  const chrome = {
    storage: { local: {
      get: (defaults, cb) => cb(Object.assign({}, defaults, store)),
      set: (obj, cb) => { Object.assign(store, obj); listeners.changed && listeners.changed(); cb && cb() },
    }, onChanged: on('changed') },
    declarativeNetRequest: { updateDynamicRules: ({ removeRuleIds, addRules }) => {
      log.rules = log.rules.filter(r => !removeRuleIds.includes(r.id)).concat(addRules)
    } },
    action: { setBadgeText: ({ text }) => { log.badge = text }, setBadgeBackgroundColor: () => {} },
    alarms: { create: (name, { when }) => { log.alarms[name] = when }, clear: name => { delete log.alarms[name] }, onAlarm: on('alarm') },
    runtime: { onMessage: on('message'), onStartup: on('startup'), onInstalled: on('installed'), getURL: f => 'chrome-extension://abc/' + f },
    // Chrome's url patterns, roughly: "*://d/*" or "*://*.d/*" against the tab's host.
    tabs: {
      query: ({ url }, cb) => cb(tabs.filter(t => url.some(p => {
        const host = new URL(t.url).hostname, d = p.replace(/^\*:\/\/(\*\.)?/, '').replace(/\/\*$/, '')
        return p.includes('://*.') ? host.endsWith('.' + d) : host === d
      }))),
      update: (id, { url }) => log.moved.push([id, url]),
      onUpdated: on('tabUpdated'),
    },
  }
  // Chrome runs each file on its own (importScripts loads rules.js first), so the vm does too.
  sandbox(['extension/rules.js', 'extension/background.js'], { chrome, URL, Date: { now: () => now.t }, Number, importScripts: () => {} })
  return { store, listeners, log }
}

test('the service worker blocks the listed sites while a block runs, and unblocks when its alarm fires', () => {
  const now = { t: 1000 }
  const { store, listeners, log } = fakeChrome(now)
  listeners.installed()
  assert.deepEqual(log.rules, [], 'nothing blocked at install')

  store.sites = ['reddit.com', 'x.com']
  listeners.message({ type: 'focus', until: 1000 + 25 * MIN })
  assert.equal(log.rules.length, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(log.rules[0].action)),
    { type: 'redirect', redirect: { regexSubstitution: 'chrome-extension://abc/blocked.html#\\1' } }, 'the 🍅 page, with the asked-for address after #')
  assert.equal(log.rules[0].condition.regexFilter, '^(https?://.*)$')
  assert.deepEqual(log.moved, [[7, 'chrome-extension://abc/blocked.html#https://www.reddit.com/r/all']], 'an already open listed tab moves to the 🍅 page; a look-alike host does not')
  assert.deepEqual([...log.rules[0].condition.requestDomains], ['reddit.com', 'x.com'])
  assert.equal(log.badge, 'ON')
  assert.equal(log.alarms['focus-end'], 1000 + 25 * MIN, 'an alarm ends it even if the tracker tab is closed')

  now.t = 1000 + 25 * MIN
  listeners.alarm({ name: 'focus-end' })
  assert.deepEqual(log.rules, [], 'unblocked when the block ends')
  assert.equal(log.badge, '')
  assert.equal(store.until, 0)
})

test('YouTube in the focus tier stays out of the block rule, and in the full tier is blocked', () => {
  const now = { t: 1000 }
  const { store, listeners, log } = fakeChrome(now)
  store.sites = [{ d: 'youtube.com', tier: 'focus' }, { d: 'reddit.com', tier: 'full' }]
  listeners.message({ type: 'focus', until: 1000 + 25 * MIN })
  assert.deepEqual([...log.rules[0].condition.requestDomains], ['reddit.com'])
  assert.deepEqual(log.moved.map(m => m[0]), [7], 'the open reddit tab moves; the YouTube tab stays where it is')
  store.sites = [{ d: 'youtube.com', tier: 'full' }, { d: 'reddit.com', tier: 'full' }]
  listeners.changed()
  assert.deepEqual([...log.rules[0].condition.requestDomains], ['youtube.com', 'reddit.com'])
  assert.ok(log.moved.some(m => m[0] === 10), 'now the YouTube tab moves to the 🍅 page')
  // Only YouTube, in the focus tier: no block rule at all, though the block runs.
  store.sites = [{ d: 'youtube.com', tier: 'focus' }]
  listeners.changed()
  assert.deepEqual(log.rules, [])
  assert.equal(log.badge, 'ON')
})

test('pausing or skipping on the tracker unblocks at once, and popup edits apply mid-block', () => {
  const now = { t: 1000 }
  const { store, listeners, log } = fakeChrome(now)
  store.sites = ['x.com']
  listeners.message({ type: 'focus', until: 1000 + 25 * MIN })
  assert.equal(log.rules.length, 1)

  store.sites = ['x.com', 'reddit.com']
  listeners.changed()
  assert.deepEqual([...log.rules[0].condition.requestDomains], ['x.com', 'reddit.com'])

  listeners.message({ type: 'focus', until: 0 })
  assert.deepEqual(log.rules, [])
  assert.deepEqual(log.alarms, {})
})

test('a block that ended while Chrome was closed is not blocking when Chrome starts again', () => {
  const now = { t: 1000 }
  const { store, listeners, log } = fakeChrome(now)
  Object.assign(store, { sites: ['reddit.com'], until: 2000 })
  now.t = 5000
  listeners.startup()
  assert.deepEqual(log.rules, [])
})

test('the content script tells the extension only when blocking turns on or off', () => {
  const sent = [], ls = {}, timers = []
  sandbox(['extension/rules.js', 'extension/content.js'], {
    chrome: { runtime: { sendMessage: m => sent.push(m) } },
    localStorage: { getItem: k => (k in ls ? ls[k] : null) },
    setInterval: fn => { timers.push(fn); return 1 }, clearInterval: () => {},
    // Every storage listener hears the event (the list sync adds a second one).
    window: { addEventListener: (type, fn) => { if (type === 'storage') { const prev = timers.storage; timers.storage = e => { if (prev) prev(e); fn(e) } } } },
    Date, JSON,
  })
  assert.deepEqual(sent.map(m => m.until), [0], 'reports off on load')
  timers[0]()
  assert.equal(sent.length, 1, 'no repeat while nothing changed')
  const end = Date.now() + 25 * MIN
  ls['focus-state-v1'] = JSON.stringify({ mode: 'focus', status: 'running', endAt: end, startedAt: Date.now() })
  timers[0]()
  assert.deepEqual(sent.map(m => m.until), [0, end])
  ls['focus-state-v1'] = JSON.stringify({ mode: 'focus', status: 'paused', leftMs: MIN, startedAt: Date.now() })
  timers[0]()
  assert.deepEqual(sent.map(m => m.until), [0, end, 0])
  // A Start in another tracker tab arrives as a storage event, without waiting for the next tick.
  ls['focus-state-v1'] = JSON.stringify({ mode: 'focus', status: 'running', endAt: end, startedAt: Date.now() })
  timers.storage({ key: 'focus-state-v1' })
  assert.deepEqual(sent.map(m => m.until), [0, end, 0, end])
})

test('the icons are real PNGs of the sizes the manifest names, and match their drawing script', () => {
  const { png, SIZES } = require('../scripts/build-extension-icons.js')
  for (const size of SIZES) {
    const file = fs.readFileSync(path.join(ROOT, 'extension', 'icon-' + size + '.png'))
    assert.equal(file.toString('latin1', 1, 4), 'PNG')
    assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [size, size])
    assert.ok(file.equals(png(size)), 'icon-' + size + '.png is out of date: run node scripts/build-extension-icons.js')
  }
})

test('the manifest is MV3, its content script runs on the live tracker only, and every file it names exists', () => {
  const m = JSON.parse(read('extension/manifest.json'))
  assert.equal(m.manifest_version, 3)
  assert.deepEqual(m.content_scripts[0].matches, ['https://tracker-roan-nine.vercel.app/*'])
  assert.deepEqual(m.content_scripts[0].js, ['rules.js', 'content.js'])
  assert.deepEqual(m.permissions.sort(), ['alarms', 'declarativeNetRequest', 'storage'])
  // Sending a listed site to the 🍅 page (a redirect) and moving already open tabs both need site access.
  assert.deepEqual(m.host_permissions, ['<all_urls>'])
  assert.deepEqual(m.web_accessible_resources[0].resources, ['blocked.html'])
  // YouTube focus mode runs on YouTube only, from the page's first moment so nothing flashes.
  assert.deepEqual(m.content_scripts[1], { matches: ['https://www.youtube.com/*', 'https://youtube.com/*'], js: ['rules.js', 'youtube.js'], css: ['youtube.css'], run_at: 'document_start' })
  // Its hiding rules only bite while focus mode marks the page.
  for (const rule of read('extension/youtube.css').replace(/\/\*[^]*?\*\//g, '').split('{')[0].split(',')) assert.match(rule.trim(), /^html\[data-pomodoro-focus\] /, rule.trim())
  for (const f of [m.background.service_worker, m.action.default_popup, ...m.content_scripts.flatMap(c => [...c.js, ...(c.css || [])]), ...Object.values(m.icons), 'blocked.html', 'blocked.js', 'blocked.css']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'extension', f)), f + ' is missing')
  }
  // MV3 extension pages refuse inline scripts, so the popup must load its code from files.
  for (const page of ['popup.html', 'blocked.html']) assert.doesNotMatch(read('extension/' + page), /<script>(?!<)/, page)
})

test('the download on the focus page is the current extension folder', () => {
  const { build, OUT } = require('../scripts/build-extension-zip.js')
  assert.ok(build().equals(fs.readFileSync(OUT)), 'apps/pomodoro-site-blocker.zip is out of date: run node scripts/build-extension-zip.js')
})

// Adi (2026-12-21): the first card sat folded at the bottom where nobody saw it. It is now a slim banner
// under the title, with ✕ to hide it; Settings brings it back and opens the steps.
test('the focus page shows the site blocker banner near the top, with set up and hide', () => {
  const html = read('apps/focus.html'), js = read('apps/focus.js')
  const banner = html.indexOf('id="blocker-banner"')
  assert.ok(banner > 0 && banner < html.indexOf('class="timer-card"'), 'the banner sits above the timer')
  for (const id of ['btn-blocker-setup', 'btn-blocker-hide', 'btn-blocker-mini', 'blocker-show', 'btn-blocker-steps', 'blocker-dialog']) assert.match(html, new RegExp('id="' + id + '"'), id)
  assert.match(html, /href="pomodoro-site-blocker\.zip" download/)
  assert.match(html, /Load unpacked/)
  assert.doesNotMatch(html, /<details class="blocker"/, 'the old card at the bottom is gone')
  // Hidden per device: the extension is installed per browser, so the key must not sync.
  assert.match(js, /const BLOCKER_HIDDEN = 'focus-blocker-hidden-v1'/)
  assert.ok(!read('js/notebook/main.js').includes('focus-blocker-hidden-v1'))
  // The Settings row has no name, so the settings form must skip it rather than save s[''].
  assert.match(js, /if \(!el\.name\) return/)
})

test('in a browser: ✕ folds the banner into a 🔒 button that brings it back, it stays folded after a reload, and Settings brings it back too', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/apps/focus.html')
    const banner = page.locator('#blocker-banner')
    assert.ok(await banner.isVisible())
    const { textH, lineH } = await page.evaluate(() => {
      const t = document.querySelector('.bb-text')
      return { textH: t.getBoundingClientRect().height, lineH: parseFloat(getComputedStyle(t).lineHeight) || 20 }
    })
    assert.ok(textH < lineH * 1.5, 'the banner text fits on one line on a computer (' + textH + 'px)')
    await page.click('#btn-blocker-setup')
    assert.ok(await page.locator('#blocker-dialog').isVisible())
    await page.locator('#blocker-dialog .ok').click()
    const mini = page.locator('#btn-blocker-mini')
    assert.ok(!(await mini.isVisible()), 'no 🔒 button while the banner shows')
    await page.click('#btn-blocker-hide')
    assert.ok(!(await banner.isVisible()))
    assert.ok(await mini.isVisible(), '✕ folds the banner into the 🔒 button, it never goes away')
    await mini.click()
    assert.ok(await banner.isVisible(), 'the 🔒 button brings the banner back')
    await page.click('#btn-blocker-hide')
    await page.reload()
    assert.ok(!(await banner.isVisible()), 'stays folded after a reload')
    assert.ok(await mini.isVisible(), 'the 🔒 button is still there after a reload')
    await page.click('#btn-settings')
    assert.equal(await page.locator('#blocker-show').isChecked(), false)
    await page.locator('#blocker-show').check()
    await page.locator('#settings .ok').click()
    assert.ok(await banner.isVisible(), 'Settings brings it back')
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('focus-settings-v1') || '{}'))
    assert.ok(!('' in saved), 'the row did not leak into the timer settings')
    assert.deepEqual(errors, [])
  } finally { await browser.close(); server.close() }
})

// Adi (2026-12-24): a new Chrome or computer should get the blocked list back without setting every
// site again. The list is kept in the tracker's synced storage too, and the newer copy wins.
test('the blocked list syncs through the tracker: the newer copy wins, and nothing is pushed over a real list', () => {
  const list = [{ d: 'reddit.com', tier: 'full' }]
  assert.equal(R.SITES_KEY, 'site-blocker-sites-v1')
  assert.equal(R.sitesSync({ sites: [], updated: 0 }, { sites: list, updated: 5 }), 'pull', 'a fresh install takes the synced list')
  assert.equal(R.sitesSync({ sites: list, updated: 9 }, { sites: [], updated: 5 }), 'push', 'a newer edit here goes up')
  assert.equal(R.sitesSync({ sites: list, updated: 5 }, { sites: list, updated: 5 }), 'none')
  assert.equal(R.sitesSync({ sites: list, updated: 0 }, null), 'push', 'a list from before this sync goes up once')
  assert.equal(R.sitesSync({ sites: [], updated: 0 }, null), 'none', 'an empty fresh install pushes nothing over the cloud copy')
  assert.equal(R.sitesSync({ sites: list, updated: 0 }, { sites: [], updated: 1 }), 'pull', 'any stamped copy beats a never-edited one')
  assert.equal(R.sitesSync({ sites: list, updated: 3 }, { bad: true }), 'push', 'a broken tracker copy is replaced')
})

test('the tracker syncs the blocked list with the rest of the notebook', () => {
  assert.match(read('js/notebook/main.js'), /'site-blocker-sites-v1'/)
})

// Adi (2026-12-24): a fresh install should already have his blocked sites, which he can still remove.
test('a first install starts with Adi\'s list, and an existing or emptied list is left alone', () => {
  const plain = v => JSON.parse(JSON.stringify(v))
  const first = plain(R.startingSites({}))
  assert.deepEqual(first.map(e => e.d), ['beastlife.in', 'claude.ai', 'instagram.com', 'linkedin.com', 'mail.google.com', 'netflix.com', 'news.google.com', 'propertyguru.com.sg', 'web.whatsapp.com', 'youtube.com'])
  assert.deepEqual(first.filter(e => e.tier === 'focus').map(e => e.d), ['youtube.com'])
  assert.equal(R.startingSites({ sites: [] }), null, 'an emptied list stays empty')
  assert.equal(R.startingSites({ sites: [{ d: 'x.com', tier: 'full' }] }), null)
  for (const e of first) assert.equal(R.cleanDomain(e.d), e.d, e.d + ' is a clean domain')
  // Saved with no edit time, so a synced list from the tracker always replaces it.
  assert.equal(R.sitesSync({ sites: first, updated: 0 }, { sites: [], updated: 1 }), 'pull')
})

// Adi (2026-12-25): with Gmail listed, the open tab moved to the 🍅 page, but a new tab with the same
// link opened Gmail. Gmail's own service worker serves the page from its cache, which Chrome's block
// rule never sees, so the service worker also moves any tab that lands on a listed site.
test('a new tab on a listed site moves to the 🍅 page during a block, even with a full link and #fragment', () => {
  const now = { t: 1000 }
  const { store, listeners, log } = fakeChrome(now)
  assert.equal(R.cleanDomain('https://mail.google.com/mail/u/0/#inbox'), 'mail.google.com', 'a pasted link saves as its site')
  store.sites = [{ d: 'mail.google.com', tier: 'full' }]
  listeners.tabUpdated(11, { url: 'https://mail.google.com/mail/u/0/#inbox' })
  assert.deepEqual(log.moved, [], 'no block running: Gmail opens')

  listeners.message({ type: 'focus', until: 1000 + 25 * MIN })
  log.moved.length = 0
  listeners.tabUpdated(11, { url: 'https://mail.google.com/mail/u/0/#inbox' })
  listeners.tabUpdated(12, { status: 'complete' })
  listeners.tabUpdated(13, { url: 'https://www.google.com/search?q=mail.google.com' })
  listeners.tabUpdated(14, { url: 'chrome-extension://abc/blocked.html#https://mail.google.com/' })
  assert.deepEqual(log.moved, [[11, 'chrome-extension://abc/blocked.html#https://mail.google.com/mail/u/0/#inbox']],
    'only the Gmail tab moves: not a tab with no new address, another site, or the 🍅 page itself')
  assert.equal(R.isListedUrl('https://evilmail.google.com.example/', ['mail.google.com']), false, 'a look-alike host is not listed')
})
