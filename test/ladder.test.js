'use strict'
// 🪜 Revision ladder: Blind 75 → NeetCode 150 → NeetCode 250 → every question. The lists, the progress read from
// the recall grades, and the dashboard sets drawn from one rung.
process.env.TZ = 'Asia/Kolkata'

const test = require('node:test')
const assert = require('node:assert')
const { loadAppWithDom, evalIn } = require('./load-app')

function app(seed) {
  const ctx = loadAppWithDom(seed)
  ctx.ev = code => evalIn(ctx.sandbox, code)
  return ctx
}
const revise = map => ({ 'dsa-revise-v1': JSON.stringify(map) })
const solid = { interval: 4, last: '2026-12-20T05:00:00Z', grade: 'solid' }
const shaky = { interval: 2, last: '2026-12-20T05:00:00Z', grade: 'shaky' }

test('the lists: 75 and 150 distinct problems, and NeetCode 150 holds all of Blind 75', () => {
  const { ev } = app()
  const b75 = ev(`RUNG_BLIND_75`)
  const nc = ev(`RUNG_NEETCODE_150`)
  assert.equal(new Set(b75).size, 75)
  assert.equal(b75.length, 75, 'no number twice')
  assert.equal(new Set(nc).size, 150)
  assert.equal(nc.length, 150, 'no number twice')
  b75.forEach(n => assert.ok(nc.includes(n), n + ' is on Blind 75 but not NeetCode 150'))
  const nc250 = ev(`RUNG_NEETCODE_250`)
  assert.equal(nc250.length, 249, 'NeetCode 250 has 249 LeetCode problems (see the note in data.js)')
  assert.equal(new Set(nc250).size, 249, 'no number twice')
  nc.forEach(n => assert.ok(nc250.includes(n), n + ' is on NeetCode 150 but not NeetCode 250'))
})

test('every list problem is either a tracker question or a LeetCode link, never both', () => {
  const { ev } = app()
  const inTracker = new Set(ev(`[...rungKeys('all')]`))
  const extras = ev(`RUNG_EXTRAS`)
  ev(`RUNG_NEETCODE_250`).forEach(n => {
    const here = inTracker.has('LC_' + n)
    assert.ok(here !== !!extras[n], n + (here ? ' is in the tracker and also in RUNG_EXTRAS' : ' is missing from both'))
  })
  Object.keys(extras).forEach(n => assert.ok(ev(`RUNG_NEETCODE_250`).includes(Number(n)), n + ' in RUNG_EXTRAS is on no list'))
  // A 🔁 stand-in counts on the rung in its list problem's place, so the rung plus the unmatched links is the whole list.
  const unmatched = r => ev(`rungExtras('${r}').filter(x => !x.standIn).length`)
  assert.equal(ev(`rungKeys('b75').size`) + unmatched('b75'), 75)
  assert.equal(ev(`rungKeys('nc150').size`) + unmatched('nc150'), 150)
  assert.equal(ev(`rungKeys('nc250').size`) + unmatched('nc250'), 249)
  ev(`rungExtras('nc250')`).forEach(x => assert.match(x.link, /^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/))
})

test('🔁 stand-ins: each replaces a missing list problem, is a tracker question on no list, and stands in once', () => {
  const { ev } = app()
  const inTracker = new Set(ev(`[...rungKeys('all')]`))
  const extras = ev(`RUNG_EXTRAS`)
  const onAList = new Set(ev(`RUNG_NEETCODE_250`).map(n => 'LC_' + n))
  const standIns = ev(`RUNG_STANDINS`)
  const used = Object.values(standIns)
  assert.equal(new Set(used).size, used.length, 'no tracker question stands in twice')
  Object.entries(standIns).forEach(([n, k]) => {
    assert.ok(extras[n], n + ' has a stand-in but is not a missing list problem')
    assert.ok(inTracker.has(k), k + ' (for ' + n + ') is not a tracker question')
    assert.ok(!onAList.has(k), k + ' (for ' + n + ') is already on a list, so it would fill no gap')
  })
})

