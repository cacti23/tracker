'use strict'
// Dashboard Quick Practice: the seven fixes from the 2026-12-17 check of the practice flow.
// Each test fails on the code before that change.
process.env.TZ = 'Asia/Kolkata'

const test = require('node:test')
const assert = require('node:assert')
const { loadAppWithDom, evalIn } = require('./load-app')

function fakeDate(nowMs) {
  return class extends Date {
    constructor(...a) { super(...(a.length ? a : [nowMs])) }
    static now() { return nowMs }
  }
}
function app(iso = '2026-12-17T04:00:00Z') {
  const ctx = loadAppWithDom()
  ctx.sandbox.Date = fakeDate(Date.parse(iso))
  ctx.ev = code => evalIn(ctx.sandbox, code)
  ctx.at = iso2 => { ctx.sandbox.Date = fakeDate(Date.parse(iso2)) }
  return ctx
}
const EV = '({ stopPropagation() {} })'
const keysOf = (ev, topic) => ev(`Object.keys(TOPIC_MODULES[${JSON.stringify(topic)}].questions)`)

test('Graded: + and − keep the rows you graded and their marks (they used to regenerate the set)', () => {
  const { ev } = app()
  const ks = keysOf(ev, 'heap').slice(0, 6)
  ks.slice(0, 3).forEach(k => ev(`gradeRevise(${JSON.stringify(k)}, 'shaky')`))
  ks.slice(3).forEach(k => ev(`gradeRevise(${JSON.stringify(k)}, 'forgot')`))
  ev(`_qpTopics = new Set(['heap']); _qpRevised = true; _qpCount = 10; _renderQuickPractice(); _qpGenerate()`)
  const before = ev(`_qpResults.map(([k]) => k)`)
  assert.equal(before.length, 6)
  ev(`_qpReviseGrade(${EV}, ${JSON.stringify(before[0])}, 'solid'); _qpReviseGrade(${EV}, ${JSON.stringify(before[1])}, 'shaky')`)

  ev(`_qpAdjCount(1)`)
  assert.deepEqual(ev(`_qpResults.map(([k]) => k)`), before, '+ with nothing more to add leaves the list as it is')
  assert.deepEqual(ev(`Array.from(_qpDoneThisSession).sort()`), [before[0], before[1]].sort(), 'marks survive +')

  ev(`_qpAdjCount(-1)`)
  assert.equal(ev(`_qpResults.length`), 6, '− never cuts a ✗ or ~ row, and keeps the row you just graded ✓')
  assert.ok(ev(`_qpResults.some(([k]) => k === ${JSON.stringify(before[0])})`))
  assert.equal(ev(`_qpDoneThisSession.size`), 2)
})

test('Graded: − drops ungraded ✓ rows from the end', () => {
  const { ev, at } = app('2026-12-10T04:00:00Z')
  const ks = keysOf(ev, 'trees').slice(0, 4)
  ev(`gradeRevise(${JSON.stringify(ks[0])}, 'forgot')`)
  ks.slice(1).forEach(k => ev(`gradeRevise(${JSON.stringify(k)}, 'solid')`))
  at('2026-12-17T04:00:00Z')                                    // ✓ rows are due for recall again
  ev(`gradeRevise(${JSON.stringify(ks[0])}, 'forgot')`)
  ev(`_qpTopics = new Set(['trees']); _qpRevised = true; _qpCount = 4; _renderQuickPractice(); _qpGenerate()`)
  assert.equal(ev(`_qpResults.length`), 4)
  ev(`_qpAdjCount(-1)`); ev(`_qpAdjCount(-1)`)
  const left = ev(`_qpResults.map(([k]) => k)`)
  assert.equal(left.length, 2)
  assert.equal(left[0], ks[0], 'the ✗ row stays first')
})

test('Generate keeps your count when fewer are due, and says why the list is short', () => {
  const { ev } = app()
  const ks = keysOf(ev, 'trie')
  ev(`_qpTopics = new Set(['trie']); _qpCount = 10; _renderQuickPractice()`)
  ks.slice(0, ks.length - 2).forEach(k => ev(`_practiceGrade(null, ${JSON.stringify(k)}, 'solid', true)`))
  ev(`_qpGenerate()`)
  assert.equal(ev(`_qpResults.length`), 2)
  assert.equal(ev(`_qpCount`), 10, 'the count you picked is kept for the next Generate')
  assert.match(ev(`_qpRowsHtml()`), /Only 2 due now/)
  ev(`_renderQuickPractice()`)
  assert.match(ev(`document.getElementById('quick-practice-panel').innerHTML`), /max&nbsp;2 due now/, '"max N" counts what can come up now')
})

test('no note when a topic simply has fewer questions than the count', () => {
  const { ev } = app()
  ev(`_qpTopics = new Set(['trie']); _qpCount = 50; _qpGenerate()`)
  assert.doesNotMatch(ev(`_qpRowsHtml()`), /due now/)
})

