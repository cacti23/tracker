'use strict'
// Go section (Adi, 2026-12-16): a cheat sheet for Boot.dev's Learn Go, chapters 1 to 9, at the
// top of its own "Go" section in the DSA sidebar. It opens in-pane like JS Built-ins
// (study-tools-inpane.test.js checks loadEmbed('gocheat')).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
const nav = HTML.slice(HTML.indexOf('<nav class="flex-grow-1'), HTML.indexOf('</nav>'))
const PAGE = fs.readFileSync(path.join(ROOT, 'dsa', 'go-cheatsheet.html'), 'utf8')

test('the DSA sidebar has a Go section, with the cheat sheet as its first entry, above Topics', () => {
  const label = nav.indexOf('<p class="sidebar-section-label" data-hub="dsa">🐹 Go</p>')
  assert.ok(label > -1, 'the Go section label is missing')
  const after = nav.slice(label)
  const firstButton = after.match(/<button type="button" id="(nav-[a-z]+)"[^>]*>/)
  assert.equal(firstButton[1], 'nav-gocheat')
  assert.match(firstButton[0], /data-hub="dsa" data-click="loadEmbed" data-args='\["gocheat"\]'/)
  assert.ok(label < nav.indexOf('data-hub="dsa">Topics</p>'), 'Go sits above Topics')
  assert.ok(nav.indexOf('id="nav-recent"') < label, 'Dashboard and Recently solved stay first')
})

test('the cheat sheet covers chapters 1 to 9, then a self-test', () => {
  const chapters = ['Variables', 'Constants', 'Conditionals', 'Functions', 'Structs', 'Interfaces', 'Errors', 'Loops', 'Slices']
  chapters.forEach((name, i) => {
    assert.match(PAGE, new RegExp(`<h2 id="g${i + 1}">${i + 1} · \\S+ ${name}`), name)
    assert.match(PAGE, new RegExp(`<a href="#g${i + 1}">`), name + ' is in the page menu')
  })
  assert.match(PAGE, /<h2 id="g10">🧠 Self-test/)
  assert.equal((PAGE.match(/<details>/g) || []).length, 10)
})

test('the cheat sheet highlights Go with the bundled Prism, no autoloader, and has the back button', () => {
  const scripts = [...PAGE.matchAll(/<script src="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(scripts.slice(-4), [
    '../vendor/prism/components/prism-core.min.js',
    '../vendor/prism/components/prism-clike.min.js',
    '../vendor/prism/components/prism-go.min.js',
    '../js/back-button.js',
  ])
  for (const f of scripts.filter(s => s.startsWith('../'))) assert.ok(fs.existsSync(path.join(ROOT, 'dsa', f)), f)
  assert.doesNotMatch(PAGE, /autoloader|language-tsx/)
  assert.ok((PAGE.match(/<code class="language-go">/g) || []).length >= 9, 'one snippet per chapter at least')
  assert.doesNotMatch(PAGE, /<script>/, 'no inline script, so the CSP hash list stays as it is')
})

test('the cheat sheet is in the sitemap', () => {
  assert.match(fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'), /\/dsa\/go-cheatsheet\.html<\/loc>/)
})
