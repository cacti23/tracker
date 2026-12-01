'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'notebook.css'), 'utf8')

test('custom text fields retain a visible keyboard focus indicator', () => {
  for (const selector of [
    '.note-area:focus-visible',
    '.note-editor-title:focus-visible',
    '.note-editor-body:focus-visible',
    '.note-search:focus-visible',
    '.sub-input:focus-visible',
    '.ps-count-input:focus-visible'
  ]) assert.ok(css.includes(selector), selector)
  assert.match(css, /\.ps-count-input:focus-visible[\s\S]*?outline:\s*2px solid var\(--accent\)/)
})
