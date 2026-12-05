'use strict'
// ADR 0003: the public repo must not contain the private question data.
// This fails if a source file (anything outside test/) has a real card ID,
// a real grade line or a real "First asked"/"Last practised" date.
// Generic shape text (examples like "ID (e.g. DM-Q004", regexes in code,
// placeholders like "YYYY-MM-DD") is allowed.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')

// The generic example in the owner prompt text in sysdesign/system-design.html.
const ALLOWED_IDS = new Set(['DM-Q004'])

// Lines that only exist in a real card file.
const BAD_LINES = [
  [/^### [A-Z]{2,4}-(Q|R)\d+$/, 'a real card heading'],
  [/^Grade: [✅⚠️❌🔧⏭️]/, 'a real grade line'],
  [/Last practised: \d{4}-\d{2}-\d{2}/, 'a real Last practised date'],
  [/First asked: \d{4}-\d{2}-\d{2}/, 'a real First asked date'],
]
const BAD_ID = /\b[A-Z]{2,4}-(Q|R)\d{3}\b/

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(html|js|md|css)$/.test(e.name)) out.push(p)
  }
  return out
}

const roots = ['index.html', 'README.md', 'GLOSSARY.md', 'CLAUDE.md']
const dirs = ['docs', 'js', 'css', 'sysdesign']
const files = roots.filter((f) => fs.existsSync(path.join(ROOT, f)))
for (const d of dirs) if (fs.existsSync(path.join(ROOT, d))) files.push(...walk(path.join(ROOT, d), []))

test('no public source file contains the private question data', () => {
  const bad = []
  for (const f of files.sort()) {
    const lines = fs.readFileSync(f, 'utf8').split('\n')
    lines.forEach((line, i) => {
      for (const re of BAD_LINES) if (re[0].test(line)) bad.push(`${f}:${i + 1}  ${re[1]}`)
      const m = BAD_ID.exec(line)
      if (m && !ALLOWED_IDS.has(m[0])) bad.push(`${f}:${i + 1}  real card id ${m[0]}`)
    })
  }
  assert.deepEqual(bad, [])
})
