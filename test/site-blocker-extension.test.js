'use strict'
// 🍅 The site blocker for real: Chromium with the extension loaded, the tracker's focus timer, and a
// "blocked.test" site (mapped to the test server). Start a focus block, and the listed site, opened
// before or after, lands on the extension's 🍅 page; pause, and it opens again.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { startServer, ROOT, SKIP } = require('./prod-server')

// A copy of extension/ whose content script also runs on the local test server.
function extensionCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-blocker-'))
  for (const f of fs.readdirSync(path.join(ROOT, 'extension'))) fs.copyFileSync(path.join(ROOT, 'extension', f), path.join(dir, f))
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))
  m.content_scripts[0].matches = ['http://127.0.0.1/*']
  m.content_scripts[1].matches.push('http://www.youtube.com/*') // the look-alike page is served over http
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m))
  return dir
}

async function until(check, what) {
  for (let i = 0; i < 100; i++) { if (await check()) return; await new Promise(r => setTimeout(r, 100)) }
  assert.fail('timed out waiting for ' + what)
}

test('a listed site opens the 🍅 page during a focus block, open tabs move too, and pause lets it through', { skip: SKIP, timeout: 90000 }, async () => {
  const { chromium } = require('playwright')
  const { server, base } = await startServer()
  const port = new URL(base).port
  const ext = extensionCopy(), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'site-blocker-profile-'))
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext, '--host-resolver-rules=MAP blocked.test 127.0.0.1'],
  })
  try {
    const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
    const id = new URL(sw.url()).host
    const blockedPage = 'chrome-extension://' + id + '/blocked.html#'
    const site = 'http://blocked.test:' + port + '/index.html'
    await sw.evaluate(() => chrome.storage.local.set({ sites: ['blocked.test'] }))
    const saved = () => sw.evaluate(() => chrome.storage.local.get({ until: 0 }))

    // Open before the block: loads as normal.
    const early = await context.newPage()
    await early.goto(site)
    assert.equal(early.url(), site)

    const timer = await context.newPage()
    const errors = []
    timer.on('pageerror', e => errors.push(e.message))
    await timer.goto(base + '/apps/focus.html')
    await timer.click('#btn-start')
    await until(async () => (await saved()).until > Date.now(), 'the extension to hear the block started')

    // The tab that was already open moves to the 🍅 page, keeping its address after the #.
    await until(() => early.url().startsWith(blockedPage), 'the open tab to move')
    assert.equal(early.url(), blockedPage + site)

    // A fresh visit lands there too, with the site's name and the time left.
    const visit = await context.newPage()
    visit.on('pageerror', e => errors.push(e.message))
    await visit.goto(site).catch(() => {})
    await until(() => visit.url().startsWith(blockedPage), 'the visit to be sent to the 🍅 page')
    await until(async () => /\d+:\d\d left/.test(await visit.textContent('#left')), 'the countdown')
    assert.match(await visit.textContent('#text'), /blocked\.test is blocked until/)
    assert.ok(await visit.locator('#open').isHidden(), 'no way through while the block runs')

    // Pause on the timer: blocking stops, the 🍅 page offers the site again, and a new visit loads it.
    await timer.click('#btn-start')
    await until(async () => (await saved()).until === 0, 'the extension to hear the pause')
    await until(() => visit.locator('#open').isVisible(), 'the Open button')
    assert.equal(await visit.getAttribute('#open', 'href'), site)
    const after = await context.newPage()
    await after.goto(site)
    assert.equal(after.url(), site)
    assert.deepEqual(errors, [])
  } finally {
    await context.close(); server.close()
    fs.rmSync(ext, { recursive: true, force: true }); fs.rmSync(profile, { recursive: true, force: true })
  }
})

