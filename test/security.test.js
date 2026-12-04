'use strict'
// Guards the token-exposure hardening: the GitHub sync token lives in localStorage, which every
// page on this origin shares, so any script that runs on any page could read it. The policy keeps
// executable code and fonts self-hosted, restricts data connections to GitHub, limits images to
// static asset hosts, and allows frames only for the curated study-site list.
// Run with: node --test test/security.test.js

const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
function htmlFiles(dir = ROOT) {
  let out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue
    const full = path.join(dir, e.name)
    if (e.isDirectory()) out = out.concat(htmlFiles(full))
    else if (e.name.endsWith('.html')) out.push(full)
  }
  return out
}

test('no page loads a script or stylesheet from another site (fonts, Bootstrap and Prism are self-hosted)', () => {
  const bad = []
  for (const f of htmlFiles()) {
    if (f.includes(`${path.sep}vendor${path.sep}`)) continue
    const html = fs.readFileSync(f, 'utf8')
    for (const m of html.matchAll(/<script\b[^>]*\bsrc="(https?:\/\/[^"]+)"/gi)) bad.push(`${path.relative(ROOT, f)}: ${m[1]}`)
    for (const m of html.matchAll(/<link\b[^>]*stylesheet[^>]*>/gi)) {
      const href = (/href="([^"]+)"/.exec(m[0]) || [])[1] || ''
      if (/^https?:/.test(href)) bad.push(`${path.relative(ROOT, f)}: ${href}`)
    }
  }
  assert.deepEqual(bad, [])
})

function csp() {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))
  const h = cfg.headers.flatMap(x => x.headers).find(x => x.key === 'Content-Security-Policy')
  assert.ok(h, 'vercel.json must set a Content-Security-Policy header')
  const dirs = {}
  h.value.split(';').forEach(d => { const [k, ...v] = d.trim().split(/\s+/); if (k) dirs[k] = v })
  return dirs
}

test('CSP only lets the page send data to GitHub — not arbitrary hosts', () => {
  const d = csp()
  assert.deepEqual(d['connect-src'], ["'self'", 'https://api.github.com', 'https://gist.githubusercontent.com', 'https://raw.githubusercontent.com'])
  assert.deepEqual(d['style-src'], ["'self'", "'unsafe-inline'"])
  assert.deepEqual(d['font-src'], ["'self'"])
})



test('Atkinson Hyperlegible is served locally with its OFL license', () => {
  const css = fs.readFileSync(path.join(ROOT, 'css', 'fonts.css'), 'utf8')
  for (const name of ['Regular', 'Bold', 'Italic', 'BoldItalic']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'fonts', 'AtkinsonHyperlegible-' + name + '.woff2')), name)
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'fonts', 'OFL.txt')))
  assert.match(css, /font-display:\s*swap/)
})

test('outbound images and frames cannot be used as arbitrary token-exfiltration beacons', () => {
  const d = csp()
  assert.deepEqual(d['connect-src'], ["'self'", 'https://api.github.com', 'https://gist.githubusercontent.com', 'https://raw.githubusercontent.com'])
  assert.deepEqual(d['img-src'], ["'self'", 'data:', 'blob:', 'https://raw.githubusercontent.com', 'https://cdn.jsdelivr.net', 'https://d2908q01vomqb2.cloudfront.net'])

  const study = fs.readFileSync(path.join(ROOT, 'dsa', 'study-sites.html'), 'utf8')
  const hosts = [...study.matchAll(/url:\s*'https:\/\/([^/']+)/g)].map(m => 'https://' + m[1])
  const frames = d['frame-src'].filter(v => v.startsWith('https://'))
  assert.ok(d['frame-src'].includes("'self'"))
  assert.deepEqual([...frames].sort(), [...new Set(hosts)].sort(), 'only curated study-site hosts may be framed')
  assert.doesNotMatch(study, /s\.wordpress\.com\/mshots|www\.google\.com\/s2\/favicons/)
})

test('CSP locks down scripts, plugins, base URI and framing', () => {
  const d = csp()
  // No CDN host: jsDelivr serves any npm package, so allowing it lets anyone's script run here.
  // Own files plus the exact inline <script> blocks, pinned by hash (scripts/csp-hashes.js). No
  // 'unsafe-inline': an injected <script> or onclick="" attribute does not run.
  assert.equal(d['script-src'][0], "'self'")
  assert.ok(d['script-src'].slice(1).every((s) => /^'sha256-[A-Za-z0-9+/]+=*'$/.test(s)), d['script-src'].join(' '))
  assert.ok(!d['img-src'].includes('https:'), 'img-src must list hosts: a wildcard lets an injected script send the token out as an image URL')
  assert.deepEqual(d['object-src'], ["'none'"])
  assert.deepEqual(d['base-uri'], ["'self'"])
  assert.deepEqual(d['frame-ancestors'], ["'self'"])
})

test('the app makes no network calls that the CSP would block (only sync.js talks to GitHub)', () => {
  const offenders = []
  const files = htmlFiles().concat([path.join(ROOT, 'js', 'data.js'), path.join(ROOT, 'js', 'back-button.js')])
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8')
    // Constructor calls only: the System Design notes name WebSocket and EventSource in prose
    if (/\bfetch\(|\bXMLHttpRequest\b|\bsendBeacon\b|\bnew\s+(WebSocket|EventSource)\s*\(/.test(src)) offenders.push(path.relative(ROOT, f))
  }
  assert.deepEqual(offenders, [], 'new network call found — if intentional, allow its host in vercel.json connect-src and update this test')
})

test('extra security headers are set for every path', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))
  const keys = cfg.headers.find(x => x.source === '/(.*)').headers.map(h => h.key)
  for (const k of ['Strict-Transport-Security', 'Permissions-Policy', 'Cross-Origin-Opener-Policy', 'X-Content-Type-Options', 'Referrer-Policy']) assert.ok(keys.includes(k), k)
})
