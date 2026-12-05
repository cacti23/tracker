'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const html = fs.readFileSync(path.join(root, 'sysdesign', 'system-design.html'), 'utf8')
const sequences = fs.readFileSync(path.join(root, 'sysdesign', 'seqs.js'), 'utf8')
const glossary = fs.readFileSync(path.join(root, 'sysdesign', 'glossary.js'), 'utf8')

test('System Design notes and sequence captions read as standalone study material', () => {
  for (const [name, content] of [['notes', html], ['sequences', sequences], ['glossary', glossary]]) {
    assert.doesNotMatch(content, /not in the article|article's example|not in article|in the comments|comments box|the comment says/i, name)
  }
})

test('Cache-Control distinguishes freshness, revalidation, private caching and no-store', () => {
  const start = html.indexOf('Let clients reuse a response: Cache-Control and ETag')
  const end = html.indexOf('<h5>⏳ Long jobs:', start)
  assert.ok(start >= 0 && end > start, 'cache section exists')
  const section = html.slice(start, end)
  for (const term of ['max-age', 'private', 'no-cache', 'no-store', 'If-None-Match', '304 Not Modified']) {
    assert.ok(section.includes(term), 'cache section explains ' + term)
  }
  assert.match(section, /not.*complete privacy or security guarantee/i)
})

test('logical shard guidance does not conflate fixed partitions with a consistent-hash ring', () => {
  assert.ok(html.includes('id="sd-shard-live-insights"'))
  assert.ok(html.includes('href="#sd-shard-live-insights"'))
  assert.match(html, /fixed logical-partition approach[\s\S]*?not identical to, a consistent-hash ring/i)
})
