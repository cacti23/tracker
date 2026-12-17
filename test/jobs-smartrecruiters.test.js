'use strict'
// Adi, 2026-12-16: "add new recruiter board". Freshworks and Swiggy post their jobs on SmartRecruiters,
// which pages its postings 100 at a time, so the fetcher has to walk the pages.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { normalize, keep, fetchBoard } = require('../scripts/fetch-jobs')
const watchlist = require('../jobs/watchlist.json')

const JOB = {
  id: '744000012345678', name: 'Senior Backend Engineer', releasedDate: '2026-12-10T08:00:00.000Z',
  company: { identifier: 'Freshworks' },
  location: { city: 'Bengaluru', region: 'Karnataka', country: 'in', remote: false }
}

test('normalize turns a SmartRecruiters posting into title, location, url and date', () => {
  const [j] = normalize('smartrecruiters', { content: [JOB] })
  assert.equal(j.title, 'Senior Backend Engineer')
  assert.match(j.location, /Bengaluru/)
  assert.match(j.location, /India/)
  assert.equal(j.url, 'https://jobs.smartrecruiters.com/Freshworks/744000012345678')
  assert.equal(j.posted, '2026-12-10T08:00:00.000Z')
})

test('a posting with no company or id gets no link', () => {
  const [j] = normalize('smartrecruiters', { content: [{ ...JOB, company: {} }] })
  assert.equal(j.url, '')
})

test('keep picks a Bengaluru engineering role and drops a sales role', () => {
  const jobs = normalize('smartrecruiters', { content: [JOB, { ...JOB, id: '2', name: 'Account Executive' }] })
  const kept = jobs.filter(j => keep(j))
  assert.deepEqual(kept.map(j => j.title), ['Senior Backend Engineer'])
})

test('fetchBoard walks SmartRecruiters pages until the last one', async () => {
  const urls = []
  const page = n => Array.from({ length: n }, (_, i) => ({ ...JOB, id: String(urls.length * 1000 + i) }))
  const fake = async url => {
    urls.push(url)
    const content = urls.length < 3 ? page(100) : page(7)
    return { ok: true, json: async () => ({ content, totalFound: 207 }) }
  }
  const { data } = await fetchBoard(fake, 'smartrecruiters', 'freshworks')
  assert.equal(data.content.length, 207)
  assert.deepEqual(urls.map(u => /offset=(\d+)/.exec(u)[1]), ['0', '100', '200'])
})

test('fetchBoard reports a failed SmartRecruiters page as an error', async () => {
  const { error } = await fetchBoard(async () => ({ ok: false, status: 503 }), 'smartrecruiters', 'freshworks')
  assert.equal(error, 'HTTP 503')
})

test('the watchlist has the SmartRecruiters boards that showed India roles', () => {
  const sr = watchlist.filter(b => b.ats === 'smartrecruiters').map(b => b.token).sort()
  assert.deepEqual(sr, ['boschgroup', 'freshworks', 'gainsight', 'grab', 'instahyre', 'ixigo', 'lendingkart', 'nielseniq', 'swiggy', 'unacademy'])
  // Big global boards read India only, so their India roles never fall past the page limit.
  for (const t of ['boschgroup', 'grab', 'nielseniq']) assert.equal(watchlist.find(b => b.token === t).country, 'in', t)
})

test('fetchBoard asks SmartRecruiters for one country when the watchlist names it', async () => {
  const urls = []
  const fake = async url => { urls.push(url); return { ok: true, json: async () => ({ content: [], totalFound: 0 }) } }
  await fetchBoard(fake, 'smartrecruiters', 'boschgroup', {}, 'in')
  await fetchBoard(fake, 'smartrecruiters', 'swiggy', {})
  assert.match(urls[0], /\/companies\/boschgroup\/postings\?limit=100&country=in&offset=0$/)
  assert.doesNotMatch(urls[1], /country=/)
})
