'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

test('company source inventory contains 329 unique, consecutively numbered URLs', () => {
  const dir = path.join(__dirname, '..', 'jobs', 'inventory')
  const files = ['company-sources-01.tsv', 'company-sources-02.tsv', 'company-sources-03.tsv']
  const rows = files.flatMap(file => fs.readFileSync(path.join(dir, file), 'utf8').trim().split(/\r?\n/))
  assert.equal(rows.length, 329)
  const ids = []
  const urls = []
  for (const row of rows) {
    const match = /^(src-\d{3})\t(https:\/\/\S+)$/.exec(row)
    assert.ok(match, 'invalid inventory row: ' + row)
    ids.push(match[1])
    urls.push(match[2])
    assert.doesNotThrow(() => new URL(match[2]))
  }
  assert.deepEqual(ids, Array.from({ length: 329 }, (_, i) => 'src-' + String(i + 1).padStart(3, '0')))
  assert.equal(new Set(urls).size, 329)
})

test('inventory documentation does not imply unverified India eligibility', () => {
  const readme = fs.readFileSync(path.join(__dirname, '..', 'jobs', 'inventory', 'README.md'), 'utf8')
  assert.match(readme, /not proof that each page is currently live, official, or hiring/i)
  assert.match(readme, /does not automatically prove India eligibility/i)
  assert.match(readme, /No A\/B\/C priority has been assigned yet/i)
})
