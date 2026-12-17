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
        const tabs = [...document.querySelectorAll('.hub-tabs button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect())   // a visitor has no 🎯 Jobs tab
        const dock = document.querySelector('#study-tools').getBoundingClientRect()
        return { bar: { top: bar.top, bottom: bar.bottom }, tabs: tabs.map(r => ({ top: r.top, bottom: r.bottom, width: r.width })), dockBottom: dock.bottom }
      })
      assert.equal(Math.round(m.bar.bottom), 800, `${width}px: bar sits on the bottom edge`)
      assert.equal(m.tabs.length, 3, `${width}px: a visitor sees DSA, System Design and Interviews`)
      for (const t of m.tabs) {
        assert.ok(t.bottom - t.top >= 50, `${width}px: tab is ${t.bottom - t.top}px tall, should fill the 56px bar`)
        assert.ok(Math.abs(t.width - m.tabs[0].width) < 1, `${width}px: tabs share the width equally`)
      }
      assert.ok(m.dockBottom <= m.bar.top, `${width}px: 🧰 corner button sits above the bar`)
      await page.close()
    }
  } finally { await browser.close(); server.close() }
})

// Adi, 2026-11-30: scrolling an embedded page (System Design) tucks the bar away, but an empty strip
// stayed at the bottom. The shell plus the bar's padding came to 100vh + 56px, so the outer page
// scrolled too and slid the frame up. Shell + padding must be exactly one screen, bar shown or tucked.
test('embedded page: no outer scroll, frame clears the bar, and fills the bottom once the bar tucks away', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    await page.setViewportSize({ width: 760, height: 900 })
    await page.goto(base + '/')
    await page.click('.hub-tabs button[data-mode="sd"]')
    const frame = page.frameLocator('#sysdesign-frame')
    await frame.locator('body').waitFor()
    // A page's load resets the tucked bar (v688), so let the frame finish loading before tucking it by hand.
    await page.waitForFunction(() => [...document.querySelectorAll('iframe')].find(i => i.offsetParent)?.contentDocument?.readyState === 'complete')
    const measure = () => page.evaluate(() => {
      const fr = [...document.querySelectorAll('iframe')].find(i => i.offsetParent)
      return { docH: document.documentElement.scrollHeight, frameBottom: fr.getBoundingClientRect().bottom, dockBottom: document.getElementById('study-tools').getBoundingClientRect().bottom }
    })
    let m = await measure()
    assert.equal(m.docH, 900, 'bar shown: the outer page does not scroll')
    assert.ok(m.frameBottom <= 844, `bar shown: frame ends above the bar (bottom ${m.frameBottom})`)
    await page.evaluate(() => document.body.classList.add('header-tucked'))
    m = await measure()
    assert.equal(m.docH, 900, 'bar tucked: the outer page does not scroll')
    assert.ok(m.frameBottom > 860, `bar tucked: frame grows into the bar's space (bottom ${m.frameBottom})`)
    assert.ok(m.dockBottom > 870, 'bar tucked: the 🧰 corner button drops to the corner')
  } finally { await browser.close(); server.close() }
})