// Adi (2026-12-22 and again 2026-12-23): a blocked site showed Chrome's "ERR_FILE_NOT_FOUND" page instead
// of the 🍅 page. The cause: the unpacked folder Chrome runs the extension from was gone, while Chrome kept
// the extension and its block rule. This test makes that happen, then checks the tracker says so.
test('when the extension folder is deleted, listed sites hit "file not found" and the focus page warns', { skip: SKIP, timeout: 90000 }, async () => {
  const { chromium } = require('playwright')
  const { server, base } = await startServer()
  const port = new URL(base).port
  const ext = extensionCopy(), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'site-blocker-profile-'))
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext, '--host-resolver-rules=MAP blocked.test 127.0.0.1'],
  })
  try {
    const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
    // The manifest's key pins the ID, so it is the same whatever folder the extension is loaded from.
    assert.equal(new URL(sw.url()).host, 'kpdbnjcpiaboehdippggcllkogkkfohg')
    await sw.evaluate(() => chrome.storage.local.set({ sites: ['blocked.test'] }))
    const timer = await context.newPage()
    const errors = []
    timer.on('pageerror', e => errors.push(e.message))
    await timer.goto(base + '/apps/focus.html')
    await until(() => timer.evaluate(() => document.documentElement.dataset.siteBlocker === 'ok'), 'the health check to pass')
    assert.ok(await timer.locator('#blocker-broken').isHidden(), 'no warning while the folder is there')
    await timer.click('#btn-start')
    await until(async () => (await sw.evaluate(() => chrome.declarativeNetRequest.getDynamicRules())).length === 1, 'the block rule')

    // The folder goes (Downloads cleaned out, or replaced by "pomodoro-site-blocker 2").
    fs.rmSync(ext, { recursive: true, force: true })
    const visit = await context.newPage()
    const failed = await visit.goto('http://blocked.test:' + port + '/index.html').then(() => '', e => e.message)
    assert.match(failed, /ERR_FILE_NOT_FOUND/, 'Chrome still redirects to the 🍅 page, which is gone')

    // Reloading the tracker runs the check again: the red bar shows, and Fix it opens the setup steps.
    await timer.reload()
    await until(() => timer.locator('#blocker-broken').isVisible(), 'the warning')
    await timer.click('#btn-blocker-fix')
    assert.ok(await timer.locator('#blocker-dialog').isVisible())
    assert.match(await timer.textContent('#blocker-dialog'), /Not Downloads/)
    assert.deepEqual(errors, [])
  } finally {
    await context.close(); server.close()
    fs.rmSync(ext, { recursive: true, force: true }); fs.rmSync(profile, { recursive: true, force: true })
  }
})

// Adi (2026-12-21): during a focus block YouTube should keep only search, search results and the video,
// and say that focus mode is on. Checked on a page built from YouTube's own element names.
test('YouTube focus mode keeps search, results, the video and playlists, hides the rest, and shows the label', { skip: SKIP, timeout: 90000 }, async () => {
  const { chromium } = require('playwright')
  const { server, base } = await startServer()
  const port = new URL(base).port
  const ext = extensionCopy(), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'site-blocker-profile-'))
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext, '--host-resolver-rules=MAP www.youtube.com 127.0.0.1'],
  })
  try {
    const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
    const blockedPage = 'chrome-extension://' + new URL(sw.url()).host + '/blocked.html#'
    // Adi (2026-12-21) put youtube.com on his list and YouTube would not open at all. In the 🎯 tier it opens trimmed.
    await sw.evaluate(() => chrome.storage.local.set({ sites: [{ d: 'youtube.com', tier: 'focus' }] }))
    const ytUrl = 'http://www.youtube.com:' + port + '/test/fixtures/youtube.html'
    const yt = await context.newPage()
    const errors = []
    yt.on('pageerror', e => errors.push(e.message))
    await yt.goto(ytUrl)
    const KEPT = ['#search', '.search-result', '.channel-page', 'ytd-playlist-panel-renderer']
    const HIDDEN = ['.home-feed', 'ytd-guide-renderer', '#guide-button', '#related', '#comments', 'ytd-search ytd-shelf-renderer', 'ytd-reel-shelf-renderer', '.ytp-endscreen-content']
    const shown = sel => yt.locator(sel).first().isVisible()
    for (const sel of HIDDEN) assert.ok(await shown(sel), sel + ' shows outside a focus block')

    const timer = await context.newPage()
    await timer.goto(base + '/apps/focus.html')
    await timer.click('#btn-start')
    await until(() => yt.evaluate(() => document.documentElement.hasAttribute('data-pomodoro-focus')), 'focus mode to turn on')
    assert.equal(yt.url(), ytUrl, 'the listed YouTube tab stays on YouTube')
    assert.match(await yt.evaluate(() => getComputedStyle(document.querySelector('ytd-browse[page-subtype="home"]'), '::before').content), /Search for the lesson you need/, 'the home page says what to do')
    const fresh = await context.newPage()
    await fresh.goto(ytUrl)
    assert.equal(fresh.url(), ytUrl, 'a fresh visit to a listed YouTube opens, in focus mode')
    await until(() => fresh.evaluate(() => document.documentElement.hasAttribute('data-pomodoro-focus')), 'focus mode on the fresh visit')
    await fresh.close()
    for (const sel of HIDDEN) assert.ok(!(await shown(sel)), sel + ' is hidden in focus mode')
    for (const sel of KEPT) assert.ok(await shown(sel), sel + ' stays in focus mode')
    await until(async () => /^🍅 Focus mode is on · \d+:\d\d left$/.test(await yt.textContent('#pomodoro-focus-label')), 'the label')
    assert.ok(await shown('#pomodoro-focus-label'))

    // Moved to the 🚫 tier mid-block, YouTube is blocked like any other site...
    await sw.evaluate(() => chrome.storage.local.set({ sites: [{ d: 'youtube.com', tier: 'full' }] }))
    await until(() => yt.url().startsWith(blockedPage), 'the YouTube tab to move to the 🍅 page')
    // ...and back in the 🎯 tier, it opens again in focus mode.
    await sw.evaluate(() => chrome.storage.local.set({ sites: [{ d: 'youtube.com', tier: 'focus' }] }))
    await until(async () => (await sw.evaluate(() => chrome.declarativeNetRequest.getDynamicRules())).length === 0, 'the block rule to lift')
    await yt.goto(ytUrl)
    assert.equal(yt.url(), ytUrl)
    await until(() => yt.evaluate(() => document.documentElement.hasAttribute('data-pomodoro-focus')), 'focus mode to come back')

    // Pausing the timer ends it.
    await timer.click('#btn-start')
    await until(async () => !(await yt.evaluate(() => document.documentElement.hasAttribute('data-pomodoro-focus'))), 'the pause to end focus mode')
    for (const sel of HIDDEN) assert.ok(await shown(sel), sel + ' shows again after the pause')
    assert.deepEqual(errors, [])
  } finally {
    await context.close(); server.close()
    fs.rmSync(ext, { recursive: true, force: true }); fs.rmSync(profile, { recursive: true, force: true })
  }
})

