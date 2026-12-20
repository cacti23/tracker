'use strict'
// Dark mode on the DSA topic cheat sheets (Adi, 2026-12-20: "click on a button and switch it on
// and off", one change for every sheet). Each sheet loads js/notes-theme.js (the 🌙/☀️ button and
// the shared 'dsa-theme' key) and css/notes-sheet-dark.css (the dark colours, diagrams included).
// The static tests run everywhere; the browser ones are skipped where Playwright isn't installed.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { startServer, openBrowser, ROOT, SKIP } = require('./prod-server')

// Every topic's cheat sheet, from the topic list the notebook itself uses.
const DATA = fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8')
const SHEETS = [...DATA.matchAll(/cheatsheetUrl: '(dsa\/[a-z-]+\.html)'/g)].map(m => m[1])
const CSS = fs.readFileSync(path.join(ROOT, 'css', 'notes-sheet-dark.css'), 'utf8')
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8')

// Diagram fills that read on a dark figure as they are, so they are left alone: saturated badges
// under white text, the grey and blue bars of the water/window pictures, and white text itself.
const KEEP_SHAPE = ['#0369a1', '#16a34a', '#4f46e5', '#dc2626', '#94a3b8', '#0e7490', '#cbd5e1', '#93c5fd']
// Outlines already light enough for a dark figure.
const KEEP_STROKE = ['#60a5fa', '#f87171', '#a5b4fc']

test('every topic cheat sheet is found', () => {
  assert.equal(SHEETS.length, 16)
  for (const rel of SHEETS) assert.ok(fs.existsSync(path.join(ROOT, rel)), rel)
})

test('every cheat sheet loads the theme script in <head> and the shared dark styles', () => {
  for (const rel of SHEETS) {
    const html = read(rel)
    const head = html.slice(0, html.indexOf('</head>'))
    assert.match(head, /<script src="\.\.\/js\/notes-theme\.js" data-font="none"><\/script>/, rel + ': theme script')
    assert.doesNotMatch(head, /notes-theme\.js"[^>]*\s(defer|async)/, rel + ': the theme must be set before first paint')
    assert.match(head, /<link href="\.\.\/css\/notes-sheet-dark\.css" rel="stylesheet"\/>/, rel + ': dark styles')
    assert.match(head, /:root\[data-theme="dark"\]\{ --accent:#[0-9a-f]{6}; \}/, rel + ': its own accent for dark')
  }
})

test('every colour a cheat sheet diagram uses is mapped for dark, or deliberately kept', () => {
  const mapped = { fill: new Set(), stroke: new Set() }
  for (const m of CSS.matchAll(/\[(fill|stroke)="(#[0-9a-f]+)"\]/g)) mapped[m[1]].add(m[2])
  const missing = new Set()
  for (const rel of SHEETS) {
    for (const svg of read(rel).match(/<svg[\s\S]*?<\/svg>/g) || []) {
      for (const [, tag, attrs] of svg.matchAll(/<([a-z]+)\b([^>]*)>/g)) {
        for (const [, attr, val] of attrs.matchAll(/\b(fill|stroke)="([^"]+)"/g)) {
          if (val === 'none' || mapped[attr].has(val)) continue
          if (attr === 'stroke' && KEEP_STROKE.includes(val)) continue
          if (attr === 'fill' && tag === 'text' && val === '#fff') continue
          if (attr === 'fill' && (tag === 'rect' || tag === 'circle') && KEEP_SHAPE.includes(val)) continue
          missing.add(`${rel}: <${tag} ${attr}="${val}">`)
        }
      }
    }
  }
  assert.deepEqual([...missing], [], 'add these colours to css/notes-sheet-dark.css')
})

test('dark mode is screen only, so a printed sheet stays light', () => {
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
  const start = body.indexOf('@media screen{')
  assert.ok(start > 0)
  assert.doesNotMatch(body.slice(0, start), /data-theme="dark"/)
})

// ── In a real browser ──────────────────────────────────────────────────────────────────────
let srv, br, noBrowser = SKIP
before(async () => {
  if (SKIP) return
  try { br = await openBrowser() } catch (e) { noBrowser = 'chromium unavailable: ' + e.message.split('\n')[0]; return }
  srv = await startServer()
})
after(async () => {
  if (br) await br.browser.close()
  if (srv) await new Promise(r => srv.server.close(r))
})

async function openSheet(rel, theme) {
  const page = await br.context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error' && /Content Security Policy/.test(m.text())) errors.push(m.text()) })
  await page.addInitScript(t => { if (t) localStorage.setItem('dsa-theme', t); else localStorage.removeItem('dsa-theme') }, theme)
  await page.goto(srv.base + '/' + rel)
  await page.waitForSelector('#notes-theme-btn')
  return { page, errors }
}

// Text colour against the background it actually sits on (walking up through transparent and
// see-through layers), as a WCAG contrast ratio. Runs in the page.
function contrastReport() {
  const parse = s => {
    let m = s.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/)
    if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]
    m = s.match(/color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)/)
    if (m) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : +m[4]]
    return [0, 0, 0, 0]
  }
  const over = (top, under) => top.slice(0, 3).map((c, i) => c * top[3] + under[i] * (1 - top[3])).concat(1)
  const lum = c => {
    const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
  }
  const bgOf = el => {
    const layers = []
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor)
      if (c[3] > 0) layers.push(c)
      if (c[3] >= 1) break
    }
    let bg = [255, 255, 255, 1]
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg)
    return bg
  }
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const bad = []
  let checked = 0
  const sel = 'h1,h2,h3,p,li,td,th,a,summary,figcaption,.tldr,.pill,.hint,code,.token,.step-btn,#notes-theme-btn'
  for (const el of document.querySelectorAll(sel)) {
    if (!el.getClientRects().length || el.closest('svg')) continue
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
    if (!own) continue
    const cs = getComputedStyle(el)
    if (cs.filter !== 'none' || +cs.opacity < 1) continue   // the blurred answers in the quiz tables
    const bg = bgOf(el)
    const fg = over(parse(cs.color), bg)
    const r = ratio(fg, bg)
    checked++
    const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700)
    if (r < (large ? 3 : 4.5)) bad.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 30)}" ${r.toFixed(2)}`)
  }
  // Diagram text must be light now, and every box behind it dark (or one of the kept badges/bars).
  const svgBad = []
  for (const t of document.querySelectorAll('figure.diag svg text')) {
    if (!t.textContent.trim()) continue
    const f = parse(getComputedStyle(t).fill)
    if (lum(f) < 0.25) svgBad.push('text ' + t.getAttribute('fill') + ' → ' + getComputedStyle(t).fill)
  }
  const keep = window.__KEEP
  for (const s of document.querySelectorAll('figure.diag svg rect, figure.diag svg circle')) {
    const a = s.getAttribute('fill')
    if (!a || a === 'none' || keep.includes(a) || /^#[0-9a-f]{8}$/.test(a)) continue
    const f = parse(getComputedStyle(s).fill)
    if (lum(f) > 0.12) svgBad.push(s.tagName + ' ' + a + ' → ' + getComputedStyle(s).fill)
  }
  const page = parse(getComputedStyle(document.body).backgroundColor)
  return { bad: [...new Set(bad)], svgBad: [...new Set(svgBad)].slice(0, 10), checked, bodyLum: lum(page) }
}

