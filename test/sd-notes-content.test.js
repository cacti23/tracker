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


test('Redis command explanations cover the commands used in the study notes', () => {
  for (const phrase of [
    'SET key value</code> — write or replace a string',
    'GET key</code> — read a string',
    'INCR key</code> — atomically add one',
    'EXPIRE key seconds</code> — attach a countdown',
    'TTL key</code> — read the remaining lifetime',
    'ZREMRANGEBYSCORE key min max</code> — remove members in a score range',
    'GEOADD key [NX | XX] [CH] longitude latitude member',
    'GEOSEARCH key FROMLONLAT longitude latitude BYRADIUS radius unit',
    'PUBLISH channel message</code> — send to active subscribers',
    'XREADGROUP GROUP group consumer',
    'XACK key group id</code> — acknowledge completed work',
    'XAUTOCLAIM'
  ]) assert.ok(html.includes(phrase), 'Missing Redis command explanation: ' + phrase)
});

test('Redis Pub/Sub and Streams have distinct delivery guarantees', () => {
  assert.match(html, /At-most-once means a missed message is gone/);
  assert.match(html, /dedicated connection/);
  assert.match(html, /XACK key group id[\s\S]*?does <b>not<\/b> delete the entry from the stream/);
  assert.match(html, /Pending Entries List/);
});

test('Redis GEO notes use the current GEOSEARCH command and documented complexity', () => {
  assert.match(html, /Longitude comes first, latitude second/);
  assert.match(html, /BYBOX width height unit/);
  assert.match(html, /O\(N \+ log\(M\)\)/);
  assert.doesNotMatch(html, /M is the total number of items in the index/);
});


test('Redis command examples remain executable and cover recovery paths', () => {
  assert.match(html, /GEOSEARCH places FROMLONLAT -73\.9857 40\.7484 BYRADIUS 3 KM ASC COUNT 10 WITHDIST WITHCOORD/);
  assert.match(html, /EVAL 'local count=redis\.call\("INCR",KEYS\[1\]\)/);
  assert.match(html, /Atomic sliding-window script/);
  assert.match(html, /SSUBSCRIBE orders\.created[\s\S]*SPUBLISH orders\.created[\s\S]*SUNSUBSCRIBE orders\.created/);
  assert.match(html, /XCLAIM orders workers worker-2[\s\S]*XAUTOCLAIM orders workers worker-2/);
  assert.doesNotMatch(html, /EVAL "&lt;script&gt;"/);
});
