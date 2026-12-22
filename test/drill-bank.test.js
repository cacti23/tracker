'use strict'
// Adi, 2026-12-22: one drill. 🔒 My questions and 💯 100 Drill became one page, 💯 Drill, reading the one
// question bank in the private repo (drills/questions). Sets climb like ⚡ Drill, topics follow the
// Recommended flow, and the one day of 100 Drill grades carries over by ID.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
global.LocalDate = require('../js/dates.js')
const MQ = require('../sysdesign/my-questions.js')
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8')

const it = (id, kind, round, section = 'x') => ({ id, kind, round, section })

test('types follow the four ⚡ Drill rounds', () => {
  assert.deepEqual([it('a', 'rapid', 'Rapid · Drill 0'), it('b', 'card', 'Recall 3'), it('c', 'card', 'Connect 1'),
    it('d', 'card', 'Chain 1·2'), it('e', 'card', 'Part 2')].map(MQ.typeOf), ['R', 'C', 'X', 'S', 'C'])
  assert.equal(MQ.match(it('d', 'card', 'Chain 1·2'), { section: 'all', pile: 'all', kind: 'all', type: 'S', grade: 'all', q: '' }), true)
  assert.equal(MQ.match(it('b', 'card', 'Recall 3'), { section: 'all', pile: 'all', kind: 'all', type: 'S', grade: 'all', q: '' }), false)
})

test('a set climbs Rapid → Recall → Connect → Scenario, chain steps in written order', () => {
  const set = [it('s3', 'card', 'Chain 1·3'), it('c1', 'card', 'Recall 1'), it('s1', 'card', 'Chain 1·1'),
    it('x1', 'card', 'Connect 1'), it('r1', 'rapid', 'Rapid'), it('s2', 'card', 'Chain 1·2')]
  assert.deepEqual(MQ.ladder(set).map(x => x.id), ['r1', 'c1', 'x1', 's1', 's2', 's3'])
})

test('topics follow the Recommended flow and carry the lesson name', () => {
  const files = ['payment-system', 'load-balancing', 'caching', 'net-request', 'mystery'].map(section => ({ section }))
  // Load balancing is part of Networking Essentials, so it comes after it, not first by name (Adi, 2026-12-22)
  assert.deepEqual(MQ.lessonOrder(files).map(f => f.section), ['net-request', 'load-balancing', 'caching', 'payment-system', 'mystery'])
  // Numbered like the notes' 🧭 sidebar sections: Caching is in 03 · Thinking in Scale
  assert.deepEqual(MQ.topicName('# x · CACHE · `sd-cache (caching)`', 'caching'),
    { tag: '03', name: 'Caching', part: 'Part 1 · Fundamentals', sec: '03 · Thinking in Scale' })
  assert.equal(MQ.topicName('', 'bitly-patterns').sec, 'Common Patterns')
  assert.equal(MQ.topicName('', 'scaling-reads').sec, '04 · Scaling Reads')
})

test('100 Drill grades carry over once through the id map, then the old key goes', async () => {
  const store = { 'tracker-sync-token': 't', 'tracker-sync-login': 'cacti23',
    'sd-drill100-v1': JSON.stringify({ 'POLD-Q001': { g: '❌', n: 1, last: '2026-12-22' }, 'POLD-Q002': { g: '✅', n: 2, last: '2026-12-21' } }),
    'sd-quiz-practice-v1': JSON.stringify({ 'NEW-Q002': { g: '⚠️', n: 1, u: 0, last: '2026-12-22' } }) }
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v }, removeItem: k => { delete store[k] } }
  const fetch = async (url) => { assert.match(url, /contents\/practice\/id-map\.json$/); return { ok: true, json: async () => ({ 'POLD-Q001': 'NEW-Q001', 'POLD-Q002': 'NEW-Q002' }) } }
  assert.equal(await MQ.migrateDrill100({ localStorage: ls, fetch }), 1)
  const p = JSON.parse(store['sd-quiz-practice-v1'])
  assert.deepEqual(p['NEW-Q001'], { g: '❌', n: 1, u: 1, last: '2026-12-22' })
  assert.equal(p['NEW-Q002'].g, '⚠️', 'a newer grade on this page wins')
  assert.equal(store['sd-drill100-v1'], undefined)
  assert.equal(await MQ.migrateDrill100({ localStorage: ls, fetch: () => assert.fail('nothing left to carry') }), 0)
})

test('one 💯 Drill entry in the sidebar; the separate 100 Drill page is gone', () => {
  const html = read('index.html')
  assert.match(html, /id="nav-myquestions"[^>]*>\s*<span class="nav-topic-icon" aria-hidden="true">💯<\/span>\s*<span class="nav-topic-label">Drill<\/span>/)
  assert.doesNotMatch(html + read('js/notebook/views.js'), /drill100/)
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'sysdesign/drill100.html')), false)
  assert.match(read('sysdesign/my-questions.html'), /<h1>💯 Drill<\/h1>/)
})