for (const rel of SHEETS) {
  test(`${rel}: dark is readable, and the button switches to light and back`, { skip: SKIP }, async t => {
    if (noBrowser) return t.skip(noBrowser)
    const { page, errors } = await openSheet(rel, 'dark')
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark')
    await page.evaluate(k => { window.__KEEP = k }, KEEP_SHAPE)
    const dark = await page.evaluate(contrastReport)
    assert.ok(dark.checked > 50, 'expected text to check, got ' + dark.checked)
    assert.ok(dark.bodyLum < 0.05, 'page background should be dark')
    assert.deepEqual(dark.bad, [], 'low-contrast text in dark mode')
    assert.deepEqual(dark.svgBad, [], 'diagram colours not switched for dark')
    assert.equal(await page.textContent('#notes-theme-btn'), '☀️')

    await page.click('#notes-theme-btn')
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light')
    assert.equal(await page.evaluate(() => localStorage.getItem('dsa-theme')), 'light')
    assert.equal(await page.textContent('#notes-theme-btn'), '🌙')
    // Light is the sheet's own look: white page, the sheet's own ink.
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgba(0, 0, 0, 0)')
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).color), 'rgb(55, 53, 47)')

    await page.click('#notes-theme-btn')
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark')
    assert.deepEqual(errors, [])
    await page.close()
  })
}

test('the choice sticks: a sheet opened after picking light stays light', { skip: SKIP }, async t => {
    if (noBrowser) return t.skip(noBrowser)
  const { page } = await openSheet('dsa/trees.html', 'light')
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light')
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('figure.diag')).backgroundColor), 'rgb(255, 255, 255)')
  await page.close()
})

test('printing a sheet in dark mode prints the light version', { skip: SKIP }, async t => {
    if (noBrowser) return t.skip(noBrowser)
  const { page } = await openSheet('dsa/graph.html', 'dark')
  await page.emulateMedia({ media: 'print' })
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).color), 'rgb(55, 53, 47)')
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#notes-theme-btn')).display), 'none')
  await page.close()
})