test('every question resting: the message says when the first comes back, not "No questions found"', () => {
  const { ev } = app()
  ev(`_qpTopics = new Set(['trie']); _qpCount = 50; _renderQuickPractice()`)
  keysOf(ev, 'trie').forEach(k => ev(`_practiceGrade(null, ${JSON.stringify(k)}, 'solid', true)`))
  ev(`_qpGenerate()`)
  const msg = ev(`document.getElementById('qp-results').innerHTML`)
  assert.doesNotMatch(msg, /No questions found/)
  assert.match(msg, /resting after a recent solve/)
  assert.match(msg, /comes back on /, 'a first ✓ rests two days, so not "tomorrow"')
})

test('a ✗ later graded ✓ on its card ranks first in both Graded lists', () => {
  const { ev, at } = app('2026-12-15T04:00:00Z')
  const k = JSON.stringify(keysOf(ev, 'heap')[0])
  ev(`gradeRevise(${k}, 'forgot')`)
  at('2026-12-16T04:00:00Z')
  ev(`gradeRevise(${k}, 'solid')`)                               // a card ✓: not a clean solve, so the must-code flag stays
  ev(`_qpTopics = new Set(['heap']); _qpRevised = true; _qpCount = 50; _qpGenerate()`)
  assert.equal(ev(`_qpResults[0][0]`), JSON.parse(k), 'dashboard Graded')
  ev(`_psMode = 'graded'`)
  assert.equal(ev(`_psModePool('heap', 50)[0][0]`), JSON.parse(k), 'topic Graded shows it too (it used to hide it)')
})

test('grades from a dashboard set go into 🕘 Recent', () => {
  const { ev } = app()
  ev(`_qpTopics = new Set(['trees']); _qpCount = 2; _qpGenerate()`)
  const k = ev(`_qpResults[0][0]`)
  ev(`_practiceGrade(null, ${JSON.stringify(k)}, 'shaky', true)`)
  assert.deepEqual(ev(`getRecentLog().map(e => [e.lcKey, e.grade])`), [[k, 'shaky']])
})

test('a generated set stays on later days until you Clear it (yesterday\'s 30 vanished on refresh)', () => {
  const { ev, at } = app('2026-12-21T15:00:00Z')
  ev(`_qpTopics = new Set(['trees']); _qpCount = 3; _qpGenerate()`)
  const keys = ev(`_qpResults.map(([k]) => k)`)
  ev(`_practiceGrade(null, _qpResults[0][0], 'shaky', true)`)
  at('2026-12-22T04:00:00Z')
  ev(`_loadQpState()`)
  assert.deepEqual(ev(`_qpResults.map(([k]) => k)`), keys, 'next day: the same set, same order')
  assert.equal(ev(`_qpDoneThisSession.size`), 1, 'and what you graded in it')
  assert.deepEqual(ev(`Array.from(_qpTopics)`), ['trees'])
  at('2026-12-30T04:00:00Z')
  ev(`_loadQpState()`)
  assert.equal(ev(`_qpResults.length`), 3, 'a week later too')
  ev(`confirm = () => true; _qpClear()`)
  ev(`_loadQpState()`)
  assert.equal(ev(`_qpResults`), null, 'gone only after Clear')
})

test('a saved set from before the day field still loads', () => {
  const { ev, localStorage } = app()
  const k = keysOf(ev, 'trees')[0]
  localStorage.setItem('dsa-qp-state-v1', JSON.stringify({ topics: ['trees'], count: 1, revised: false, results: [k], doneThisSession: [] }))
  ev(`_loadQpState()`)
  assert.deepEqual(ev(`_qpResults.map(([x]) => x)`), [k])
})

test('+ adds the weakest question first, like Generate', () => {
  const { ev } = app()
  ev(`_qpTopics = new Set(['trees']); _qpCount = 1; _renderQuickPractice(); _qpGenerate()`)
  const first = ev(`_qpResults[0][0]`)
  const shaky = keysOf(ev, 'trees').find(k => k !== first)
  ev(`gradeRevise(${JSON.stringify(shaky)}, 'shaky')`)
  ev(`_qpAdjCount(1)`)
  assert.deepEqual(ev(`_qpResults.map(([k]) => k)`), [first, shaky])
})

test('the closing banner counts graded rows, and says "graded" after a reload too', () => {
  const { ev } = app()
  ev(`_qpTopics = new Set(['trees']); _qpCount = 2; _renderQuickPractice(); _qpGenerate()`)
  ev(`_qpResults.forEach(([k]) => _practiceGrade(null, k, 'forgot', true))`)
  // The test DOM can't insert the banner, so catch what would be inserted.
  ev(`globalThis.__banners = []; _doneBanner = (el, html) => __banners.push(html)`)
  ev(`_loadQpState(); _renderQuickPractice()`)
  const banners = ev(`__banners`)
  assert.equal(banners.length, 1)
  assert.match(banners[0], /^✅ Session complete · <span[^>]*>2 graded/)
})
