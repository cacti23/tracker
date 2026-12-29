'use strict'
// 🪜 Revision ladder: Blind 75 → NeetCode 150 → NeetCode 250 → Adi 350 → every question. The lists, the progress read from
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

test('every list problem is its exact tracker question: no links out, no stand-ins (v820)', () => {
  const { ev } = app()
  assert.deepEqual(ev(`Object.keys(RUNG_EXTRAS)`), [])
  assert.equal(ev(`typeof RUNG_STANDINS`), 'undefined')
  // The 23 that had 🔁 stand-ins are real questions now: one topic, one pattern, a link and a video each.
  const added = [217, 73, 242, 647, 36, 695, 286, 202, 66, 1863, 953, 997, 67, 622, 1325, 1405, 473, 2707, 918, 1871, 649, 895, 2709]
  assert.equal(new Set(added).size, 23)
  added.forEach(n => {
    const where = ev(`Object.entries(TOPIC_MODULES).filter(([t, m]) => m.questions['LC_${n}']).map(([t, m]) => m.patterns.filter(p => p.questionIds.includes('LC_${n}')).length)`)
    assert.deepEqual(where, [1], 'LC_' + n + ' is in one topic and one pattern')
    assert.ok(ev(`VIDEOS['${n}']`), 'LC_' + n + ' has a solution video')
    assert.ok(ev(`rungTag('LC_${n}')`), 'LC_' + n + ' is on a list')
  })
  // 286 Walls and Gates is LeetCode Premium, so it links the free NeetCode copy.
  assert.match(ev(`_questionForKey('LC_286').link`), /^https:\/\/neetcode\.io\/problems\/islands-and-treasure/)
  assert.match(ev(`_questionForKey('LC_286').title`), /\(NeetCode\)$/)
})

