'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { MAX_AGE_MINUTES, shouldRefresh } = require('../scripts/should-refresh-jobs-feed')

const NOW = Date.parse('2026-12-04T12:00:00.000Z')

test('fallback schedule skips when the feed was refreshed recently', () => {
  const feed = { updated: new Date(NOW - 60 * 60 * 1000).toISOString() }
  assert.equal(shouldRefresh(feed, NOW), false)
})

test('fallback schedule refreshes when the feed is older than the freshness window', () => {
  const feed = { updated: new Date(NOW - (MAX_AGE_MINUTES + 1) * 60 * 1000).toISOString() }
  assert.equal(shouldRefresh(feed, NOW), true)
})

test('fallback schedule refreshes if the feed timestamp is missing or invalid', () => {
  assert.equal(shouldRefresh({}, NOW), true)
  assert.equal(shouldRefresh({ updated: 'not-a-date' }, NOW), true)
})
