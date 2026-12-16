#!/usr/bin/env node
// 🧩 LeetCode problem of the day: ask LeetCode's public GraphQL endpoint for today's problem
// and write potd/today.json, which the dashboard reads. Run daily by .github/workflows/leetcode-potd.yml.
//   node scripts/fetch-potd.js          fetch and write potd/today.json
//   node scripts/fetch-potd.js --dry    fetch and print only (the PR check uses this)
const fs = require('fs')
const path = require('path')

const OUT = path.join(__dirname, '..', 'potd', 'today.json')
const QUERY = 'query { activeDailyCodingChallengeQuestion { date link question { questionFrontendId title titleSlug difficulty topicTags { name } } } }'

// Keep only the fields the page shows, and only a link to a LeetCode problem page,
// so nothing LeetCode returns can point the dashboard somewhere else.
function toPotd(body) {
  const d = body && body.data && body.data.activeDailyCodingChallengeQuestion
  if (!d || !d.question) throw new Error('LeetCode sent no daily problem')
  const q = d.question
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) throw new Error('Unexpected date: ' + d.date)
  if (!/^[a-z0-9-]+$/.test(q.titleSlug || '')) throw new Error('Unexpected slug: ' + q.titleSlug)
  if (!['Easy', 'Medium', 'Hard'].includes(q.difficulty)) throw new Error('Unexpected difficulty: ' + q.difficulty)
  return {
    date: d.date,
    id: Number(q.questionFrontendId),
    title: String(q.title),
    difficulty: q.difficulty,
    tags: (q.topicTags || []).map(t => String(t.name)),
    link: 'https://leetcode.com/problems/' + q.titleSlug + '/',
  }
}

async function main() {
  const res = await fetch('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', referer: 'https://leetcode.com/problemset/' },
    body: JSON.stringify({ query: QUERY }),
  })
  if (!res.ok) throw new Error('LeetCode answered HTTP ' + res.status)
  const potd = toPotd(await res.json())
  const json = JSON.stringify(potd, null, 2) + '\n'
  if (process.argv.includes('--dry')) { process.stdout.write(json); return }
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, json)
  console.log('🧩 ' + potd.date + ': ' + potd.id + '. ' + potd.title + ' (' + potd.difficulty + ')')
}

if (require.main === module) main().catch(e => { console.error('❌ ' + e.message); process.exit(1) })
module.exports = { toPotd }
