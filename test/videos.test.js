'use strict'
// ▶ YouTube solution video per question (js/videos.js + the ▶ button and Video solution card).
// Run with: node --test test/videos.test.js
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { loadApp, evalIn } = require('./load-app')

let ctx
beforeEach(() => { ctx = loadApp() })
const ev = code => evalIn(ctx.sandbox, code)

test('every video entry has a real YouTube id and a known channel', () => {
  const bad = ev(`Object.entries(VIDEOS).filter(([k, v]) => !/^[A-Za-z0-9_-]{11}$/.test(v.id) || !VIDEO_CHANNELS[v.ch]).map(e => e[0])`)
  assert.deepEqual([...bad], [])
})

test('every video key matches a question in the tracker', () => {
  const orphans = ev(`(() => {
    const keys = new Set()
    Object.values(TOPIC_MODULES).forEach(m => Object.values(m.questions || {}).forEach(q => {
      if (q.leetcode) keys.add(String(q.leetcode)); if (q.link) keys.add(q.link)
    }))
    return Object.keys(VIDEOS).filter(k => !keys.has(k))
  })()`)
  assert.deepEqual([...orphans], [])
})

test('a question with a video gets the ▶ button and a Video solution card; one without gets neither', () => {
  ev(`VIDEOS['99999'] = { id: 'abcDEF_12-x', ch: 'striver' }`)
  const q = `{ leetcode: 99999, title: 'Test', difficulty: 'Easy', link: 'https://leetcode.com/problems/test/' }`
  const html = ev(`buildQuestionAccordionItem('LC_99999', ${q}, 'g', 0)`)
  assert.match(html, /yt-btn/)
  assert.match(html, /https:\/\/www\.youtube\.com\/watch\?v=abcDEF_12-x/)
  assert.match(html, /📺 Video solution/)
  assert.match(html, /take U forward \(Striver\)/)
  assert.match(html, /codestorywithMIK has no video/, 'a fallback channel says why it was used')
  assert.ok(html.indexOf('yt-btn') > html.indexOf('↗'), '▶ sits after ↗')

  ev(`delete VIDEOS['99999']`)
  const none = ev(`buildQuestionAccordionItem('LC_99999', ${q}, 'g', 0)`)
  assert.doesNotMatch(none, /yt-btn|Video solution/)
})

test('a codestorywithMIK video shows no fallback note, and a bad id never becomes a link', () => {
  ev(`VIDEOS['99998'] = { id: 'abcDEF_12-y', ch: 'mik' }`)
  const html = ev(`_videoRowHtml({ leetcode: 99998 })`)
  assert.match(html, /codestorywithMIK/)
  assert.doesNotMatch(html, /has no video/)
  ev(`VIDEOS['99997'] = { id: '"><script>', ch: 'mik' }`)
  assert.equal(ev(`_videoRowHtml({ leetcode: 99997 })`), '')
  assert.equal(ev(`_videoBtnHtml({ leetcode: 99997 })`), '')
})

test('a question with no LeetCode number is found by its link', () => {
  ev(`VIDEOS['https://www.lintcode.com/problem/920/'] = { id: 'abcDEF_12-z', ch: 'neet' }`)
  assert.match(ev(`_videoBtnHtml({ link: 'https://www.lintcode.com/problem/920/' })`), /abcDEF_12-z/)
})
