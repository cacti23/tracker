'use strict'

const fs = require('node:fs')
const path = require('node:path')

const MAX_AGE_MINUTES = 150

function shouldRefresh(feed, now = Date.now(), maxAgeMinutes = MAX_AGE_MINUTES) {
  const updated = Date.parse(feed && feed.updated || '')
  if (!Number.isFinite(updated)) return true
  return now - updated >= maxAgeMinutes * 60 * 1000
}

if (require.main === module) {
  const feedPath = path.join(__dirname, '..', 'jobs', 'feed.json')
  const feed = JSON.parse(fs.readFileSync(feedPath, 'utf8'))
  process.stdout.write(shouldRefresh(feed) ? 'refresh\n' : 'skip\n')
}

module.exports = { MAX_AGE_MINUTES, shouldRefresh }
