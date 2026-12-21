'use strict'
// TEMPORARY diagnostic: prints layout numbers at tablet widths. Removed before merge.
const { test, before, after } = require('node:test')
const fs = require('fs'), http = require('http'), path = require('path')
const ROOT = path.join(__dirname, '..')
let chromium = null
try { chromium = require('playwright').chromium } catch (e) {}
let server, base, browser, skip = null
before(async () => {
  if (!chromium) { skip = 'no pw'; return }
  try { browser = await chromium.launch() } catch (e) { skip = e.message; return }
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
after(async () => { if (browser) await browser.close(); if (server) await new Promise(r => server.close(r)) })

const measure = () => {
  const vw = document.documentElement.clientWidth
  const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)] }
  const wide = []
  for (const e of document.querySelectorAll('body *')) {
    const b = e.getBoundingClientRect()
    if (b.width && b.right > vw + 1 && !e.closest('#sidebar.collapsed')) wide.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + [...e.classList].join('.')) + ':' + Math.round(b.right))
  }
  const h = document.querySelector('header')
  return { innerW: innerWidth, clientW: vw, scrollW: document.documentElement.scrollWidth, innerH: innerHeight, scrollH: document.documentElement.scrollHeight,
    scale: visualViewport && visualViewport.scale, headerSW: h.scrollWidth, headerCW: h.clientWidth, sidebar: r('#sidebar'), mainCol: r('#main-col'), wide: wide.slice(0, 12) }
}

test('tablet diag', async (t) => {
  if (skip) return t.skip(skip)
  for (const [w, h] of [[800, 1280], [883, 1250], [960, 1200], [1024, 768], [1100, 800], [1180, 820], [1250, 883], [1280, 800], [1366, 1024]]) {
    for (const signed of [false, true]) for (const mode of ['dsa', 'sd']) {
      const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
      await ctx.route(url => !url.href.startsWith(base), r => r.abort())
      const page = await ctx.newPage()
      await page.addInitScript(() => localStorage.setItem('dsa-sidebar-collapsed', '1'))
      await page.goto(base + '/index.html')
      await page.waitForFunction(() => document.querySelector('#sidebar .nav-link'))
      if (signed) await page.evaluate(() => { document.body.dataset.signedInAs = 'cacti23'; const b = document.getElementById('dataAccountBtn'); b.classList.add('ds-token-set'); b.querySelector('.ds-account-label').textContent = 'cacti23' })
      if (mode === 'sd') { await page.click('.hub-tabs button[data-mode="sd"]'); await page.waitForTimeout(1200) }
      await page.waitForTimeout(300)
      const closed = await page.evaluate(measure)
      await page.click('header .header-menu-btn[aria-label="Toggle sidebar"]')
      await page.waitForTimeout(700)
      const open = await page.evaluate(measure)
      console.log('DIAG', JSON.stringify({ w, h, signed, mode, closed, open }))
      await ctx.close()
    }
  }
})
