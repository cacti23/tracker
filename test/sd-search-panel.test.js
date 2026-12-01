'use strict'
// Adi, 2026-11-30: searching "norm" in System Design listed 30 note matches first, and the glossary
// terms (Normalize vs denormalize) sat under all of them. Glossary goes first, notes after.
// Same day: after a search jump the panel's header slid under the hub's top bar. A jump inside the
// notes frame also scrolls the boxes around the frame; the hub puts them straight back.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, openBrowser, SKIP } = require('./prod-server')

test('SD search lists glossary terms before note matches', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    await page.setViewportSize({ width: 1200, height: 900 })
    await page.goto(base + '/sysdesign/system-design.html')
    await page.click('#gl-open')
    await page.fill('#gl-q', 'norm')
    const rows = await page.$$eval('#gl-body > *', els => els.map(e => e.textContent.trim()))
    assert.match(rows[0], /^📖 Glossary · \d+/)
    assert.match(rows[1], /^Normalize vs denormalize/)
    const notes = rows.findIndex(t => t.startsWith('📍 In the explanation'))
    assert.ok(notes > 1, 'notes come after the glossary terms')
  } finally { await browser.close(); server.close() }
})

test('hub snaps back any scroll a frame pushes onto its shell', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    await page.setViewportSize({ width: 760, height: 900 })
    await page.goto(base + '/')
    await page.getByRole('button', { name: 'System Design' }).first().click()
    await page.waitForFunction(() => document.body.classList.contains('embed-view'))
    const top = await page.evaluate(() => document.getElementById('sysdesign-frame').getBoundingClientRect().top)
    // Something taller than the shell (a frame's scrollIntoView finds any slack like this), then a shift
    await page.evaluate(() => { document.body.style.paddingBottom = '300px'; window.scrollTo({ top: 40, behavior: 'instant' }) }) // a frame's scrollIntoView jumps, it doesn't glide
    // the scroll event fires on the next frame; give CI a few
    await page.waitForFunction(() => scrollY === 0, null, { timeout: 2000 }).catch(() => {})
    assert.equal(await page.evaluate(() => scrollY), 0, 'snapped back')
    assert.equal(await page.evaluate(() => document.getElementById('sysdesign-frame').getBoundingClientRect().top), top, 'the frame stays under the top bar')
  } finally { await browser.close(); server.close() }
})
