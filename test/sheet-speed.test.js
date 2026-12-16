// A cheat sheet that leaves TSX to Prism's autoloader waits for 4 fetches in a row
// (clike/markup → javascript → jsx/typescript → tsx) before its code is coloured,
// about a second and a half from India on a first visit. Each such page must load
// the TSX grammar itself, next to the core, so every file comes in one round.
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
function htmlFiles(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => {
    const rel = path.join(dir, e.name)
    if (e.isDirectory()) return htmlFiles(rel)
    return e.name.endsWith('.html') ? [rel] : []
  })
}

test('pages with TSX code load the TSX grammar up front, not through the autoloader', () => {
  const pages = ['dsa', 'sysdesign', 'papers', 'google', 'apps'].flatMap(htmlFiles)
  let checked = 0
  for (const rel of pages) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8')
    if (!html.includes('language-tsx') || !html.includes('prism-autoloader')) continue
    checked++
    for (const lang of ['javascript', 'jsx', 'typescript', 'tsx']) {
      assert.ok(html.includes('components/prism-' + lang + '.min.js'), rel + ' should load prism-' + lang + ' itself')
    }
    assert.ok(html.indexOf('prism-tsx.min.js') < html.indexOf('prism-autoloader'), rel + ' should load TSX before the autoloader')
  }
  assert.ok(checked >= 15, 'expected the cheat sheets to be checked, got ' + checked)
})
