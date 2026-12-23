'use strict'
// 🚀 Adi, 2026-12-23: "add Y Combinator careers page ... till last 2 months". YC's public job pages carry
// their jobs as JSON in a data-page attribute; the fixtures follow the shape read live that day.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { normalize, keep, build, fetchBoard, ycPostings, ycPosted, ycLocation, STARTUP_BOARDS } = require('../scripts/fetch-jobs')

const NOW = '2026-12-23T04:00:00.000Z'
const post = (o) => Object.assign({
  id: 1, title: 'Senior Backend Engineer', url: '/companies/acme/jobs/abc-senior-backend-engineer', location: 'Bengaluru, KA, IN',
  type: 'Full-time', role: 'eng', companyUrl: '/companies/acme', companyName: 'Acme', companyBatchName: 'W24', createdAt: '7 days'
}, o)
const page = postings => {
  const json = JSON.stringify({ component: 'WaasJobListingsPage', props: { jobPostings: postings } })
  return '<div data-page="' + json.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"></div>'
}

test('the data-page JSON on a YC page is read back into its job postings', () => {
  const html = page([post({ title: 'Backend & Infra Engineer' })]) + '<div data-page="not json"></div>'
  const [p] = ycPostings(html)
  assert.equal(p.title, 'Backend & Infra Engineer')
  assert.deepEqual(ycPostings('<html></html>'), [])
})

test('YC\'s "7 days" style ages become a day-rounded posted date', () => {
  assert.equal(ycPosted('7 days', NOW), '2026-12-16T00:00:00.000Z')
  assert.equal(ycPosted('about 2 months', NOW), '2026-10-24T00:00:00.000Z')
  assert.equal(ycPosted('about 1 hour', NOW), '2026-12-23T00:00:00.000Z')
  assert.equal(ycPosted('less than a minute', NOW), '2026-12-23T00:00:00.000Z')
  assert.equal(ycPosted(null, NOW), '')
})

test('YC locations: IN reads as India, and a Remote (other country) seat drops once India is named', () => {
  assert.equal(ycLocation('Bengaluru, KA, IN'), 'Bengaluru, KA, India')
  assert.equal(ycLocation('IN / Remote (IN)'), 'India · Remote India')
  assert.equal(ycLocation('India / Remote (US)'), 'India')
  assert.equal(ycLocation('Remote (US)'), 'Remote (US)')
})

test('normalize keeps the last 2 months of YC roles, each with its own company and a public link', () => {
  const jobs = normalize('yc', { jobPostings: [
    post({}),
    post({ url: '/companies/acme/jobs/old', createdAt: '4 months' }),
    post({ url: '/companies/acme/jobs/edge', createdAt: 'about 2 months' }),
    post({}) // the same job seen on a list page and on its company page
  ] }, NOW)
  assert.deepEqual(jobs.map(j => j.url), [
    'https://www.ycombinator.com/companies/acme/jobs/abc-senior-backend-engineer',
    'https://www.ycombinator.com/companies/acme/jobs/edge'
  ])
  assert.equal(jobs[0].company, 'Acme (YC W24)')
  assert.equal(jobs[0].via, 'Y Combinator')
  assert.equal(jobs[0].posted, '2026-12-16T00:00:00.000Z')
})

test('the usual filters apply: India roles stay, US-only and non-engineering roles go', () => {
  const kept = normalize('yc', { jobPostings: [
    post({}),
    post({ url: '/companies/acme/jobs/b', title: 'Software Engineer', location: 'India / Remote (US)' }),
    post({ url: '/companies/acme/jobs/c', title: 'Software Engineer', location: 'IN / Remote (IN)' }),
    post({ url: '/companies/acme/jobs/d', title: 'Senior Backend Engineer', location: 'Remote (US)' }),
    post({ url: '/companies/acme/jobs/e', title: 'Content Marketer', location: 'India' }),
    post({ url: '/companies/acme/jobs/f', title: 'Staff Backend Engineer', location: 'India' })
  ] }, NOW).map(keep).filter(Boolean)
  assert.deepEqual(kept.map(j => [j.url.split('/').pop(), j.where]), [['abc-senior-backend-engineer', 'on'], ['b', 'on'], ['c', 'in']])
})

test('fetchBoard reads the YC lists, then each company page on them, one at a time', async () => {
  const asked = []
  const fake = async url => {
    asked.push(url.replace('https://www.ycombinator.com', ''))
    const company = /\/companies\/(\w+)\/jobs$/.exec(url)
    const html = company
      ? page([post({ url: '/companies/' + company[1] + '/jobs/x2', companyUrl: '/companies/' + company[1], title: 'Platform Engineer' })])
      : page([post({ url: '/companies/acme/jobs/x1' }), post({ url: '/companies/zeta/jobs/x3', companyUrl: '/companies/zeta' })])
    return { ok: true, status: 200, text: async () => html }
  }
  const { data } = await fetchBoard(fake, 'yc', 'jobs', {})
  assert.deepEqual(asked.slice(0, 3), ['/jobs/location/india', '/jobs/role/software-engineer/india', '/jobs/role/software-engineer/remote'])
  assert.deepEqual(asked.slice(3), ['/companies/acme/jobs', '/companies/zeta/jobs'])
  assert.equal(normalize('yc', data, NOW).length, 4, 'x1, x3 and each company\'s x2, once each')
})

test('a YC page that fails is reported as an error for that source', async () => {
  const { error } = await fetchBoard(async () => ({ ok: false, status: 503 }), 'yc', 'jobs', {})
  assert.equal(error, 'HTTP 503')
  const empty = await fetchBoard(async () => ({ ok: true, status: 200, text: async () => '<html></html>' }), 'yc', 'jobs', {})
  assert.equal(empty.error, 'no jobs on page')
})

test('YC runs next to the watchlist, and a short outage keeps its last-known roles for one run', () => {
  const yc = STARTUP_BOARDS.find(b => b.ats === 'yc')
  const first = build([yc], [{ data: { jobPostings: [post({})] } }], null, NOW)
  assert.equal(first.jobs[0].company, 'Acme (YC W24)')
  assert.deepEqual(first.sources[0], { company: 'Y Combinator', ok: true, total: 1, kept: 1, notIndia: 0, notTarget: 0, notLevel: 0, worldwide: 0 })
  const second = build([yc], [{ error: 'HTTP 503' }], first, NOW)
  assert.equal(second.jobs.length, 1)
  assert.equal(second.jobs[0].sourceStale, true)
})
