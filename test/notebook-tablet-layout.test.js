'use strict'
// The notebook on a tablet (Adi's OnePlus Pad 2, 2026-12-21). With the sidebar open in the
// flex row, a tablet in portrait left the top bar less room than it needs, the page grew
// wider than the screen, and the tablet's browser zoomed the whole page out to fit: an empty
// band under the sidebar and the page, until the sidebar closed again. Up to 1023px the
// sidebar is now a drawer over the page, as on phones, so opening it never changes the
// page's width. Desktop widths keep the sidebar in the row.
// isMobile: true makes Chromium zoom out like a phone or tablet browser does, so the bug
// shows up as innerWidth growing past the screen width.
// Skipped (not failed) when Playwright or Chromium isn't installed.
//
// Run with: node --test test/notebook-tablet-layout.test.js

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
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' }
  server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname))
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (browser) await browser.close()
  if (server) await new Promise(r => server.close(r))
})

// Signed in as the owner shows every hub tab, the widest top bar.
async function open(width, height, hub) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  await ctx.route(url => !url.href.startsWith(base), r => r.abort())
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(base + '/index.html')
  await page.waitForFunction(() => document.querySelector('#sidebar .nav-link'))
  await page.evaluate(() => { document.body.dataset.signedInAs = 'cacti23' })
  if (hub === 'sd') await page.click('.hub-tabs button[data-mode="sd"]')
  await page.waitForTimeout(300)
  const layout = () => page.evaluate(() => {
    const sb = document.getElementById('sidebar').getBoundingClientRect()
    return { innerWidth, innerHeight, scrollWidth: document.documentElement.scrollWidth,
             collapsed: document.getElementById('sidebar').classList.contains('collapsed'),
             position: getComputedStyle(document.getElementById('sidebar')).position, sidebarHeight: Math.round(sb.height) }
  })
  return { ctx, page, layout, errors }
}

for (const [w, h] of [[800, 1280], [883, 1250], [1000, 1300]]) {
  for (const hub of ['dsa', 'sd']) {
    test(`tablet ${w}x${h}, ${hub}: opening the sidebar keeps the page at screen width and full height`, async (t) => {
      if (skipReason) return t.skip(skipReason)
      const { ctx, page, layout, errors } = await open(w, h, hub)
      const closed = await layout()
      assert.equal(closed.collapsed, true, 'starts closed, like the phone drawer')
      await page.click('header .header-menu-btn[aria-label="Toggle sidebar"]')
      await page.waitForTimeout(400)
      const opened = await layout()
      assert.equal(opened.collapsed, false)
      assert.equal(opened.position, 'fixed', 'a drawer over the page, not a column beside it')
      assert.equal(opened.innerWidth, w, 'the browser did not zoom the page out')
      assert.equal(opened.innerHeight, h)
      assert.ok(opened.scrollWidth <= w, `page is no wider than the screen (${opened.scrollWidth} > ${w})`)
      assert.equal(opened.sidebarHeight, h, 'the sidebar runs the full height')
      assert.deepEqual(errors, [])
      await ctx.close()
    })
  }
}

test('desktop 1280: the sidebar stays in the row beside the page', async (t) => {
  if (skipReason) return t.skip(skipReason)
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } })
  await ctx.route(url => !url.href.startsWith(base), r => r.abort())
  const page = await ctx.newPage()
  await page.goto(base + '/index.html')
  await page.waitForFunction(() => document.querySelector('#sidebar .nav-link'))
  const s = await page.evaluate(() => ({ position: getComputedStyle(document.getElementById('sidebar')).position, scrollWidth: document.documentElement.scrollWidth }))
  assert.deepEqual(s, { position: 'sticky', scrollWidth: 1280 })
  await ctx.close()
})