test('🏷️ list badge: the smallest list a question is on, shown on topic, practice and list rows', () => {
  const { ev } = app()
  assert.equal(ev(`rungTag('LC_1')`), '75', 'Blind 75 wins though 150 and 250 hold it too')
  assert.equal(ev(`rungTag('LC_36')`), '150')
  assert.equal(ev(`rungTag('LC_1929')`), '250')
  assert.equal(ev(`rungTag('LC_1456')`), '', 'on no list')
  assert.equal(ev(`listTagBadge('LC_1456')`), '')
  const n = t => ev(`[...rungKeys('nc250')].filter(k => rungTag(k) === '${t}').length`)
  assert.deepEqual([n('75'), n('150'), n('250')], [75, 75, 99])
  const q = ev(`JSON.stringify(_questionForKey('LC_73'))`)
  assert.match(ev(`buildQuestionAccordionItem('LC_73', ${q}, 'g', 0)`), /class="badge list-tag list-tag-75"[^>]*>75</)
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
  assert.doesNotMatch(html, /list problems aren't in the tracker yet/, 'every list problem is a tracker question')
  assert.doesNotMatch(html, /on LeetCode<\/span>/, 'so no rung counts links')
  ctx.ev(`_dashPracticeRung('b75')`)
  assert.equal(ctx.ev(`_qpRung`), 'b75')
  assert.ok(ctx.ev(`_qpResults.length`) > 0)
  const b75 = new Set(ctx.ev(`[...rungKeys('b75')]`))
  ctx.ev(`_qpResults.map(([k]) => k)`).forEach(k => assert.ok(b75.has(k)))
  ctx.ev(`_qpCount = 75; _qpGenerate()`)
  const rows = ctx.getElement('qp-results').innerHTML
  assert.ok(ctx.ev(`_qpResults.some(([k]) => k === 'LC_73')`), 'a full Blind 75 set holds Set Matrix Zeroes itself')
  assert.equal((rows.match(/class="badge list-tag list-tag-75[^"]*"/g) || []).length, ctx.ev(`_qpResults.length`), 'each row carries its 75 badge')
  ctx.ev(`_dashPracticeRung('all')`)
  assert.ok(ctx.ev(`_qpResults.length`) > 0, 'the last rung picks every topic, so it can generate')
})

test('every rung can be finished here: each list problem is a tracker question', () => {
  const { ev } = app()
  assert.equal(ev(`rungKeys('b75').size`), 75)
  assert.equal(ev(`rungKeys('nc150').size`), 150)
  assert.equal(ev(`rungKeys('nc250').size`), 249)
  assert.deepEqual(ev(`rungExtras('nc250')`), [])
  // The problems that had no close match are real questions now, each in one pattern of its topic.
  ;[54, 48, 271, 134, 7, 2013, 304, 1071].forEach(n => {
    const where = ev(`Object.entries(TOPIC_MODULES).filter(([t, m]) => m.questions['LC_${n}']).map(([t, m]) => m.patterns.filter(p => p.questionIds.includes('LC_${n}')).length)`)
    assert.deepEqual(where, [1], 'LC_' + n + ' is in one topic and one pattern')
  })
})

test('📋 the sidebar lists Blind 75, NeetCode 150, NeetCode 250 and Adi 350 with Solved counts', () => {
  const ctx = app({ 'dsa-progress-v1': JSON.stringify({ LC_1: { status: 'Solved' }, LC_73: { status: 'Solved' }, LC_1456: { status: 'Solved' } }) })
  ctx.ev(`_buildListNav()`)
  const html = ctx.getElement('nav-lists').innerHTML
  ;['b75', 'nc150', 'nc250', 'adi350'].forEach(k => assert.match(html, new RegExp('id="nav-list-' + k + '"')))
  assert.doesNotMatch(html, /nav-list-all/, 'the last rung is every question, which the topics already cover')
  assert.deepEqual(ctx.ev(`_listNavCounts('b75')`), { solved: 2, total: 75 }, 'LC_1456 is on no list, so it does not count')
  assert.match(html, /id="nav-badge-list-b75"[^>]*>2\/75</)
})

test('📋 a list page shows every problem grouped by topic, each with its list badge', () => {
  const ctx = app(revise({ LC_1: solid, LC_121: shaky }))
  ctx.ev(`loadList('b75')`)
  const html = ctx.getElement('view-list').innerHTML
  assert.equal((html.match(/class="ps-q-row recent-row"/g) || []).length, 75)
  assert.match(html, /75 problems · <span class="rg-solid">✓ 1<\/span> · 1 ~\/✗ to fix · 73 not graded yet/)
  assert.match(html, /Set Matrix Zeroes<\/span>/, 'Set Matrix Zeroes is there as itself')
  assert.doesNotMatch(html, /Find All Numbers Disappeared/, 'its old stand-in is not on the list')
  assert.equal((html.match(/class="badge list-tag list-tag-75[^"]*"/g) || []).length, 75)
  assert.match(html, /Spiral Matrix/, 'a problem added for the list is there as itself')
  assert.equal(ctx.ev(`localStorage.getItem(CURRENT_VIEW_KEY)`), 'list:b75')
  ctx.ev(`loadList('nc250')`)
  const all = ctx.getElement('view-list').innerHTML
  assert.equal((all.match(/list-tag-150/g) || []).length, 75)
  assert.equal((all.match(/list-tag-250/g) || []).length, 99)
  ctx.ev(`loadList('gone')`)
  assert.equal(ctx.ev(`localStorage.getItem(CURRENT_VIEW_KEY)`), 'dashboard', 'an unknown list falls back to the dashboard')
})

// 🎯 Adi 350 (v834): NeetCode 250 plus 49 problems it leaves out that people reported being asked in real
// 2025-26 interviews (Hello Interview, 3+ reports each). The proof per problem is in lists/adi-350.json.
const proof = require('../lists/adi-350.json')
const ADI_ADDED = proof.problems.filter(p => p.newInTracker).map(p => p.leetcode)

test('🎯 Adi 350: all of NeetCode 250 plus 49 distinct problems, and every one is a tracker question', () => {
  const { ev } = app()
  const adi = ev(`RUNG_ADI_350`)
  const nc250 = ev(`RUNG_NEETCODE_250`)
  assert.equal(ev(`ADI_350_EXTRA`).length, 49)
  assert.equal(adi.length, 298)
  assert.equal(new Set(adi).size, 298, 'no number twice')
  nc250.forEach(n => assert.ok(adi.includes(n), n + ' is on NeetCode 250 but not Adi 350'))
  assert.equal(ev(`ADI_350_EXTRA`).filter(n => nc250.includes(n)).length, 0, 'the 49 are all new to NeetCode 250')
  assert.equal(ev(`rungKeys('adi350').size`), 298, 'every problem is a tracker question')
  assert.deepEqual(ev(`rungExtras('adi350')`), [])
  assert.deepEqual(ev(`RUNGS.map(r => r.key)`), ['b75', 'nc150', 'nc250', 'adi350', 'all'])
})

test('🎯 Adi 350 matches its proof file, and each proof has 3+ real-interview reports from 2025-26', () => {
  const { ev } = app()
  assert.deepEqual([...proof.problems.map(p => p.leetcode)].sort((a, b) => a - b), [...ev(`ADI_350_EXTRA`)].sort((a, b) => a - b))
  assert.equal(proof.total, 249 + proof.problems.length)
  proof.problems.forEach(p => {
    const e = p.evidence
    assert.ok(e.reports >= 3, p.leetcode + ' has 3+ reports')
    assert.match(e.lastAsked, /\b(2025|2026)$/, p.leetcode + ' was last asked in 2025 or 2026')
    assert.match(e.url, /^https:\/\/www\.hellointerview\.com\/community\/questions\/[a-z0-9-]+\/[a-z0-9-]+$/)
    assert.match(p.link, /^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/)
    assert.ok(p.why, p.leetcode + ' says why it is on the list')
  })
  const extra = ev(`ADI_350_EXTRA`)
  proof.dropped.forEach(d => {
    assert.ok(d.reason, d.leetcode + ' says why it was dropped')
    assert.ok(!extra.includes(d.leetcode), d.leetcode + ' was dropped but is still on the list')
  })
})

test('🎯 the problems added for Adi 350: one topic and one pattern each, a 350 badge, premium ones link NeetCode', () => {
  const { ev } = app()
  assert.equal(ADI_ADDED.length, 20)
  ADI_ADDED.forEach(n => {
    const where = ev(`Object.entries(TOPIC_MODULES).filter(([t, m]) => m.questions['LC_${n}']).map(([t, m]) => m.patterns.filter(p => p.questionIds.includes('LC_${n}')).length)`)
    assert.deepEqual(where, [1], 'LC_' + n + ' is in one topic and one pattern')
    const q = ev(`_questionForKey('LC_${n}')`)
    ;['keyInsight', 'shrinkTrigger', 'timeComplexity', 'spaceComplexity', 'gotcha', 'faangNote'].forEach(f => assert.ok(q[f], 'LC_' + n + ' has ' + f))
    assert.deepEqual([...q.templateRefs], ev(`Object.values(TOPIC_MODULES).find(m => m.questions['LC_${n}']).patterns.filter(p => p.questionIds.includes('LC_${n}')).map(p => p.id)`))
  })
  proof.problems.forEach(p => {
    assert.equal(ev(`rungTag('LC_${p.leetcode}')`), '350')
    if (!p.premium) return
    assert.match(ev(`_questionForKey('LC_${p.leetcode}').link`), /^https:\/\/neetcode\.io\/problems\/[a-z0-9-]+\/question$/, p.leetcode + ' is LeetCode Premium, so it links the free NeetCode copy')
    assert.match(ev(`_questionForKey('LC_${p.leetcode}').title`), /\(NeetCode\)$/)
  })
  // NeetCode 250 questions keep their smaller badge; a dropped round-1 pick has none.
  assert.equal(ev(`rungTag('LC_1929')`), '250')
  assert.equal(ev(`rungTag('LC_448')`), '')
  const q = ev(`JSON.stringify(_questionForKey('LC_1249'))`)
  assert.match(ev(`buildQuestionAccordionItem('LC_1249', ${q}, 'g', 0)`), /class="badge list-tag list-tag-350"[^>]*>350</)
})

test('🎯 the Adi 350 list page holds 298 rows, 49 of them badged 350', () => {
  const ctx = app()
  ctx.ev(`loadList('adi350')`)
  const html = ctx.getElement('view-list').innerHTML
  assert.equal((html.match(/class="ps-q-row recent-row"/g) || []).length, 298)
  assert.equal((html.match(/list-tag-350/g) || []).length, 49)
})
