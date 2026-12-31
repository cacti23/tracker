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

// Adi, 2026-12-31: a test may bring chains too, but a chain comes whole, step 1 first, never one step alone.
test('a test serves a chain whole and in story order, or not at all', () => {
  const now = '2026-12-23'
  const all20 = MQ.smartPick(items, 20, now)
  assert.equal(all20.length, items.length, 'room for everything: every chain comes in')
  const set = MQ.ladder(MQ.smartPick(items, 20, now)).map((x) => x.id.replace('XX-Q0', ''))
  for (const c of MQ.chains(items, items).map(ids)) {
    const at = set.indexOf(c[0])
    assert.deepEqual(set.slice(at, at + c.length), c, 'chain ' + c.join(',') + ' sits together in story order')
  }
  // n = 3: the due-miss chain (3 steps) fits and comes first; nothing is cut in half.
  assert.deepEqual(ids(MQ.ladder(MQ.smartPick(items, 3, now, () => 0))), ['10', '11', '12'])
  for (let n = 1; n <= 13; n++) {
    const got = MQ.smartPick(items, n, now, Math.random)
    for (const c of MQ.chains(got, items)) assert.ok(c.every((x) => got.includes(x)), 'n=' + n + ': no chain comes in part')
    assert.ok(got.length <= Math.max(n, 3), 'n=' + n + ': a set stays its size')
  }
  // A filtered pool (🔁 Redo holds only step 2) still brings the chain whole from the bank.
  const redo = items.filter((x) => x.redo)
  assert.deepEqual(ids(MQ.smartPick(redo, 20, now, null, items)), ['10', '11', '12'])
  assert.deepEqual(ids(MQ.whole([items.find((x) => x.id === 'XX-Q033')], items)), ['30', '31', '33', '32'])
})

// 🎬 Map scenes and multi-line Map rows (Adi, 2026-12-31): context first, options on their own lines.
const MAP = ['# 🗃️ Question bank · YY', '', '🧭 Article flow v1', '', '## ⚡ Rapid · 🗺️ Map',
  '| ID | Date | Drill | Concept | Grade | Times | Question |', '|---|---|---|---|---|---|---|',
  '| YY-R001 | 2026-12-01 | 0 | – | – | 0 | 🆕 🧭 1/3 Intro · Made-up one. |',
  '| YY-R002 🎬 | 2026-12-01 | 0 | – | – | 0 | 🆕 🧭 2/3 Shop · Setup line.<br>Made-up two:<br>A) left<br>B) right |',
  '| YY-R003 🎬 ⭐ 🔁 | 2026-12-01 | 0 | – | ⚠️ | 1 | 🆕 🧭 2/3 Shop · Setup line. Made-up three. |',
  '| YY-R004 | 2026-12-01 | 0 | – | – | 0 | 🆕 🧭 3/3 End · Made-up four. |',
  '', '<details><summary>✅ ⚡ Rapid answers</summary>', '',
  '- **YY-R001** · **One.**', '- **YY-R002** · **Two parts:**', '  1. First.', '  2. Second.', '- **YY-R003** · Three.', '- **YY-R004** · Four.',
  '', '</details>', '', '## 🟢 Recall', ''].join('\n')
const map = MQ.parseFile('yy.md', MAP).items

test('a Map row can hold lines, and its answer can go on over indented lines', () => {
  const r2 = map.find((x) => x.id === 'YY-R002')
  assert.match(r2.question, /Setup line\.\nMade-up two:\nA\) left\nB\) right$/)
  assert.equal(r2.answer, '**Two parts:**\n1. First.\n2. Second.')
  assert.equal(map.find((x) => x.id === 'YY-R003').answer, 'Three.', 'an unindented line ends the answer')
  assert.deepEqual(MQ.parseOptions(r2.question).options.map((o) => o.k), ['A', 'B'])
})

test('🎬 Map rows of one stop come together in a test, in file order', () => {
  assert.equal(MQ.groupOf(map[1]), 'yy|Shop')
  assert.equal(MQ.groupOf(map[1]), MQ.groupOf(map[2]))
  assert.equal(MQ.groupOf(map[0]), '', 'an unmarked row is alone')
  const got = MQ.smartPick(map, 2, '2026-12-23', () => 0)
  assert.deepEqual(got.map((x) => x.id).sort(), ['YY-R002', 'YY-R003'], 'the miss brings its scene, which fills the set')
  assert.deepEqual(MQ.ladder([map[3], map[2], map[0], map[1]]).map((x) => x.id), ['YY-R001', 'YY-R002', 'YY-R003', 'YY-R004'])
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
