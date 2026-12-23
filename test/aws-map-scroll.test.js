'use strict'
// 🗺️ AWS map scrolling in a real browser (Adi, 2026-12-23: on a MacBook the trips, steps and caption bar
// stayed pinned to the top while the map slid under it, all the way to the concept index). Checks the bar
// scrolls with the page, a plain wheel over the map scrolls the page, and with the bar at the top the
// whole map fits on screen, at laptop and desktop sizes (the page zooms at 1500px and up) and on a phone.
// Skipped (not failed) when Playwright isn't installed.
//
// Run with: node --test test/aws-map-scroll.test.js

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const http = require('http')
const path = require('path')

const ROOT = path.join(__dirname, '..')

let chromium = null
try { chromium = require('playwright').chromium } catch (e) {}

let server, base, browser, skipReason = null

before(async () => {
  if (!chromium) { skipReason = 'playwright not installed'; return }
  try { browser = await chromium.launch() } catch (e) { skipReason = 'chromium unavailable: ' + e.message.split('\n')[0]; return }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }
  server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname))
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' })
    fs.createReadStream(f).pipe(res)
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (browser) await browser.close()
  if (server) await new Promise(r => server.close(r))
})

async function openMap(width, height, mobile) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height }, isMobile: !!mobile, hasTouch: !!mobile })
  await ctx.route(url => !url.href.startsWith(base), r => r.abort())
  const page = await ctx.newPage()
  await page.goto(base + '/sysdesign/system-design.html')
  await page.click('#views button[data-view="map"]')
  await page.waitForSelector('.am-dots button')
  return { ctx, page }
}

const rects = page => page.evaluate(() => {
  const bar = document.querySelector('.am-bar').getBoundingClientRect(), vp = document.querySelector('.am-vp').getBoundingClientRect()
  return { barTop: bar.top, vpTop: vp.top, vpBottom: vp.bottom, vpH: vp.height, inner: innerHeight, pos: getComputedStyle(document.querySelector('.am-bar')).position }
})

for (const [w, h] of [[1512, 860], [1280, 720], [1680, 1000], [1440, 900]]) {
  test(`AWS map at ${w}×${h}: the bar scrolls away, and bar plus map fit on one screen`, async (t) => {
    if (skipReason) return t.skip(skipReason)
    const { ctx, page } = await openMap(w, h)
    try {
      await page.evaluate(() => document.querySelector('.am-bar').scrollIntoView({ block: 'start' }))
      const a = await rects(page)
      assert.notEqual(a.pos, 'sticky', 'the bar must not stick over the map')
      assert.ok(a.vpBottom <= a.inner + 1, `the whole map should fit under the bar: map bottom ${a.vpBottom} > screen ${a.inner}`)
      assert.ok(a.vpH >= 300 * 0.99, 'the map keeps a usable height')
      // A plain wheel (two-finger trackpad scroll) over the map scrolls the page, bar and map together
      await page.mouse.move(w / 2, (a.vpTop + a.vpBottom) / 2)
      await page.mouse.wheel(0, 300)
      await page.waitForTimeout(300)
      const b = await rects(page)
      assert.ok(a.barTop - b.barTop > 200, `the bar should scroll up with the page (moved ${a.barTop - b.barTop}px)`)
      assert.ok(Math.abs((a.vpTop - b.vpTop) - (a.barTop - b.barTop)) < 2, 'the map and the bar move together')
    } finally { await ctx.close() }
  })
}

test('AWS map on a phone: the bar scrolls away with the page', async (t) => {
  if (skipReason) return t.skip(skipReason)
  const { ctx, page } = await openMap(390, 844, true)
  try {
    const a = await rects(page)
    assert.notEqual(a.pos, 'sticky')
    await page.evaluate(() => document.querySelector('.am-bar').scrollIntoView({ block: 'start' }))
    const b = await rects(page)
    await page.evaluate(() => scrollBy(0, 300))
    const c = await rects(page)
    assert.ok(b.barTop - c.barTop > 250, 'the bar scrolls up with the page')
  } finally { await ctx.close() }
})
