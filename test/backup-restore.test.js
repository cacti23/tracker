'use strict'
// Launch review 2026-11-30: people who never sign in have only this browser's copy of their
// progress, so Privacy & data offers a backup file and a restore. The file must never carry the
// GitHub token or sync bookkeeping, and a restore asks for a second tap before replacing anything.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const { startServer, openBrowser, SKIP } = require('./prod-server')

test('download a backup, wipe the browser, restore it', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/dsa/privacy.html')
    await page.evaluate(() => {
      localStorage.setItem('dsa-progress-v1', '{"1":"solved"}')
      localStorage.setItem('dsa-notes-v1', '{"1":"two pointers <b>"}')
      localStorage.setItem('tracker-sync-token', 'ghu_secret')
      localStorage.setItem('dsa-presync', 'old')
    })
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#backupBtn')])
    const file = await dl.path()
    const backup = JSON.parse(fs.readFileSync(file, 'utf8'))
    assert.equal(backup.app, 'interview-prep-hub')
    assert.deepEqual(Object.keys(backup.data).sort(), ['dsa-notes-v1', 'dsa-progress-v1'])
    assert.ok(!fs.readFileSync(file, 'utf8').includes('ghu_secret'))

    await page.evaluate(() => { localStorage.setItem('dsa-progress-v1', '{}'); localStorage.setItem('dsa-extra', 'x') })
    await page.setInputFiles('#restoreFile', file)
    await page.waitForFunction(() => /Tap again/.test(document.getElementById('restoreBtn').textContent))
    assert.equal(await page.evaluate(() => localStorage.getItem('dsa-progress-v1')), '{}', 'nothing changes before the second tap')
    await page.route('**/', r => r.fulfill({ body: 'hub' }))   // the restore reloads the hub
    await page.click('#restoreBtn')
    await page.waitForURL(base + '/')
    const after = await page.evaluate(() => [localStorage.getItem('dsa-progress-v1'), localStorage.getItem('dsa-extra'), localStorage.getItem('tracker-sync-token')])
    assert.deepEqual(after, ['{"1":"solved"}', null, 'ghu_secret'], 'restored, extras removed, sign-in kept')
    assert.deepEqual(errors, [])
  } finally { await browser.close(); server.close() }
})

test('a file that is not a hub backup is refused', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    await page.goto(base + '/dsa/privacy.html')
    await page.setInputFiles('#restoreFile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') })
    await page.waitForFunction(() => /not an Interview Prep Hub backup/.test(document.getElementById('backupResult').textContent))
    assert.match(await page.textContent('#restoreBtn'), /Restore from file/)
  } finally { await browser.close(); server.close() }
})

test('the dashboard nudges a signed-out user with 10+ solved toward a backup', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    await page.goto(base + '/index.html')
    await page.waitForSelector('.dash-today')
    assert.equal(await page.locator('.dash-backup').count(), 0, 'a new user sees no nudge')
    await page.evaluate(() => {
      const keys = []
      for (const t of TOPICS) { const m = TOPIC_MODULES[t.key]; if (m) keys.push(...Object.keys(m.questions)) }
      const p = {}; keys.slice(0, 12).forEach(k => { p[k] = { status: 'Solved' } })
      localStorage.setItem('dsa-progress-v1', JSON.stringify(p))
    })
    await page.reload(); await page.waitForSelector('.dash-today')
    assert.match(await page.textContent('.dash-backup'), /live only in this browser/)
    await page.evaluate(() => localStorage.setItem('tracker-sync-token', 'ghu_x'))
    await page.reload(); await page.waitForSelector('.dash-today')
    assert.equal(await page.locator('.dash-backup').count(), 0, 'signed in: the gist is the backup')
  } finally { await browser.close(); server.close() }
})
