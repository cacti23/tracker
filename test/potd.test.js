'use strict'
// 🧩 LeetCode problem of the day: a daily Action writes potd/today.json and the dashboard
// shows it as one line under Today, with a link to LeetCode (and to the notebook when the
// problem is already in it).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { loadApp } = require('./load-app')
const { toPotd } = require('../scripts/fetch-potd.js')

const read = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8')
const answer = (over = {}) => ({ data: { activeDailyCodingChallengeQuestion: {
  date: '2026-12-16', link: '/problems/two-sum/',
  question: { questionFrontendId: '1', title: 'Two Sum', titleSlug: 'two-sum', difficulty: 'Easy', topicTags: [{ name: 'Array' }], ...over },
} } })

test('the fetcher keeps only what the page shows and builds the LeetCode link itself', () => {
  assert.deepEqual(toPotd(answer()), {
    date: '2026-12-16', id: 1, title: 'Two Sum', difficulty: 'Easy', tags: ['Array'],
    link: 'https://leetcode.com/problems/two-sum/',
  })
  assert.throws(() => toPotd(answer({ titleSlug: 'x"><script>' })), /slug/)
  assert.throws(() => toPotd(answer({ difficulty: 'Insane' })), /difficulty/)
  assert.throws(() => toPotd({ data: {} }), /no daily problem/)
})

test('the dashboard line shows today\'s problem, labels yesterday\'s, and hides anything older', () => {
  const { sandbox } = loadApp()
  const potd = { date: '2026-12-16', id: 1, title: 'Two Sum', difficulty: 'Easy', link: 'https://leetcode.com/problems/two-sum/' }
  const today = sandbox.renderPotdCard(potd, '2026-12-16')
  assert.match(today, /href="https:\/\/leetcode\.com\/problems\/two-sum\/"/)
  assert.match(today, /1\. Two Sum/)
  assert.doesNotMatch(today, /yesterday/)
  assert.match(sandbox.renderPotdCard(potd, '2026-12-17'), /\(yesterday\)/)
  assert.equal(sandbox.renderPotdCard(potd, '2026-12-19'), '')
  assert.equal(sandbox.renderPotdCard({ ...potd, link: 'https://evil.example/' }, '2026-12-16'), '')
  assert.equal(sandbox.renderPotdCard(null, '2026-12-16'), '')
  assert.doesNotMatch(sandbox.renderPotdCard({ ...potd, title: '<img src=x>' }, '2026-12-16'), /<img/)
})

test('a problem that is already in the notebook gets an Open in notebook button', () => {
  const { sandbox } = loadApp()
  const html = sandbox.renderPotdCard({ date: '2026-12-16', id: 786, title: 'K-th Smallest Prime Fraction', difficulty: 'Medium',
    link: 'https://leetcode.com/problems/k-th-smallest-prime-fraction/' }, '2026-12-16')
  assert.match(html, /data-click="goToQuestion"/)
  assert.match(html, /LC_786/)
})

test('the dashboard has the line, the service worker never caches it, and the Action runs daily', () => {
  assert.match(read('js/notebook/views.js'), /id="potd-panel"/)
  assert.match(read('js/notebook/views.js'), /loadPotd\(\)/)
  assert.match(read('sw.js'), /pathname\.startsWith\('\/potd\/'\)\) return/)
  const wf = read('.github/workflows/leetcode-potd.yml')
  assert.match(wf, /cron: '7 0 \* \* \*'/)
  assert.match(wf, /node scripts\/fetch-potd\.js --dry/)
  assert.ok(wf.indexOf('git add potd/today.json') < wf.indexOf('git diff --cached --quiet'), 'add before diff, so the first file counts')
  assert.match(wf, /git pull --rebase origin main/)
})
