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
