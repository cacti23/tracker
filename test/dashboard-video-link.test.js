'use strict'
// Dashboard practice rows (plain and Graded) link the question's YouTube walkthrough, your own pasted link first.
process.env.TZ = 'Asia/Kolkata'

const test = require('node:test')
const assert = require('node:assert')
const { loadAppWithDom, evalIn } = require('./load-app')

function app() {
  const ctx = loadAppWithDom()
  ctx.ev = code => evalIn(ctx.sandbox, code)
  return ctx
}
// A question that has a video in js/videos.js, and one that has none.
const pick = ev => ev(`(() => {
  let withV = null, without = null
  for (const t of TOPICS) { const m = TOPIC_MODULES[t.key]; if (!m) continue
    for (const [k, q] of Object.entries(m.questions)) {
      if (!withV && getQuestionVideo(q, k)) withV = k
      if (!without && !getQuestionVideo(q, k)) without = k
    } }
  return [withV, without]
})()`)

test('plain and Graded dashboard rows show ▶ with the video link', () => {
  const { ev } = app()
  const [k] = pick(ev)
  assert.ok(k, 'some question has a video')
  const url = ev(`_videoUrl(getQuestionVideo(_questionForKey(${JSON.stringify(k)}), ${JSON.stringify(k)}))`)
  const plain = ev(`_buildPracticeItem([${JSON.stringify(k)}, _questionForKey(${JSON.stringify(k)})], 0, true)`)
  const graded = ev(`_buildReviseItem([${JSON.stringify(k)}, _questionForKey(${JSON.stringify(k)})], 0, 'qp')`)
  for (const html of [plain, graded]) {
    assert.ok(html.includes('href="' + url + '"'), 'links the walkthrough')
    assert.match(html, /ps-yt-link/)
    assert.match(html, /target="_blank" rel="noopener noreferrer"/)
  }
})

test('your own pasted link wins on the row', () => {
  const { ev } = app()
  const [k] = pick(ev)
  ev(`setMyVideo(${JSON.stringify(k)}, 'abcdefghijk')`)
  const html = ev(`_buildPracticeItem([${JSON.stringify(k)}, _questionForKey(${JSON.stringify(k)})], 0, true)`)
  assert.ok(html.includes('https://www.youtube.com/watch?v=abcdefghijk'))
  assert.match(html, /Watch the solution: Your link/)
})

test('no video: no ▶ on the row', () => {
  const { ev } = app()
  const [, k] = pick(ev)
  if (!k) return
  const html = ev(`_buildPracticeItem([${JSON.stringify(k)}, _questionForKey(${JSON.stringify(k)})], 0, true)`)
  assert.doesNotMatch(html, /ps-yt-link/)
})
