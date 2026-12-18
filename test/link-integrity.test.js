'use strict'
// Guards the file layout introduced by the 2026-10 reorg (flat files -> dsa/,
// apps/, google/, js/, docs/ folders with index.html kept at the repo root).
//
// What broke most easily in that kind of move: a relative href/src left
// pointing at where a file USED to be. These tests crawl every real HTML
// link/script/icon reference on disk and fail loudly, listing every broken
// one at once, if a target doesn't exist relative to the file that
// references it. They also pin down the specific cross-folder links the
// reorg depends on (index.html -> dsa/apps/google, the shared js/ and icons/ paths) so a future file move trips a test
// instead of a silent 404 in the browser.
//
// Run with: node --test test/link-integrity.test.js

const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')

// The 🌱 Life pages (Habits, the 5-day split) live in the private repo cacti23/life. vercel.json
// rewrites their /apps/ addresses to that project, so they open at the same URLs on this site.
// A link to one of those addresses counts as resolving; cacti23/life checks the pages themselves.
const REWRITTEN = new Set((JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).rewrites || []).map((r) => r.source))
const resolves = (absTarget) => fs.existsSync(absTarget) || REWRITTEN.has('/' + path.relative(ROOT, absTarget).split(path.sep).join('/'))

function listFiles(dir, extFilter) {
  let out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out = out.concat(listFiles(full, extFilter))
    else if (extFilter(entry.name)) out.push(full)
  }
  return out
}

const htmlFiles = () => listFiles(ROOT, (name) => name.endsWith('.html'))

// Pulls every local href/src out of an HTML file: <script src=...> tags, plus
// <a href>, <link href>, <img src> in the markup. Inline <script>...</script>
// BODIES are stripped first (after grabbing any src= on the opening tag) so
// that JS which builds HTML strings at runtime (e.g. `'<a href="' + url +
// '">'`) can't be mistaken for a real static reference — that pattern is all
// over index.html's render functions and produced false positives otherwise.
function extractLocalRefs(filePath) {
  let html = fs.readFileSync(filePath, 'utf8')
  const refs = []
  for (const m of html.matchAll(/<script\b[^>]*\bsrc="([^"]*)"[^>]*>/gis)) refs.push(m[1])
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  for (const m of html.matchAll(/<(?:a|link|img)\b[^>]*?\s(?:href|src)="([^"]*)"[^>]*>/gis)) refs.push(m[1])
  return refs.filter((r) => r && !/^(https?:|mailto:|tel:|javascript:|data:|#)/i.test(r))
}

test('every local href/src/manifest/icon reference in every .html file resolves to a real file', () => {
  const broken = []
  for (const file of htmlFiles()) {
    const dir = path.dirname(file)
    for (const ref of extractLocalRefs(file)) {
      const clean = ref.split('#')[0] // strip in-page anchors like two-pointers.html#p-fast
      if (!clean) continue
      const target = path.join(dir, clean)
      if (!resolves(target)) {
        broken.push(`${path.relative(ROOT, file)} -> "${ref}" (resolved to ${path.relative(ROOT, target)}, which does not exist)`)
      }
    }
  }
  assert.deepEqual(broken, [], `broken local references found:\n  ${broken.join('\n  ')}`)
})



test('index.html stays at the repo root and loads js/data.js + js/sync.js from there', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'index.html')), 'index.html must exist directly at the repo root')
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') + require('./load-app').notebookSource()
  assert.match(html, /<script src="js\/data\.js">/, 'index.html must load js/data.js')
  assert.match(html, /<script src="js\/sync\.js">/, 'index.html must load js/sync.js')
  assert.ok(fs.existsSync(path.join(ROOT, 'js', 'data.js')), 'js/data.js must exist (test/load-app.js hardcodes this path)')
  assert.ok(fs.existsSync(path.join(ROOT, 'js', 'sync.js')), 'js/sync.js must exist (test/sync.test.js hardcodes this path)')
})

