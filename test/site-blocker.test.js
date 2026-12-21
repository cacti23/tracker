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
const core = sandbox(['js/dates.js', 'apps/focus-core.js', 'extension/rules.js'])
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

// A fake of the few chrome.* calls the service worker makes, with storage that fires onChanged like Chrome's.
function fakeChrome(now) {
  const store = {}, listeners = {}, log = { rules: [], badge: '', alarms: {} }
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
    runtime: { onMessage: on('message'), onStartup: on('startup'), onInstalled: on('installed') },
  }
  // Chrome runs each file on its own (importScripts loads rules.js first), so the vm does too.
  sandbox(['extension/rules.js', 'extension/background.js'], { chrome, Date: { now: () => now.t }, Number, importScripts: () => {} })
  return { store, listeners, log }
}

test('the service worker blocks the listed sites while a block runs, and unblocks when its alarm fires', () => {
  const now = { t: 1000 }
  const { store, listeners, log } = fakeChrome(now)
  listeners.installed()
  assert.deepEqual(log.rules, [], 'nothing blocked at install')

  store.sites = ['youtube.com', 'x.com']
  listeners.message({ type: 'focus', until: 1000 + 25 * MIN })
  assert.equal(log.rules.length, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(log.rules[0].action)), { type: 'block' })
  assert.deepEqual([...log.rules[0].condition.requestDomains], ['youtube.com', 'x.com'])
  assert.equal(log.badge, 'ON')
  assert.equal(log.alarms['focus-end'], 1000 + 25 * MIN, 'an alarm ends it even if the tracker tab is closed')

  now.t = 1000 + 25 * MIN
  listeners.alarm({ name: 'focus-end' })
  assert.deepEqual(log.rules, [], 'unblocked when the block ends')
  assert.equal(log.badge, '')
  assert.equal(store.until, 0)
})

test('pausing or skipping on the tracker unblocks at once, and popup edits apply mid-block', () => {
  const now = { t: 1000 }
  const { store, listeners, log } = fakeChrome(now)
  store.sites = ['youtube.com']
  listeners.message({ type: 'focus', until: 1000 + 25 * MIN })
  assert.equal(log.rules.length, 1)

  store.sites = ['youtube.com', 'reddit.com']
  listeners.changed()
  assert.deepEqual([...log.rules[0].condition.requestDomains], ['youtube.com', 'reddit.com'])

  listeners.message({ type: 'focus', until: 0 })
  assert.deepEqual(log.rules, [])
  assert.deepEqual(log.alarms, {})
})

test('a block that ended while Chrome was closed is not blocking when Chrome starts again', () => {
  const now = { t: 1000 }
  const { store, listeners, log } = fakeChrome(now)
  Object.assign(store, { sites: ['youtube.com'], until: 2000 })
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
})

test('the manifest is MV3, runs on the live tracker only, and asks for no access to other sites', () => {
  const m = JSON.parse(read('extension/manifest.json'))
  assert.equal(m.manifest_version, 3)
  assert.deepEqual(m.content_scripts[0].matches, ['https://tracker-roan-nine.vercel.app/*'])
  assert.deepEqual(m.content_scripts[0].js, ['rules.js', 'content.js'])
  assert.deepEqual(m.permissions.sort(), ['alarms', 'declarativeNetRequest', 'storage'])
  assert.equal(m.host_permissions, undefined)
  for (const f of [m.background.service_worker, m.action.default_popup, ...m.content_scripts[0].js]) {
    assert.ok(fs.existsSync(path.join(ROOT, 'extension', f)), f + ' is missing')
  }
  // MV3 extension pages refuse inline scripts, so the popup must load its code from files.
  assert.doesNotMatch(read('extension/popup.html'), /<script>(?!<)/)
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
  for (const id of ['btn-blocker-setup', 'btn-blocker-hide', 'blocker-show', 'btn-blocker-steps', 'blocker-dialog']) assert.match(html, new RegExp('id="' + id + '"'), id)
  assert.match(html, /href="pomodoro-site-blocker\.zip" download/)
  assert.match(html, /Load unpacked/)
  assert.doesNotMatch(html, /<details class="blocker"/, 'the old card at the bottom is gone')
  // Hidden per device: the extension is installed per browser, so the key must not sync.
  assert.match(js, /const BLOCKER_HIDDEN = 'focus-blocker-hidden-v1'/)
  assert.ok(!read('js/notebook/main.js').includes('focus-blocker-hidden-v1'))
  // The Settings row has no name, so the settings form must skip it rather than save s[''].
  assert.match(js, /if \(!el\.name\) return/)
})

test('in a browser: ✕ hides the banner, it stays hidden after a reload, and Settings brings it back', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/apps/focus.html')
    const banner = page.locator('#blocker-banner')
    assert.ok(await banner.isVisible())
    await page.click('#btn-blocker-setup')
    assert.ok(await page.locator('#blocker-dialog').isVisible())
    await page.locator('#blocker-dialog .ok').click()
    await page.click('#btn-blocker-hide')
    assert.ok(!(await banner.isVisible()))
    await page.reload()
    assert.ok(!(await banner.isVisible()), 'stays hidden after a reload')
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
