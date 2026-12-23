'use strict'
// Adi, 2026-12-23: on desktop, narrowing the window made the signed-in "@cacti23" in the top bar
// disappear (a media query hid the label at 1100px and below, leaving an empty green box).
// The login now shows at every width, shortened with … only when the bar is tight, and the bar
// still never grows wider than the screen. He also asked for "PRs welcome" at the bottom of the
// sidebar, next to the small print. Skipped (not failed) when Playwright isn't installed.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { startServer, openBrowser, signInAsOwner, SKIP } = require('./prod-server')

const WIDTHS = [1440, 1200, 1101, 1100, 1024, 1000, 900, 800, 768, 600, 390, 360]

test('the signed-in login stays in the top bar at every width, inside the screen', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  await signInAsOwner(context)
  try {
    for (const theme of ['dark', 'light']) {
      for (const w of WIDTHS) {
        const page = await context.newPage()
        await page.addInitScript(t => localStorage.setItem('dsa-theme', t), theme)
        await page.setViewportSize({ width: w, height: 800 })
        await page.goto(base + '/index.html')
        await page.waitForFunction(() => document.querySelector('#dataAccountBtn .ds-account-label').textContent === '@cacti23')
        const m = await page.evaluate(() => {
          const btn = document.getElementById('dataAccountBtn')
          const label = btn.querySelector('.ds-account-label')
          const r = btn.getBoundingClientRect(), l = label.getBoundingClientRect()
          const header = document.querySelector('header').getBoundingClientRect()
          return { display: getComputedStyle(label).display, labelWidth: l.width, left: r.left, right: r.right,
                   headerRight: header.right, headerHeight: header.height, vw: innerWidth,
                   scrollWidth: document.documentElement.scrollWidth }
        })
        const at = `${theme} ${w}px: ` + JSON.stringify(m)
        assert.notEqual(m.display, 'none', 'login label shown, ' + at)
        assert.ok(m.labelWidth >= 20, 'login label has room to be read, ' + at)
        assert.ok(m.left >= 0 && m.right <= m.vw + 0.5, 'account button inside the screen, ' + at)
        assert.ok(m.scrollWidth <= m.vw, 'page no wider than the screen, ' + at)
        assert.ok(m.headerHeight < 80, 'top bar stays one row, ' + at)
        await page.close()
      }
    }
  } finally { await browser.close(); server.close() }
})

test('the sidebar small print invites pull requests, linking to the repo', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')
  const fine = html.match(/<div class="sf-fine">[\s\S]*?<\/div>/)[0]
  assert.match(fine, /<a class="sf-prs" href="https:\/\/github\.com\/cacti23\/tracker" target="_blank" rel="noopener"[^>]*>🤝 PRs welcome<\/a>/)
  const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'notebook.css'), 'utf8')
  assert.doesNotMatch(css, /\.ds-account-label\s*\{\s*display:\s*none/, 'no rule hides the login label')
})