test('index.html links out to every moved sub-app with the correct folder prefix', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') + require('./load-app').notebookSource()
  // DSA Thoughts, JS Built-ins, Study Sites and System Design open in-pane (EMBEDS, see study-tools-inpane.test.js).
  for (const f of ['dsa/dsa-thoughts.html', 'dsa/js-builtins.html', 'dsa/go-cheatsheet.html', 'dsa/ts-cheatsheet.html', 'dsa/study-sites.html', 'sysdesign/system-design.html']) {
    assert.ok(html.includes(`src: '${f}'`), `EMBEDS should embed ${f}`)
    assert.ok(fs.existsSync(path.join(ROOT, f)), `${f} should exist`)
  }
  const expectedLinks = [
    'apps/gym-5day.html',
    'apps/habits.html',
  ]
  for (const link of expectedLinks) {
    assert.match(html, new RegExp(`href="${link.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`), `index.html should link to ${link}`)
    assert.ok(REWRITTEN.has('/' + link), `${link} is served from cacti23/life through a vercel.json rewrite`)
  }
})

test('Google opens in-pane from the sidebar (not a new tab) and embeds the onsite log', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') + require('./load-app').notebookSource()
  assert.match(html, /id="nav-google"[^>]*data-click="loadGoogle"/, 'sidebar Google entry must be a button calling loadGoogle()')
  assert.doesNotMatch(html, /<a[^>]*href="google\/[^"]*"[^>]*target="_blank"/, 'Google must not open in a new tab from the sidebar')
  assert.match(html, /id="view-google"/, 'index.html needs a #view-google pane')
  for (const f of ['google/google-onsite-log.html']) {
    assert.ok(html.includes(`'${f}'`), `loadGoogle() should embed ${f}`)
    assert.ok(fs.existsSync(path.join(ROOT, f)), `${f} should exist`)
  }
})

// Adi, 2026-11-25: the DSA Master Map was never used, so the page is deleted. Nothing may
// still point at it, or someone would land on a 404.
test('the DSA Master Map page is deleted and nothing links to it', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'dsa', 'dsa-master-map.html')), 'dsa/dsa-master-map.html should be deleted')
  const pages = []
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules' || e.name === 'test') continue
      const p = path.join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/\.(html|js|json|md)$/.test(e.name)) pages.push(p)
    }
  }
  walk(ROOT)
  const linking = pages.filter((p) => fs.readFileSync(p, 'utf8').includes('dsa-master-map'))
  assert.deepEqual(linking.map((p) => path.relative(ROOT, p)), [])
})

test('every app under apps/ that loads sync.js points at ../js/sync.js', () => {
  const appsDir = path.join(ROOT, 'apps')
  const appFiles = fs.readdirSync(appsDir).filter((f) => f.endsWith('.html'))
  for (const f of appFiles) {
    const html = fs.readFileSync(path.join(appsDir, f), 'utf8')
    if (/\bsync\.js\b/.test(html)) {
      assert.match(html, /<script src="\.\.\/js\/sync\.js">/, `${f} should load sync.js via ../js/sync.js`)
    }
  }
})

test('google-hub.html links to the onsite log, which exists alongside it', () => {
  const hubPath = path.join(ROOT, 'google', 'google-hub.html')
  const html = fs.readFileSync(hubPath, 'utf8')
  for (const link of ['google-onsite-log.html']) {
    assert.match(html, new RegExp(`href="${link}"`), `google-hub.html should link to ${link}`)
    assert.ok(fs.existsSync(path.join(ROOT, 'google', link)), `${link} should exist in google/`)
  }
})


