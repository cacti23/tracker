'use strict'
// Go notes (Adi, 2026-12-16): a cheat sheet for all 17 chapters of Boot.dev's Learn Go. Since 2026-12-17
// it sits in the DSA sidebar, and the separate lesson notes page is gone: "Cheat sheets is enough". It opens in-pane like JS Built-ins
// (study-tools-inpane.test.js checks loadEmbed('gocheat')).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { loadAppWithDom, evalIn } = require('./load-app')

const ROOT = path.join(__dirname, '..')
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
const nav = HTML.slice(HTML.indexOf('<nav class="flex-grow-1'), HTML.indexOf('</nav>', HTML.indexOf('<nav class="flex-grow-1')))
const CSS = fs.readFileSync(path.join(ROOT, 'css', 'notebook.css'), 'utf8')
const PAGE = fs.readFileSync(path.join(ROOT, 'dsa', 'go-cheatsheet.html'), 'utf8')

test('Go sits in the DSA sidebar, under Recently solved, with no tab or heading of its own', () => {
  // Adi, 2026-12-17: "Go is mentioned 2 times ... Go will be for DSA itself", so the 🐹 Go tab and the
  // "🐹 Learn Go" heading went, and the two Go pages joined the DSA sidebar.
  assert.doesNotMatch(HTML, /data-mode="go"/, 'no Go tab')
  assert.doesNotMatch(HTML, /data-hub="go"/, 'no Go-only sidebar items')
  assert.doesNotMatch(nav, /Learn Go<\/p>/, 'no Go heading over the Go cheat sheet')
  const buttons = [...nav.matchAll(/<button type="button" id="(nav-[a-z]+)" data-hub="dsa"/g)].map(m => m[1])
  const at = buttons.indexOf('nav-recent')
  assert.deepEqual(buttons.slice(at, at + 2), ['nav-recent', 'nav-gocheat'])
  assert.ok(nav.indexOf('id="nav-gocheat"') < nav.indexOf('data-hub="dsa">Topics</p>'), 'Go comes before the topics')
  assert.doesNotMatch(CSS, /data-hub-mode="go"|data-hub="go"/)
})

test('the Go pages open in-pane in DSA, and a saved Go notebook opens DSA', () => {
  const { sandbox, getElement } = loadAppWithDom()
  evalIn(sandbox, "switchHub('sd')")
  evalIn(sandbox, "loadEmbed('gocheat')")
  assert.equal(evalIn(sandbox, 'document.body.dataset.hubMode'), 'dsa')
  assert.equal(getElement('page-frame').getAttribute('src'), 'dsa/go-cheatsheet.html')
  // Someone who used the Go tab while it existed (v745 to v747) comes back to DSA, still on the sheet.
  const again = loadAppWithDom({ 'dsa-hub-mode': 'go', 'dsa-current-view-v1': 'gocheat' })
  assert.equal(evalIn(again.sandbox, 'document.body.dataset.hubMode'), 'dsa')
  assert.equal(again.getElement('page-frame').getAttribute('src'), 'dsa/go-cheatsheet.html')
})

test('the cheat sheet covers all 17 chapters, then a self-test', () => {
  const chapters = ['Variables', 'Constants', 'Conditionals', 'Functions', 'Structs', 'Interfaces', 'Errors', 'Loops', 'Slices',
    'Maps', 'Pointers', 'Packages', 'Channels', 'Mutexes', 'Generics', 'Enums', 'Go proverbs']
  chapters.forEach((name, i) => {
    assert.match(PAGE, new RegExp(`<h2 id="g${i + 1}">${i + 1} · \\S+ ${name}`), name)
    assert.match(PAGE, new RegExp(`<a href="#g${i + 1}">`), name + ' is in the page menu')
  })
  assert.match(PAGE, /<h2 id="g18">🧠 Self-test/)
  assert.match(PAGE, /<a href="#g18">/)
  assert.equal((PAGE.match(/<details>/g) || []).length, 20)
})

test('the Go lesson notes page is gone, with nothing left pointing at it', () => {
  // Adi, 2026-12-17: "Go lessons notes are not needed ... Cheat sheets is enough".
  assert.ok(!fs.existsSync(path.join(ROOT, 'dsa', 'go-lessons.html')))
  for (const f of ['index.html', 'js/notebook/views.js', 'sitemap.xml', 'dsa/go-cheatsheet.html', 'dsa/how-to-use.html']) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /go-lessons|golessons|Lesson Notes/i, f)
  }
})

test('the cheat sheet keeps the other lesson points short, and lists all 19 Go proverbs', () => {
  // Adi, 2026-12-17: "actually a cheat sheet ... You don't make it way too extremely big".
  const extra = [...PAGE.matchAll(/<div class="box more">([\s\S]*?)<\/div>/g)].map(m => m[1])
  assert.ok(extra.length >= 12, 'most chapters carry their extra lesson points')
  for (const box of extra) assert.ok((box.match(/<li>/g) || []).length <= 8, 'a short list, not a lesson dump')
  const proverbs = PAGE.slice(PAGE.indexOf('<h2 id="g17">'), PAGE.indexOf('<h2 id="g18">'))
  assert.equal((proverbs.match(/<tr><td>/g) || []).length, 19)
  assert.ok(PAGE.length < 80000, 'the page stays a quick read')
})

test('Go shows the real Go logo, and Adi\'s links show real LinkedIn, GitHub and LeetCode logos', () => {
  assert.doesNotMatch(HTML + PAGE, /🐹/, 'no gopher emoji')
  assert.match(nav, /id="nav-gocheat"[\s\S]*?<svg class="go-logo"[\s\S]*?fill="#00ADD8"/)
  assert.match(PAGE, /<h1 class="title"><svg class="go-logo"/)
  const social = HTML.slice(HTML.indexOf('<nav class="sf-social"'), HTML.indexOf('</nav>', HTML.indexOf('<nav class="sf-social"')))
  for (const name of ['LinkedIn', 'GitHub', 'LeetCode']) {
    assert.match(social, new RegExp(`aria-label="${name}"><svg class="sf-ico"[^>]*aria-hidden="true"[\\s\\S]*?<span>${name}</span>`), name)
  }
  assert.doesNotMatch(social, /💼|🐙|🧩/)
  assert.match(CSS, /@media \(max-width: 340px\) \{ #sidebar \.sf-social a span \{ display: none; \}/, 'tiny screens keep just the logos')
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
  const map = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8')
  assert.match(map, /\/dsa\/go-cheatsheet\.html<\/loc>/)
})