test('a stand-in counts on the rung where its list problem first appears and every rung above', () => {
  const { ev } = app(revise({ LC_448: solid }))
  // 73 Set Matrix Zeroes is on Blind 75; 448 stands in for it.
  ;['b75', 'nc150', 'nc250'].forEach(r => assert.ok(ev(`rungKeys('${r}').has('LC_448')`), 'LC_448 missing from ' + r))
  assert.equal(ev(`rungKeys('b75').has('LC_73')`), false)
  assert.deepEqual(ev(`rungStandInFor('LC_448', 'b75')`), { num: 73, title: 'Set Matrix Zeroes' })
  assert.equal(ev(`rungStandInFor('LC_1', 'b75')`), null)
  assert.equal(ev(`rungProgress('b75').solid`), 1, 'its own ✓ grade moves the rung')
  // 36 Valid Sudoku joins at NeetCode 150, so its stand-in is not on Blind 75.
  assert.equal(ev(`rungKeys('b75').has('LC_37')`), false)
  assert.ok(ev(`rungKeys('nc150').has('LC_37')`))
  // The replaced problem keeps its LeetCode link, now naming the stand-in.
  const x = ev(`rungExtras('b75').find(e => e.num === 73)`)
  assert.equal(x.standIn, 'LC_448')
  assert.match(x.link, /set-matrix-zeroes/)
})

test('progress comes from the grades: ✓ solid, ~/✗ (or queued to re-code) weak, never graded todo', () => {
  const { ev } = app({
    ...revise({ LC_1: solid, LC_121: shaky, LC_238: solid }),
    'dsa-code-force-v1': JSON.stringify({ LC_238: true }),
  })
  assert.equal(ev(`rungMark('LC_1')`), 'solid')
  assert.equal(ev(`rungMark('LC_121')`), 'weak')
  assert.equal(ev(`rungMark('LC_238')`), 'weak', 'a ✓ still queued to re-code after a ✗ is not climbed yet')
  assert.equal(ev(`rungMark('LC_15')`), 'todo')
  const p = ev(`rungProgress('b75')`)
  assert.deepEqual({ solid: p.solid, weak: p.weak }, { solid: 1, weak: 2 })
  assert.equal(p.solid + p.weak + p.todo, p.total)
  assert.equal(ev(`currentRung()`), 'b75')
})

test('once every Blind 75 question here is ✓, the current rung moves to NeetCode 150', () => {
  const { ev } = app()
  const keys = ev(`[...rungKeys('b75')]`)
  const ctx = app(revise(Object.fromEntries(keys.map(k => [k, solid]))))
  assert.equal(ctx.ev(`rungProgress('b75').solid`), keys.length)
  assert.equal(ctx.ev(`currentRung()`), 'nc150')
})

test('a rung set spans every topic with none picked, holds only that rung, and puts not-yet-✓ first', () => {
  const { ev } = app()
  const b75 = ev(`[...rungKeys('b75')]`)
  // Every Blind 75 question but five is ✓ (and resting long ago, so it can come up).
  const open = b75.slice(0, 5)
  const old = { interval: 1, last: '2026-11-01T05:00:00Z', grade: 'solid' }
  const ctx = app(revise(Object.fromEntries(b75.filter(k => !open.includes(k)).map(k => [k, old]))))
  ctx.ev(`_qpTopics = new Set(); _qpRung = 'b75'; _qpCount = 8; _renderQuickPractice(); _qpGenerate()`)
  const got = ctx.ev(`_qpResults.map(([k]) => k)`)
  assert.equal(got.length, 8)
  got.forEach(k => assert.ok(b75.includes(k), k + ' is not on Blind 75'))
  assert.deepEqual(new Set(got.slice(0, 5)), new Set(open), 'the five not yet ✓ come first')
})

test('the rung is saved with the set and an unknown one falls back to no limit', () => {
  const { ev, localStorage } = app()
  ev(`_qpSetRung('nc150')`)
  assert.equal(JSON.parse(localStorage.getItem('dsa-qp-state-v1')).rung, 'nc150')
  ev(`_loadQpState()`)
  assert.equal(ev(`_qpRung`), 'nc150')
  localStorage.setItem('dsa-qp-state-v1', JSON.stringify({ rung: 'gone' }))
  ev(`_loadQpState()`)
  assert.equal(ev(`_qpRung`), 'all')
})

