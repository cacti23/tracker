'use strict'
// 🖼 Cheat sheets (Adi, 2026-12-23): his own cheat sheet images in System Design's study tools,
// searchable by the text typed out for each image.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { loadAppWithDom, evalIn } = require('./load-app')

const ROOT = path.join(__dirname, '..')
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
const DIR = path.join(ROOT, 'sysdesign', 'cheatsheets')

function sheets() {
  const sandbox = {}
  vm.runInNewContext(fs.readFileSync(path.join(DIR, 'cheatsheets.js'), 'utf8') + '\nthis.out = CHEATSHEETS', sandbox)
  return sandbox.out
}

test('Cheat sheets opens in-pane from System Design study tools', () => {
  assert.match(HTML, /id="nav-cheatsheets" data-hub="sd" data-click="loadEmbed" data-args='\["cheatsheets"\]'/)
  const { sandbox, getElement } = loadAppWithDom()
  evalIn(sandbox, "loadEmbed('cheatsheets')")
  assert.equal(getElement('page-frame').getAttribute('src'), 'sysdesign/cheat-sheets.html')
  assert.match(getElement('page-title').textContent, /Cheat sheets/)
})

test('every cheat sheet has its image, a title, tags and its text typed out', () => {
  const list = sheets()
  assert.ok(list.length >= 2)
  const files = new Set()
  for (const c of list) {
    assert.ok(fs.existsSync(path.join(DIR, c.file)), c.file + ' is in sysdesign/cheatsheets/')
    assert.ok(!files.has(c.file), c.file + ' listed once'); files.add(c.file)
    assert.ok(c.title && Array.isArray(c.tags) && c.tags.length, c.file + ' has a title and tags')
    assert.ok(c.text.length > 100, c.file + ' has its text typed out, so search can find it')
  }
})

test('the page loads only its own files (no inline script, so no CSP hash to keep)', () => {
  const page = fs.readFileSync(path.join(ROOT, 'sysdesign', 'cheat-sheets.html'), 'utf8')
  assert.ok(!/<script>(?!\s*<\/script>)/.test(page))
  assert.match(page, /<script src="cheatsheets\/cheatsheets.js"><\/script>\s*<script src="cheat-sheets.js">/)
})
