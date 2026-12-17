'use strict'
// Plain 🎲 sets share their slots across the picked topics by Google interview weight, and the
// dashboard names the day's cheat sheet from the date.
process.env.TZ = 'Asia/Kolkata'

const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const { loadAppWithDom, evalIn } = require('./load-app')

function fakeDate(nowMs) {
  return class extends Date {
    constructor(...a) { super(...(a.length ? a : [nowMs])) }
    static now() { return nowMs }
  }
}
function app(iso = '2026-12-18T04:00:00Z') {
  const ctx = loadAppWithDom()
  ctx.sandbox.Date = fakeDate(Date.parse(iso))
  ctx.ev = code => evalIn(ctx.sandbox, code)
  return ctx
}
const SIX = ['graph', 'dynamic-programming', 'trees', 'heap', 'stack', 'trie']
const countByTopic = (ev) => ev(`(() => { const c = {}; _qpResults.forEach(e => { c[e[2]] = (c[e[2]] || 0) + 1 }); return c })()`)

test('weights match the Google counts in google/company-topics.json', () => {
  const { ev } = app()
  const g = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'google', 'company-topics.json'), 'utf8'))
    .companies.find(c => c.name === 'Google').counts
  assert.equal(ev(`topicWeight('trees')`), g.trees)
  assert.equal(ev(`topicWeight('graph')`), g.graphs + g.unionfind)
  assert.equal(ev(`topicWeight('dynamic-programming')`), g.dp)
  assert.equal(ev(`topicWeight('heap')`), g.heaps)
  assert.equal(ev(`topicWeight('binary-search')`), g.binsearch)
  assert.equal(ev(`topicWeight('sliding-window')`), g.window)
  assert.equal(ev(`topicWeight('two-pointers')`), g.window)
  assert.equal(ev(`topicWeight('intervals')`), g.intervals)
  assert.equal(ev(`topicWeight('design')`), g.design)
  assert.equal(ev(`topicWeight('trie')`), g.trie)
  assert.equal(ev(`topicWeight('stack')`), g.stack)
  assert.equal(ev(`topicWeight('linked-list')`), g.linkedlist)
  assert.equal(ev(`topicWeight('recursion')`), ev(`TOPIC_WEIGHT_FLOOR`), 'a topic the reports never name still gets the floor')
  ev(`TOPICS`).forEach(t => assert.ok(ev(`topicWeight(${JSON.stringify(t.key)})`) > 0, t.key))
})

test('6 topics, 10 questions: every topic gets one, the rest go by Google weight', () => {
  const { ev } = app()
  ev(`_qpTopics = new Set(${JSON.stringify(SIX)}); _qpCount = 10; _renderQuickPractice(); _qpGenerate()`)
  assert.equal(ev(`_qpResults.length`), 10)
  assert.deepEqual(countByTopic(ev), { graph: 3, trees: 2, 'dynamic-programming': 2, heap: 1, trie: 1, stack: 1 })
  const keys = ev(`_qpResults.map(([k]) => k)`)
  assert.equal(new Set(keys).size, 10, 'no question twice')
  assert.equal(ev(`_qpResults[0][2]`), 'graph', 'rows take turns by topic, heaviest first')
  assert.equal(ev(`_qpResults[1][2]`), 'trees')
})

test('fewer slots than topics: each picked topic gets at most one, heavy topics more often', () => {
  const { ev } = app()
  const wins = {}
  for (let i = 0; i < 300; i++) {
    const a = ev(`(() => { const m = _qpShareSlots(${JSON.stringify(SIX)}.map(key => ({ key, w: topicWeight(key), n: 50 })), 3); return Object.fromEntries(m) })()`)
    assert.equal(Object.values(a).reduce((x, y) => x + y, 0), 3)
    assert.ok(Object.values(a).every(v => v <= 1))
    Object.entries(a).forEach(([k, v]) => { wins[k] = (wins[k] || 0) + v })
  }
  assert.ok(wins.graph > wins.stack, 'Graph (28) is picked more often than Stack (5)')
  assert.ok(wins.stack > 0, 'a light topic still comes up')
})

test('a topic with too few questions passes its slots on', () => {
  const { ev } = app()
  const a = ev(`Object.fromEntries(_qpShareSlots([{ key: 'graph', w: 28, n: 1 }, { key: 'stack', w: 5, n: 20 }], 6))`)
  assert.deepEqual(a, { graph: 1, stack: 5 })
})

test('✗ forgot and ~ shaky rows still come first in a plain set', () => {
  const { ev } = app()
  const st = ev(`Object.keys(TOPIC_MODULES.stack.questions)`).slice(0, 2)
  ev(`gradeRevise(${JSON.stringify(st[0])}, 'forgot'); gradeRevise(${JSON.stringify(st[1])}, 'shaky')`)
  ev(`_qpTopics = new Set(${JSON.stringify(SIX)}); _qpCount = 10; _qpGenerate()`)
  assert.equal(ev(`_qpResults[0][0]`), st[0])
  assert.equal(ev(`_qpResults[1][0]`), st[1])
  assert.equal(ev(`_qpResults.length`), 10)
})

test('cheat sheet: two days each in the set order, then round again', () => {
  const { ev } = app()
  const f = d => ev(`cheatsheetForDay(${JSON.stringify(d)})`)
  assert.deepEqual(f('2026-12-18'), { key: 'graph', day: 1, of: 2, upcoming: false })
  assert.deepEqual(f('2026-12-19'), { key: 'graph', day: 2, of: 2, upcoming: false })
  assert.equal(f('2026-12-20').key, 'dynamic-programming')
  assert.equal(f('2026-12-22').key, 'trees')
  assert.equal(f('2027-01-18').key, 'bit-manipulation', 'day 32 is the last sheet')
  assert.deepEqual(f('2027-01-19'), { key: 'graph', day: 1, of: 2, upcoming: false }, 'day 33 starts over')
  assert.equal(f('2026-12-17').upcoming, true)
  ev(`CHEATSHEET_PLAN.order`).forEach(k => assert.ok(ev(`TOPICS.some(t => t.key === ${JSON.stringify(k)} && t.cheatsheetUrl)`), k))
  assert.equal(new Set(ev(`CHEATSHEET_PLAN.order`)).size, ev(`TOPICS.length`), 'every topic once')
})

test('the dashboard names today\'s cheat sheet with a link to it', () => {
  const { ev } = app('2026-12-20T04:00:00Z')
  const html = ev(`_dashCheatsheetHtml()`)
  assert.match(html, /Today's cheat sheet/)
  assert.match(html, /href="dsa\/dp\.html"/)
  assert.match(html, /day 1 of 2/)
})
