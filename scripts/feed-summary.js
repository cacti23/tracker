#!/usr/bin/env node
// 🩺 Prints a short Markdown health report of jobs/feed.json for the jobs-feed Action's run page
// (GITHUB_STEP_SUMMARY), so a dead board or a shrinking feed is visible without opening the JSON.
'use strict'
const fs = require('node:fs')
const path = require('node:path')

function summary(feed) {
  const jobs = feed.jobs || []
  const sources = feed.sources || []
  const count = where => jobs.filter(j => j.where === where).length
  const failing = sources.filter(s => !s.ok)
  const empty = sources.filter(s => s.ok && s.kept === 0)
  const lines = [
    '## 📡 Jobs feed',
    '',
    '- **Updated:** ' + feed.updated,
    '- **Roles:** ' + jobs.length + ' (🇮🇳 remote India ' + count('in') + ', 🏢 India office ' + count('on') + ', 🌍 worldwide ' + count('ww') + ')',
    '- **Boards:** ' + (sources.length - failing.length) + ' of ' + sources.length + ' answered',
    '- **Boards with no target role right now:** ' + empty.length
  ]
  if (failing.length) {
    lines.push('', '### ⚠ Boards that failed', '')
    for (const s of failing) lines.push('- ' + s.company + ': ' + s.error + (s.staleJobs ? ' (kept ' + s.staleJobs + ' last-known roles)' : ''))
  }
  return lines.join('\n') + '\n'
}

if (require.main === module) {
  const feed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'jobs', 'feed.json'), 'utf8'))
  process.stdout.write(summary(feed))
}

module.exports = { summary }
