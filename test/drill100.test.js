'use strict'
// Adi, 2026-12-21: 💯 100 Drill, about 100 ready-made questions per Recommended flow lesson.
// Like 🔒 My questions, the text lives only in the private repo (practice/NN-<lesson>.md); this
// public repo holds the page and its logic, never a question.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
global.LocalDate = require('../js/dates.js')
globalThis.MyQuestions = require('../sysdesign/my-questions.js')
const D = require('../sysdesign/drill100.js')

const ROOT = path.join(__dirname, '..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

// A made-up file in the build script's output shape (never real questions).
const card = (n, type, extra = '') => [
  `### PXX-Q00${n}${extra}`,
  `📅 First asked: 2026-12-21 · Drill 0 · ${type} · concept c${n}`,
  '📊 Grade: – · Times asked: 0 · Last practised: 2026-12-21',
  `❓ Question ${n}?`, 'A) yes', 'B) no', '',
  '<details><summary>✅ Answer</summary>', '', '**A. Yes.**', '', '</details>', '']
const FILE = ['# 💯 100 Drill · PXX · `example-lesson (Example Lesson)`', '', '## 🧩 Questions', '']
  .concat(card(1, '🔴 Scenario'), card(2, '🔴 Scenario'), card(3, '🟢 Recall', ' · ⭐ core'), card(4, '⚡ Rapid'), card(5, '🟡 Connect'), card(6, '⚡ Rapid'))
  .join('\n')

test('the build output parses with the shared card parser, types and lesson title intact', () => {
  const f = MyQuestions.parseFile('03-example-lesson.md', FILE)
  assert.equal(f.items.length, 6)
  assert.deepEqual(f.items.map(D.typeOf), ['S', 'S', 'C', 'R', 'X', 'R'])
  assert.equal(f.items[2].core, true)
  assert.equal(MyQuestions.answerKey(f.items[0].answer), 'A')
  assert.deepEqual(D.lessonOf(f), { section: '03-example-lesson', n: '03', id: 'example-lesson', name: 'Example Lesson' })
})

test('Mix keeps the ladder (Rapid → Recall → Connect → Scenario) and scenario steps stay in order', () => {
  const items = MyQuestions.parseFile('03-x.md', FILE).items
  const set = D.pickSet(items, {}, { type: 'mix', pile: 'all', size: 100 }, () => 0.5)
  assert.deepEqual(set.map(D.typeOf), ['R', 'R', 'C', 'X', 'S', 'S'])
  assert.deepEqual(set.filter(it => D.typeOf(it) === 'S').map(it => it.id), ['PXX-Q001', 'PXX-Q002'])
})

test('piles: not seen, misses, and one type only', () => {
  const items = MyQuestions.parseFile('03-x.md', FILE).items
  const p = D.record(D.record({}, 'PXX-Q004', '✅', '2026-12-21'), 'PXX-Q006', '❌', '2026-12-21')
  assert.equal(D.pickSet(items, p, { type: 'mix', pile: 'new', size: 100 }).length, 4)
  assert.deepEqual(D.pickSet(items, p, { type: 'mix', pile: 'miss', size: 100 }).map(it => it.id), ['PXX-Q006'])
  assert.deepEqual(D.pickSet(items, p, { type: 'R', pile: 'all', size: 100 }).map(D.typeOf), ['R', 'R'])
  assert.deepEqual(D.stats(items, p), { total: 6, seen: 2, ok: 1, miss: 1, by: { R: 2, C: 1, X: 1, S: 2 } })
})

test('owner only, wired into the System Design sidebar, grades synced, no question text here', async () => {
  assert.equal((await D.load({ localStorage: { getItem: () => null }, fetch: () => assert.fail('no fetch') })).state, 'locked')
  const html = read('index.html'), css = read('css/notebook.css')
  assert.match(html, /id="nav-drill100" data-hub="sd" data-click="loadEmbed" data-args='\["drill100"\]'/)
  assert.match(css, /body\[data-signed-in-as="cacti23"\] #nav-drill100 \{ display: flex; \}/)
  assert.match(read('js/notebook/views.js'), /drill100: +\{[^}]*src: 'sysdesign\/drill100.html', hub: 'sd'/)
  assert.match(read('js/notebook/main.js'), /'sd-drill100-v1'/)
  const page = read('sysdesign/drill100.html')
  assert.match(page, /<script src="my-questions.js"><\/script>\s*<script src="drill100.js"><\/script>/)
  assert.doesNotMatch(page + read('sysdesign/drill100.js'), /[A-Z]{2,6}-Q\d{3}/, 'no saved card IDs in the public repo')
})
