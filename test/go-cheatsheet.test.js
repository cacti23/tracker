'use strict'
// Go notebook (Adi, 2026-12-16): a cheat sheet for all 17 chapters of Boot.dev's Learn Go, first in
// the sidebar of its own 🐹 Go tab, then lesson notes for chapters 10 to 17. It opens in-pane like JS Built-ins
// (study-tools-inpane.test.js checks loadEmbed('gocheat')).
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { loadAppWithDom, evalIn } = require('./load-app')

const ROOT = path.join(__dirname, '..')
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
const nav = HTML.slice(HTML.indexOf('<nav class="flex-grow-1'), HTML.indexOf('</nav>'))
const CSS = fs.readFileSync(path.join(ROOT, 'css', 'notebook.css'), 'utf8')
const PAGE = fs.readFileSync(path.join(ROOT, 'dsa', 'go-cheatsheet.html'), 'utf8')
const LESSONS = fs.readFileSync(path.join(ROOT, 'dsa', 'go-lessons.html'), 'utf8')

test('Go is its own notebook: a 🐹 Go tab, and its sidebar starts with the cheat sheet', () => {
  // Adi, 2026-12-16: "Add a separate section for go on top", so Go left the DSA sidebar.
  assert.match(HTML, /<button type="button" data-mode="go" data-click="switchHub" data-args='\["go"\]'>.*🐹.*>Go<\/span><\/button>/)
  const label = nav.indexOf('<p class="sidebar-section-label" data-hub="go">🐹 Learn Go</p>')
  assert.ok(label > -1, 'the Go section label is missing')
  const firstButton = nav.slice(label).match(/<button type="button" id="(nav-[a-z]+)"[^>]*>/)
  assert.equal(firstButton[1], 'nav-gocheat')
  assert.match(firstButton[0], /data-hub="go" data-click="loadEmbed" data-args='\["gocheat"\]'/)
  // Adi, 2026-12-16: "cover all the remaining section as well ... and store those lessons".
  const buttons = [...nav.slice(label).matchAll(/<button type="button" id="(nav-[a-z]+)" data-hub="go"/g)].map(m => m[1])
  assert.deepEqual(buttons, ['nav-gocheat', 'nav-golessons'])
  assert.doesNotMatch(nav, /data-hub="dsa">🐹/, 'Go is no longer a DSA section')
  assert.match(CSS, /body:not\(\[data-hub-mode="go"\]\) #sidebar \[data-hub="go"\]/)
  assert.match(CSS, /body\[data-hub-mode="go"\] #sidebar \.sidebar-nav > :not\(\[data-hub="go"\]\)/)
})

test('the Go tab opens the cheat sheet, and a reload stays in Go', () => {
  const { sandbox, getElement } = loadAppWithDom()
  evalIn(sandbox, "switchHub('go')")
  assert.equal(evalIn(sandbox, 'document.body.dataset.hubMode'), 'go')
  assert.equal(getElement('page-frame').getAttribute('src'), 'dsa/go-cheatsheet.html')
  assert.equal(getElement('global-search-input').hidden, true, 'no Go search index, so no search box')
  const again = loadAppWithDom({ 'dsa-hub-mode': 'go', 'dsa-current-view-v1': 'gocheat' })
  assert.equal(evalIn(again.sandbox, 'document.body.dataset.hubMode'), 'go')
  assert.equal(again.getElement('page-frame').getAttribute('src'), 'dsa/go-cheatsheet.html')
  // Opening the sheet from anywhere (a link, the DSA notebook) switches to Go.
  const fromDsa = loadAppWithDom()
  evalIn(fromDsa.sandbox, "loadEmbed('gocheat')")
  assert.equal(evalIn(fromDsa.sandbox, 'document.body.dataset.hubMode'), 'go')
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

test('the lesson notes have one entry for each of the 57 lessons in chapters 10 to 17', () => {
  const counts = { 10: 7, 11: 9, 12: 13, 13: 10, 14: 5, 15: 9, 16: 3, 17: 1 } // Boot.dev's syllabus
  for (const [ch, n] of Object.entries(counts)) {
    assert.match(LESSONS, new RegExp(`<h2 id="l${ch}">${ch} · `), 'chapter ' + ch)
    assert.match(LESSONS, new RegExp(`<a href="#l${ch}">`), 'chapter ' + ch + ' is in the page menu')
    for (let i = 1; i <= n; i++) assert.match(LESSONS, new RegExp(`<b class="n">${ch}\\.${i}</b>`), `lesson ${ch}.${i}`)
    assert.doesNotMatch(LESSONS, new RegExp(`<b class="n">${ch}\\.${n + 1}</b>`), `chapter ${ch} has ${n} lessons`)
  }
  assert.equal((LESSONS.match(/<li>/g) || []).length, 57)
  assert.match(LESSONS, /<script src="\.\.\/js\/back-button\.js"><\/script>/)
  assert.doesNotMatch(LESSONS, /<script>/, 'no inline script')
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

test('the cheat sheet and the lesson notes are in the sitemap', () => {
  const map = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8')
  assert.match(map, /\/dsa\/go-cheatsheet\.html<\/loc>/)
  assert.match(map, /\/dsa\/go-lessons\.html<\/loc>/)
})
