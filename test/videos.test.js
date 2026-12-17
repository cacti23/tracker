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

test('a question with a video gets the ▶ button and a Video solution card; one without gets an add button', () => {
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
  assert.doesNotMatch(none, /youtube\.com\/watch/)
  assert.match(none, /yt-btn qa-ghost/, 'a dim ▶ lets you add one')
  assert.match(none, /\+ Add video link/)
})

test('a codestorywithMIK video shows no fallback note, and a bad id never becomes a link', () => {
  ev(`VIDEOS['99998'] = { id: 'abcDEF_12-y', ch: 'mik' }`)
  const html = ev(`_videoRowHtml({ leetcode: 99998 })`)
  assert.match(html, /codestorywithMIK/)
  assert.doesNotMatch(html, /has no video/)
  ev(`VIDEOS['99997'] = { id: '"><script>', ch: 'mik' }`)
  assert.doesNotMatch(ev(`_videoRowHtml({ leetcode: 99997 }, 'LC_99997')`), /youtube\.com|<script>/)
  assert.doesNotMatch(ev(`_videoBtnHtml({ leetcode: 99997 }, 'LC_99997')`), /youtube\.com|<script>/)
})

test('a question with no LeetCode number is found by its link', () => {
  ev(`VIDEOS['https://www.lintcode.com/problem/920/'] = { id: 'abcDEF_12-z', ch: 'neet' }`)
  assert.match(ev(`_videoBtnHtml({ link: 'https://www.lintcode.com/problem/920/' })`), /abcDEF_12-z/)
})

test('YouTube links of every usual shape give the video id, and anything else is refused', () => {
  const ok = {
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ': 'dQw4w9WgXcQ',
    'https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL1': 'dQw4w9WgXcQ',
    'https://m.youtube.com/watch?v=dQw4w9WgXcQ': 'dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?si=abc': 'dQw4w9WgXcQ',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ': 'dQw4w9WgXcQ',
    'https://www.youtube.com/live/dQw4w9WgXcQ': 'dQw4w9WgXcQ',
    ' https://www.youtube.com/embed/dQw4w9WgXcQ ': 'dQw4w9WgXcQ',
  }
  for (const [u, id] of Object.entries(ok)) assert.equal(ev(`_youtubeIdFromUrl(${JSON.stringify(u)})`), id, u)
  const bad = ['https://evil.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)',
    'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/@codestorywithMIK', 'not a url', '']
  for (const u of bad) assert.equal(ev(`_youtubeIdFromUrl(${JSON.stringify(u)})`), null, u)
})

test('your own link wins over the picked video, and removing it brings the pick back', () => {
  ev(`VIDEOS['99996'] = { id: 'pickedVid01', ch: 'neet' }`)
  const q = `{ leetcode: 99996, link: 'https://leetcode.com/problems/x/' }`
  assert.equal(ev(`getQuestionVideo(${q}, 'LC_99996').id`), 'pickedVid01')
  ev(`setMyVideo('LC_99996', 'myOwnVid_01')`)
  const v = ev(`getQuestionVideo(${q}, 'LC_99996')`)
  assert.equal(v.id, 'myOwnVid_01'); assert.equal(v.ch, 'mine')
  const row = ev(`_videoRowHtml(${q}, 'LC_99996')`)
  assert.match(row, /Your link/); assert.match(row, /Remove my link/); assert.doesNotMatch(row, /has no video/)
  ev(`removeMyVideoAt('LC_99996')`)
  assert.equal(ev(`getQuestionVideo(${q}, 'LC_99996').id`), 'pickedVid01')
})

test('a tampered stored link never becomes a YouTube href', () => {
  ev(`setMyVideo('LC_99995', '"><img src=x>')`)
  assert.equal(ev(`getQuestionVideo({ leetcode: 99995 }, 'LC_99995')`), null)
})

test('your video links are backed up and synced with the rest', () => {
  assert.ok(ev(`BACKUP_KEYS.includes('dsa-my-videos-v1')`))
})

test('the add, save and remove actions are registered so their buttons work', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js/notebook/main.js'), 'utf8')
  for (const name of ['onAddVideoClick', 'saveMyVideoFromMenu', 'removeMyVideo']) assert.match(src, new RegExp('\\b' + name + '\\b'), name)
})
