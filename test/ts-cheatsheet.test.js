'use strict'
// TypeScript notes (Adi, 2026-12-17): a cheat sheet for all 15 chapters of Boot.dev's Learn TypeScript,
// "same philosophy, same everything" as the Go one: in the DSA sidebar right under it, in-pane, short.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { loadAppWithDom, evalIn } = require('./load-app')

const ROOT = path.join(__dirname, '..')
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
const nav = HTML.slice(HTML.indexOf('<nav class="flex-grow-1'), HTML.indexOf('</nav>', HTML.indexOf('<nav class="flex-grow-1')))
const CSS = fs.readFileSync(path.join(ROOT, 'css', 'notebook.css'), 'utf8')
const PAGE = fs.readFileSync(path.join(ROOT, 'dsa', 'ts-cheatsheet.html'), 'utf8')

test('TypeScript sits in the DSA sidebar right after Go, before the topics', () => {
  const buttons = [...nav.matchAll(/<button type="button" id="(nav-[a-z]+)" data-hub="dsa"/g)].map(m => m[1])
  const at = buttons.indexOf('nav-gocheat')
  assert.deepEqual(buttons.slice(at, at + 2), ['nav-gocheat', 'nav-tscheat'])
  assert.ok(nav.indexOf('id="nav-tscheat"') < nav.indexOf('data-hub="dsa">Topics</p>'), 'TypeScript comes before the topics')
})

test('the TypeScript sheet opens in-pane in DSA, even from System Design', () => {
  const { sandbox, getElement } = loadAppWithDom()
  evalIn(sandbox, "switchHub('sd')")
  evalIn(sandbox, "loadEmbed('tscheat')")
  assert.equal(evalIn(sandbox, 'document.body.dataset.hubMode'), 'dsa')
  assert.equal(getElement('page-frame').getAttribute('src'), 'dsa/ts-cheatsheet.html')
})

test('the cheat sheet covers all 15 chapters, then a self-test', () => {
  const chapters = ['Types', 'Functions', 'Unions', 'Arrays', 'Objects', 'Tuples', 'Intersections', 'Interfaces', 'Enums',
    'Type narrowing', 'Classes', 'Utility types', 'Generics', 'Conditional types', 'Local development']
  chapters.forEach((name, i) => {
    assert.match(PAGE, new RegExp(`<h2 id="g${i + 1}">${i + 1} · \\S+ ${name}`), name)
    assert.match(PAGE, new RegExp(`<a href="#g${i + 1}">`), name + ' is in the page menu')
  })
  assert.match(PAGE, /<h2 id="g16">🧠 Self-test/)
  assert.match(PAGE, /<a href="#g16">/)
  assert.equal((PAGE.match(/<details>/g) || []).length, 20)
})

test('the cheat sheet keeps the other lesson points short and the page a quick read', () => {
  // Adi, 2026-12-17 (about the Go sheet): "You don't make it way too extremely big".
  const extra = [...PAGE.matchAll(/<div class="box more">([\s\S]*?)<\/div>/g)].map(m => m[1])
  assert.equal(extra.length, 15, 'every chapter carries its extra lesson points')
  for (const box of extra) assert.ok((box.match(/<li>/g) || []).length <= 8, 'a short list, not a lesson dump')
  assert.ok(PAGE.length < 80000)
  assert.ok(!fs.existsSync(path.join(ROOT, 'dsa', 'ts-lessons.html')), 'no separate lesson notes page')
})

test('TypeScript shows the real TS logo, not an emoji, in the sidebar and on the page', () => {
  assert.match(nav, /id="nav-tscheat"[\s\S]*?<svg class="ts-logo"[\s\S]*?fill="#3178C6"/)
  assert.match(PAGE, /<h1 class="title"><svg class="ts-logo"[^>]*aria-label="TypeScript"/)
  assert.match(CSS, /\.nav-ts-logo \.ts-logo \{/)
})

test('the cheat sheet highlights TypeScript with the bundled Prism, no autoloader, and has the back button', () => {
  const scripts = [...PAGE.matchAll(/<script src="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(scripts.slice(-6), [
    '../vendor/prism/components/prism-core.min.js',
    '../vendor/prism/components/prism-clike.min.js',
    '../vendor/prism/components/prism-javascript.min.js',
    '../vendor/prism/components/prism-typescript.min.js',
    '../vendor/prism/components/prism-bash.min.js',
    '../js/back-button.js',
  ])
  for (const f of scripts.filter(s => s.startsWith('../'))) assert.ok(fs.existsSync(path.join(ROOT, 'dsa', f)), f)
  assert.doesNotMatch(PAGE, /autoloader/)
  assert.ok((PAGE.match(/<code class="language-typescript">/g) || []).length >= 15, 'one snippet per chapter at least')
  assert.doesNotMatch(PAGE, /<script>/, 'no inline script, so the CSP hash list stays as it is')
})

test('the cheat sheet is in the sitemap', () => {
  const map = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8')
  assert.match(map, /\/dsa\/ts-cheatsheet\.html<\/loc>/)
})
