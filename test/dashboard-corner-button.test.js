'use strict'
// Adi (2026-12-24): the 🧰 corner button "blocks access to questions" at the bottom of the dashboard,
// and the bottom of the page couldn't be scrolled up from under it. The page now ends with room for
// the button, so the last row scrolls clear of it on desktop and tablet.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, SKIP } = require('./prod-server')

for (const [name, width, height] of [['desktop', 1440, 900], ['tablet', 1180, 820], ['tablet portrait', 820, 1180]]) {
  test('the last dashboard row scrolls clear of the corner button on ' + name, { skip: SKIP, timeout: 60000 }, async () => {
    const { chromium } = require('playwright')
    const { server, base } = await startServer()
    const browser = await chromium.launch()
    try {
      const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height } })
      await ctx.route(url => !url.href.startsWith(base), r => r.abort())
      const page = await ctx.newPage()
      await page.goto(base + '/index.html')
      await page.waitForFunction(() => document.querySelector('#sidebar .nav-link') && document.querySelector('#main-content').children.length)
      // Make the page long enough to scroll, then go to its very end.
      await page.evaluate(() => {
        const filler = document.createElement('div'); filler.style.height = '3000px'
        const last = document.createElement('div'); last.id = 'last-row'; last.textContent = 'last question'; last.style.height = '40px'
        document.getElementById('main-content').append(filler, last)
        scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })   // the page scrolls smoothly by default
      })
      await page.waitForTimeout(200)
      const { row, fab } = await page.evaluate(() => ({
        row: document.getElementById('last-row').getBoundingClientRect().bottom,
        fab: document.getElementById('study-tools-toggle').getBoundingClientRect().top,
      }))
      assert.ok(row <= fab, 'the last row ends at ' + row + ', the button starts at ' + fab)
    } finally { await browser.close(); server.close() }
  })
}