test('every inline <script> block in every .html file is syntactically valid JavaScript', () => {
  // A reorg (or any bulk edit) can corrupt an inline script without touching
  // any href/src -- e.g. an unbalanced quote introduced by a sed pass. None
  // of the link checks above would catch that; a syntax error here means the
  // ENTIRE inline script silently fails to run in the browser (no console
  // access needed to notice -- the whole page stops working), which is this
  // exact bug class. Checked with `new vm.Script(...)`, i.e. parsed but not
  // executed, so this is safe to run against every file unconditionally.
  const vm = require('vm')
  const broken = []
  for (const file of htmlFiles()) {
    const html = fs.readFileSync(file, 'utf8')
    const blocks = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].filter((m) => !/<script\s+[^>]*\bsrc=/i.test(m[0]))
    for (const [i, block] of blocks.entries()) {
      const code = block[1].replace(/\/\*\s*<!\[CDATA\[\s*\*\/|\/\*\s*\]\]>\s*\*\//g, '')
      try {
        new vm.Script(code, { filename: `${path.relative(ROOT, file)} inline script #${i + 1}` })
      } catch (e) {
        broken.push(`${path.relative(ROOT, file)} inline script #${i + 1}: ${e.message}`)
      }
    }
  }
  assert.deepEqual(broken, [], `syntax errors found:\n  ${broken.join('\n  ')}`)
})

test('top-level folder layout matches the reorg contract', () => {
  const expectedDirs = ['js', 'dsa', 'apps', 'google', 'papers', 'visuals', 'sysdesign', 'docs', 'icons', 'test']
  for (const d of expectedDirs) {
    assert.ok(fs.statSync(path.join(ROOT, d)).isDirectory(), `expected top-level directory "${d}" to exist`)
  }
  // Nothing from the old flat layout should still be sitting loose at the root.
  const rootEntries = fs.readdirSync(ROOT)
  const shouldNotBeAtRoot = [
    'data.js', 'sync.js', 'habits.html', 'habits-sw.js', 'habits-manifest.json',
    'gym-5day.html', 'google-hub.html',
    'google-onsite-log.html', 'dsa-master-map.html',
    'dsa-thoughts.html', 'backtracking.html', 'binary-search.html', 'bit-manipulation.html',
    'design.html', 'dp.html', 'graph.html', 'heap.html', 'intervals.html', 'linked-list.html',
    'recursion.html', 'sliding-window.html', 'sorting.html', 'stack.html', 'trees.html',
    'trie.html', 'two-pointers.html',
  ]
  const stillAtRoot = shouldNotBeAtRoot.filter((f) => rootEntries.includes(f))
  assert.deepEqual(stillAtRoot, [], `these files should have been moved out of the root but are still there: ${stillAtRoot.join(', ')}`)
})

// The 2026-10 reorg moved the cheat sheets into dsa/ but js/data.js still pointed at
// the old flat paths, so every topic's "Open Cheat Sheet" button 404'd. The HTML crawl
// above can't see links that JS builds at runtime, so check the data directly.
test('every topic in TOPICS has a cheatsheetUrl that resolves from the site root (where index.html runs)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8')
  const topicsBlock = src.slice(src.indexOf('const TOPICS = ['), src.indexOf('];', src.indexOf('const TOPICS = [')))
  const entries = [...topicsBlock.matchAll(/\{\s*key:\s*'([^']+)'[^}]*\}/g)]
  assert.ok(entries.length >= 16, 'expected to find the 16 topics, found ' + entries.length)
  const problems = []
  for (const [entry, key] of entries) {
    const m = entry.match(/cheatsheetUrl:\s*'([^']+)'/)
    if (!m) { problems.push(key + ': no cheatsheetUrl'); continue }
    if (!fs.existsSync(path.join(ROOT, m[1]))) problems.push(key + ': ' + m[1] + ' does not exist')
  }
  assert.deepEqual(problems, [], 'broken cheat sheet links:\n' + problems.join('\n'))
})

test('every .html path written as a string literal in index.html or js/data.js resolves from the site root', () => {
  const broken = []
  for (const rel of ['index.html', path.join('js', 'data.js')]) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8')
    for (const m of text.matchAll(/['"`]((?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.html)(?:#[^'"`]*)?['"`]/g)) {
      if (!resolves(path.join(ROOT, m[1]))) broken.push(rel + ': ' + m[1])
    }
  }
  assert.deepEqual(broken, [], 'broken page links:\n' + broken.join('\n'))
})
