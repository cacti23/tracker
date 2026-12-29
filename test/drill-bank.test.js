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
  // No Common Patterns section: Bitly is a Scaling Reads review, first in 04 (Adi, 2026-12-29)
  assert.deepEqual(MQ.topicName('', 'bitly-patterns'), { tag: '04', name: 'Review: Bitly', part: 'Part 2 · The Patterns', sec: '04 · Scaling Reads' })
  assert.deepEqual(MQ.lessonOrder(['scaling-reads', 'bitly-patterns', 'numbers'].map(section => ({ section }))).map(f => f.section), ['numbers', 'bitly-patterns', 'scaling-reads'])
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

// Adi, 2026-12-28: the 🧭 article flow drills a lesson right after reading it. Rungs: 🗺️ Map → 🧠 Why →
// ⚖️ Decide → 🏗️ Build, on the same four rungs as the old Rapid → Recall → Connect → Scenario.
test('article flow: new round names land on the same rungs, Build steps are chains', () => {
  assert.deepEqual([it('w', 'card', 'Why 2'), it('d', 'card', 'Decide 4'), it('b', 'card', 'Build 1·3')].map(MQ.typeOf), ['C', 'X', 'S'])
  assert.deepEqual(MQ.chainOf(it('b', 'card', 'Build 2·3')).step, 3)
  assert.equal(MQ.chainOf(it('w', 'card', 'Why 2')), null)
})

test('article flow: Map rows read as Map and keep the article order inside a set', () => {
  const file = ['# 🗃️ Question bank · XX · `sd-x`', '', '🧭 Article flow v1.', '', '---', '', '## ⚡ Rapid · 🗺️ Map (article order)',
    '| ID | Date | Drill | Concept | Grade | Times | Question |', '|---|---|---|---|---|---|---|',
    '| XX-R001 | 2026-12-28 | 0 | – | – | 0 | 🆕 🧭 1/3 First · made-up one |',
    '| XX-R002 | 2026-12-28 | 0 | – | – | 0 | 🆕 🧭 2/3 Second · made-up two |',
    '| XX-R003 | 2026-12-28 | 0 | – | – | 0 | 🆕 🧭 3/3 Third · made-up three |', ''].join('\n')
  const items = MQ.parseFile('x.md', file).items
  assert.deepEqual(items.map(x => x.round), ['Map · Drill 0', 'Map · Drill 0', 'Map · Drill 0'])
  const why = it('w1', 'card', 'Why 1')
  const set = [items[2], why, items[0], items[1]]
  assert.deepEqual(MQ.ladder(set).map(x => x.id), ['XX-R001', 'XX-R002', 'XX-R003', 'w1'])
  // An older topic's Rapid rows still keep the picked order and their name
  const old = MQ.parseFile('y.md', file.replace('🧭 Article flow v1.', '')).items
  assert.equal(old[0].round, 'Rapid · Drill 0')
  assert.deepEqual(MQ.ladder([old[2], old[0]]).map(x => x.id), ['XX-R003', 'XX-R001'])
})

// Adi, 2026-12-28: 🔍 Dig chains push one Why card deeper, interviewer-style. A Dig chain may open with an
// older card (higher ID than its later steps), and Dig 1 is not Build 1.
test('article flow: Dig chains stay whole, apart from Build chains with the same number', () => {
  const card = (n, round) => ['### XX-Q' + String(n).padStart(3, '0'), '📅 First asked: 2026-12-28 · Drill 0 · ' + round + ' · concept –',
    '📊 Grade: – · Times asked: 0 · Last practised: 2026-12-28', '❓ **Made-up ' + n + '**', '', '<details><summary>✅ Answer</summary>', 'A.', '</details>', '']
  const file = ['# 🗃️ Question bank · XX · `sd-x`', '', '🧭 Article flow v1.', '', '## 🟢 Recall · 🟡 Connect · 🔴 Chains'].concat(
    card(9, 'Dig 1·2'), card(89, 'Dig 1·1'), card(94, 'Dig 1·3'), card(73, 'Build 1·1'), card(74, 'Build 1·2')).join('\n')
  const items = MQ.parseFile('x.md', file).items
  const cs = MQ.chains(items, items).map(c => c.map(x => x.id))
  assert.deepEqual(cs, [['XX-Q089', 'XX-Q009', 'XX-Q094'], ['XX-Q073', 'XX-Q074']])
  assert.equal(MQ.typeOf(items[0]), 'C')
  assert.equal(MQ.chainOf(items[0]).fam, 'dig')
})

test('article flow: a topic is marked new-flow from its own data, old topics are not', () => {
  const head = '# 🗃️ Question bank · T · `sd-t`\n\n🧭 Article flow v1 (2026-12-28).\n\n---\n\n## ⚡ Rapid · 🗺️ Map (article order)\n| ID | Date | Drill | Concept | Grade | Times | Question |\n|---|---|---|---|---|---|---|\n| T-R001 | 2026-12-28 | 0 | – | – | 0 | 🆕 🧭 1/2 Intro · Q? |\n\n<details><summary>✅ ⚡ Rapid answers</summary>\n\n- **T-R001** · **A.**\n\n</details>\n'
  assert.equal(MQ.isFlow(MQ.parseFile('t.md', head).items), true)
  const old = head.replace('🧭 Article flow v1 (2026-12-28).', 'Old format.')
  assert.equal(MQ.isFlow(MQ.parseFile('t.md', old).items), false)
  assert.equal(MQ.isFlow([{ round: 'Recall 3' }, { round: 'Connect 2' }, { round: 'Chain 1·2' }]), false)
  assert.equal(MQ.isFlow([{ round: 'Recall 3' }, { round: 'Dig 1·2' }]), true)
})