test('the dashboard draws the ladder with the current rung marked, and Practice builds that set', () => {
  const ctx = app()
  ctx.ev(`loadDashboard()`)
  const html = ctx.getElement('ladder-panel').innerHTML
  assert.match(html, /Revision ladder/)
  assert.match(html, /Blind 75[^<]*<span class="ladder-here">you are here/)
  assert.match(html, /list problems aren't in the tracker yet/)
  assert.match(html, /Set Matrix Zeroes<\/a> <span class="ladder-standin">🔁 448\. Find All Numbers Disappeared/, 'a replaced problem names its stand-in')
  assert.doesNotMatch(html, /on LeetCode<\/span>/, 'every list problem is in the tracker or has a stand-in, so no rung counts links')
  ctx.ev(`_dashPracticeRung('b75')`)
  assert.equal(ctx.ev(`_qpRung`), 'b75')
  assert.ok(ctx.ev(`_qpResults.length`) > 0)
  const b75 = new Set(ctx.ev(`[...rungKeys('b75')]`))
  ctx.ev(`_qpResults.map(([k]) => k)`).forEach(k => assert.ok(b75.has(k)))
  ctx.ev(`_qpCount = 75; _qpGenerate()`)
  const rows = ctx.getElement('qp-results').innerHTML
  assert.ok(ctx.ev(`_qpResults.some(([k]) => k === 'LC_448')`), 'a full Blind 75 set holds the stand-in')
  assert.match(rows, /class="ladder-standin[^"]*" title="Stand-in for 73\. Set Matrix Zeroes/)
  ctx.ev(`_dashPracticeRung('all')`)
  assert.ok(ctx.ev(`_qpResults.length`) > 0, 'the last rung picks every topic, so it can generate')
})

test('every rung can be finished here: each list problem is a tracker question or has a 🔁 stand-in', () => {
  const { ev } = app()
  assert.equal(ev(`rungKeys('b75').size`), 75)
  assert.equal(ev(`rungKeys('nc150').size`), 150)
  assert.equal(ev(`rungKeys('nc250').size`), 249)
  assert.deepEqual(ev(`rungExtras('nc250').filter(x => !x.standIn)`), [])
  // The problems that had no close match are real questions now, each in one pattern of its topic.
  ;[54, 48, 271, 134, 7, 2013, 304, 1071].forEach(n => {
    const where = ev(`Object.entries(TOPIC_MODULES).filter(([t, m]) => m.questions['LC_${n}']).map(([t, m]) => m.patterns.filter(p => p.questionIds.includes('LC_${n}')).length)`)
    assert.deepEqual(where, [1], 'LC_' + n + ' is in one topic and one pattern')
  })
})

test('📋 the sidebar lists Blind 75, NeetCode 150 and NeetCode 250 with Solved counts', () => {
  const ctx = app({ 'dsa-progress-v1': JSON.stringify({ LC_1: { status: 'Solved' }, LC_448: { status: 'Solved' } }) })
  ctx.ev(`_buildListNav()`)
  const html = ctx.getElement('nav-lists').innerHTML
  ;['b75', 'nc150', 'nc250'].forEach(k => assert.match(html, new RegExp('id="nav-list-' + k + '"')))
  assert.doesNotMatch(html, /nav-list-all/, 'the last rung is every question, which the topics already cover')
  assert.deepEqual(ctx.ev(`_listNavCounts('b75')`), { solved: 2, total: 75 }, 'LC_448 counts as the stand-in for Set Matrix Zeroes')
  assert.match(html, /id="nav-badge-list-b75"[^>]*>2\/75</)
})

test('📋 a list page shows every problem grouped by topic, with stand-ins naming the original', () => {
  const ctx = app(revise({ LC_1: solid, LC_121: shaky }))
  ctx.ev(`loadList('b75')`)
  const html = ctx.getElement('view-list').innerHTML
  assert.equal((html.match(/class="ps-q-row recent-row"/g) || []).length, 75)
  assert.match(html, /75 problems · <span class="rg-solid">✓ 1<\/span> · 1 ~\/✗ to fix · 73 not graded yet/)
  assert.match(html, /Find All Numbers Disappeared in an Array<\/span><a href="https:\/\/leetcode\.com\/problems\/set-matrix-zeroes\/"[^>]*>🔁 73\. Set Matrix Zeroes<\/a>/)
  assert.match(html, /Spiral Matrix/, 'a problem added for the list is there as itself')
  assert.equal(ctx.ev(`localStorage.getItem(CURRENT_VIEW_KEY)`), 'list:b75')
  ctx.ev(`loadList('gone')`)
  assert.equal(ctx.ev(`localStorage.getItem(CURRENT_VIEW_KEY)`), 'dashboard', 'an unknown list falls back to the dashboard')
})
