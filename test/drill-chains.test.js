'use strict'
// Adi, 2026-12-23: "chain questions cannot be practised on their own ... there's some context before and
// after it." A chain step never shows up alone in a set; 🔗 Chains practises one whole chain in story order.
// Made-up cards only, never real questions.
const { test } = require('node:test')
const assert = require('node:assert/strict')
global.LocalDate = require('../js/dates.js')
const MQ = require('../sysdesign/my-questions.js')

const card = (n, round, grade = '–', times = 0) => [
  '### XX-Q' + String(n).padStart(3, '0') + (grade === '🔧' ? ' · 🔁 redo' : ''),
  '📅 First asked: 2026-12-01 · ' + round + ' · concept –',
  '📊 Grade: ' + grade + ' · Times asked: ' + times + ' · Last practised: 2026-12-01',
  '❓ **Made-up ' + n + '**', '', '<details><summary>✅ Answer</summary>', 'A.', '</details>', '']
// Drill 0 (the merged 100 Drill) uses "Chain 1" for two different stories; Drill 4 writes "step N of N";
// Drill 1 ends a chain with its "story" retell and filed step 3 after it.
const FILE = ['# 🗃️ Question bank · XX', '## 🟢 Recall · 🔴 Chains'].concat(
  card(1, 'Drill 1 · Recall 1', '✅', 1),
  card(2, 'Drill 0 · Chain 1·1'), card(3, 'Drill 0 · Chain 1·2'),
  card(10, 'Drill 0 · Chain 1·1', '✅', 1), card(11, 'Drill 0 · Chain 1·2', '🔧', 1), card(12, 'Drill 0 · Chain 1·3', '✅', 1),
  card(20, 'Drill 4 · Chain 2 step 1 of 2', '✅', 1), card(21, 'Drill 4 · Chain 2 step 2 of 2', '✅', 1),
  card(30, 'Drill 1 · Chain 1·1'), card(31, 'Drill 1 · Chain 1·2'), card(32, 'Drill 1 · Chain 1 story'), card(33, 'Drill 1 · Chain 1·3'),
  card(40, 'Drill 1 · Connect 1')
).join('\n')
const items = MQ.parseFile('kafka.md', FILE).items
const ids = (l) => l.map((x) => x.id.replace('XX-Q0', ''))

test('chains: one per story, split where a drill reused a number, steps in story order', () => {
  assert.deepEqual(MQ.chains(items, items).map(ids), [['02', '03'], ['10', '11', '12'], ['20', '21'], ['30', '31', '33', '32']])
  assert.equal(MQ.chainOf(items.find((x) => x.id === 'XX-Q021')).step, 2)
  assert.equal(MQ.chainOf(items[0]), null, 'a Recall card is no chain')
  // One step in the list brings its whole chain.
  assert.deepEqual(MQ.chains([items.find((x) => x.id === 'XX-Q012')], items).map(ids), [['10', '11', '12']])
})

test('a count-based set never serves a chain step', () => {
  assert.deepEqual(ids(MQ.smartPick(items, 20, '2026-12-23')).sort(), ['01', '40'])
})

test('chain practice: due misses first, then never asked; Next chain moves on', () => {
  const now = '2026-12-23'
  assert.deepEqual(ids(MQ.chainPick(items, items, now)), ['10', '11', '12'], 'the chain with a due miss')
  const first = MQ.chainOf(items.find((x) => x.id === 'XX-Q010')).key
  assert.deepEqual(ids(MQ.chainPick(items, items, now, first)), ['02', '03'], 'then a chain never asked')
  const only = items.filter((x) => x.id === 'XX-Q011')
  assert.deepEqual(ids(MQ.chainPick(only, items, now, first)), ['10', '11', '12'], 'nothing else left: the same chain again')
  assert.deepEqual(MQ.chainPick([items[0]], items, now), [], 'no chain in the pool')
})

test('a reload keeps a chain practice a chain practice', () => {
  const c = MQ.chainPick(items, items, '2026-12-23')
  const f = { section: 'all', pile: 'all', kind: 'all', type: 'all', grade: 'all', q: '' }
  const snap = MQ.placeSnapshot('session', f, 20, { list: c, pool: items, i: 1, results: [], from: 'topics', mode: 'chain' }, 0)
  assert.equal(MQ.placeRestore(JSON.parse(JSON.stringify(snap)), items).sess.mode, 'chain')
  assert.equal(MQ.placeRestore({ v: 1, view: 'session', sess: { list: snap.sess.list, i: 0 } }, items).sess.mode, 'set', 'an older snapshot is a set')
})