test('the popup adds sites with a tier, offers focus mode only where a site has one, and changes a tier in place', { skip: SKIP, timeout: 90000 }, async () => {
  const { chromium } = require('playwright')
  const ext = extensionCopy(), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'site-blocker-profile-'))
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext],
  })
  try {
    const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
    const popup = await context.newPage()
    const errors = []
    popup.on('pageerror', e => errors.push(e.message))
    await popup.goto('chrome-extension://' + new URL(sw.url()).host + '/popup.html')
    const sites = () => sw.evaluate(() => chrome.storage.local.get({ sites: [] }).then(s => s.sites))

    await popup.fill('#site', 'https://www.YouTube.com/watch?v=1')
    assert.equal(await popup.inputValue('#tier'), 'focus', 'typing YouTube picks focus mode')
    await popup.click('#add button[type=submit]')
    await popup.fill('#site', 'reddit.com')
    assert.equal(await popup.inputValue('#tier'), 'full')
    await popup.click('#add button[type=submit]')
    await until(async () => (await sites()).length === 2, 'both sites to save')
    assert.deepEqual(await sites(), [{ d: 'reddit.com', tier: 'full' }, { d: 'youtube.com', tier: 'focus' }])

    // Focus mode for a site that has none is refused with a reason.
    await popup.fill('#site', 'x.com')
    await popup.selectOption('#tier', 'focus')
    await popup.click('#add button[type=submit]')
    assert.match(await popup.textContent('#error'), /YouTube only/)
    assert.equal((await sites()).length, 2)

    // Each row has its tier; reddit can't pick focus mode; YouTube can switch to a full block.
    await until(async () => (await popup.locator('#list li').count()) === 2, 'the list to draw')
    assert.ok(await popup.locator('#list li', { hasText: 'reddit.com' }).locator('option[value=focus]').isDisabled())
    await popup.locator('#list li', { hasText: 'youtube.com' }).locator('select').selectOption('full')
    await until(async () => (await sites()).find(e => e.d === 'youtube.com').tier === 'full', 'the tier change to save')
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
    fs.rmSync(ext, { recursive: true, force: true }); fs.rmSync(profile, { recursive: true, force: true })
  }
})
