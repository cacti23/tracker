'use strict'
// Adi, 2026-11-30: in a narrow window the bottom tab bar (DSA · System Design · Interviews · Jobs)
// showed each tab stuck to the bar's top edge. The top bar's 32px tab height leaked into the
// bottom bar; each tab must fill the bar so its icon and label sit centred.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, openBrowser, SKIP } = require('./prod-server')

test('bottom tab bar: every tab fills the bar, centred, clear of the 🧰 corner button', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    for (const width of [375, 768]) {
      const page = await context.newPage()
      await page.setViewportSize({ width, height: 800 })
      await page.goto(base + '/')
      const m = await page.evaluate(() => {
        const bar = document.querySelector('.hub-tabs').getBoundingClientRect()
        const tabs = [...document.querySelectorAll('.hub-tabs button')].map(b => b.getBoundingClientRect())
        const dock = document.querySelector('#study-tools').getBoundingClientRect()
        return { bar: { top: bar.top, bottom: bar.bottom }, tabs: tabs.map(r => ({ top: r.top, bottom: r.bottom, width: r.width })), dockBottom: dock.bottom }
      })
      assert.equal(Math.round(m.bar.bottom), 800, `${width}px: bar sits on the bottom edge`)
      for (const t of m.tabs) {
        assert.ok(t.bottom - t.top >= 50, `${width}px: tab is ${t.bottom - t.top}px tall, should fill the 56px bar`)
        assert.ok(Math.abs(t.width - m.tabs[0].width) < 1, `${width}px: tabs share the width equally`)
      }
      assert.ok(m.dockBottom <= m.bar.top, `${width}px: 🧰 corner button sits above the bar`)
      await page.close()
    }
  } finally { await browser.close(); server.close() }
})
