'use strict'
// ADR 0003: the public repo must not contain the private question data.
// This fails if any repo file (anything outside test/) has a real card ID,
// a real grade line or a real "First asked"/"Last practised" date.
// Generic shape text (examples like "ID (e.g. DM-Q004", regexes in code,
// placeholders like "YYYY-MM-DD") is allowed.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')

const ROOT = path.join(__dirname, '..')

// The generic example in the owner prompt text in sysdesign/system-design.html.
const ALLOWED_IDS = new Set(['DM-Q004'])

// Lines that only exist in a real card file.
const BAD_LINES = [
  [/^### [A-Z]{2,4}-(Q|R)\\d+$/, 'a real card heading'],
  [/^Grade: [✅⚠️❌🔧⏭️]/, 'a real grade line'],
  [/Last practised: \\d{4}-\\d{2}-\\d{2}/, 'a real Last practised date'],
  [/First asked: \\d{4}-\\d{2}-\\d{2}/, 'a real First asked date'],
]
const BAD_ID = /\\b[A-Z]{2,4}-(Q|R)\\d{3}\\b/
const SCANNABLE_FILE = /\\.(html|js|md|css|json|txt|xml|ya?ml)$/i

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'test' || e.name === '.git' || e.name === 'node_modules') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (SCANNABLE_FILE.test(e.name)) out.push(p)
  }
  return out
}

function findLeaks(files) {
  const bad = []
  for (const f of files) {
    fs.readFileSync(f, 'utf8').split('\\n').forEach((line, i) => {
      for (const re of BAD_LINES) if (re[0].test(line)) bad.push(`${f}:${i + 1}  ${re[1]}`)
      const m = BAD_ID.exec(line)
      if (m && !ALLOWED_IDS.has(m[0])) bad.push(`${f}:${i + 1}  real card id ${m[0]}`)
    })
  }
  return bad
}

test('boundary scanner detects private card IDs in every supported text file type', () => {
  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-boundary-'))
  const extensions = ['html', 'js', 'md', 'css', 'json', 'txt', 'xml', 'yaml', 'yml']
  try {
    for (const extension of extensions) {
      fs.writeFileSync(path.join(fixtureDir, `private-data.${extension}`), '### DM-Q999\\n')
    }

    const files = walk(fixtureDir, []).sort()
    assert.equal(files.length, extensions.length, 'all supported file types should be scanned')
    assert.equal(findLeaks(files).length, extensions.length, 'a private card ID in each file type should be detected')
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true })
  }
})

test('no public repo file contains the private question data', () => {
  const files = walk(ROOT, []).sort()
  assert.deepEqual(findLeaks(files), [])
})
