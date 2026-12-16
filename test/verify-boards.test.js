'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { verifyCandidates, additionsFrom, markdown } = require('../scripts/verify-boards')

const candidates = [
  { name: 'Example', token: 'example' },
  { name: 'Missing', token: 'missing' },
  { name: 'Slow', token: 'slow' },
  { name: 'Example duplicate', token: 'EXAMPLE' }
]

function response(status, data) {
  return { ok: status === 200, status, json: async () => data }
}

test('verifies supported ATS endpoints, counts India target roles and handles failures and duplicate tokens', async () => {
  const calls = []
  const fetchImpl = async url => {
    calls.push(url)
    if (url.includes('/example/')) return response(200, { jobs: [
      { title: 'Senior Software Engineer', location: { name: 'Bengaluru, India' }, absolute_url: 'https://jobs.example.com/in' },
      { title: 'Backend Engineer', location: { name: 'Hyderabad, India' }, absolute_url: 'https://jobs.example.com/hyd' },
      { title: 'Backend Engineer', location: { name: 'New York, USA' }, absolute_url: 'https://jobs.example.com/us' }
    ] })
    if (url.includes('/postings/example?')) return response(200, [
      { text: 'Software Engineer', categories: { location: 'Hyderabad, India' }, hostedUrl: 'https://jobs.example.com/hyd' },
      { text: 'Sales Engineer', categories: { location: 'Pune, India' }, hostedUrl: 'https://jobs.example.com/sales' }
    ])
    if (url.includes('/job-board/example')) return response(200, { jobs: [] })
    if (url.includes('/companies/example/')) return response(200, { content: [], totalFound: 0 })
    if (url.includes('/companies/missing/')) return response(404, {})
    if (url.includes('/companies/slow/')) return response(404, {})
    if (url.includes('/missing/')) return response(404, {})
    if (url.includes('/postings/missing?')) return response(404, {})
    if (url.includes('/job-board/missing')) return response(404, {})
    if (url.includes('/slow/')) { const error = new Error('timed out'); error.name = 'TimeoutError'; throw error }
    if (url.includes('/postings/slow?')) return response(404, {})
    if (url.includes('/job-board/slow')) return response(404, {})
    throw new Error('Unexpected URL ' + url)
  }

  const rows = await verifyCandidates({ candidates, fetchImpl, concurrency: 5 })
  const example = rows.filter(row => row.token.toLowerCase() === 'example' && row.name === 'Example')
  assert.equal(example.length, 4)
  assert.equal(example.find(row => row.ats === 'greenhouse').status, '200')
  assert.equal(example.find(row => row.ats === 'greenhouse').total, 3)
  assert.equal(example.find(row => row.ats === 'greenhouse').india, 2)
  assert.equal(example.find(row => row.ats === 'lever').india, 1)
  assert.equal(rows.filter(row => row.token === 'missing').every(row => row.status === '404'), true)
  assert.equal(rows.find(row => row.token === 'slow' && row.ats === 'greenhouse').status, 'timeout')
  assert.equal(rows.filter(row => row.name === 'Example duplicate').every(row => row.status === 'SKIPPED duplicate token'), true)
  assert.equal(calls.length, 12)
})

test('skips tokens already in the watchlist', async () => {
  const rows = await verifyCandidates({
    candidates: [{ name: 'Already watched', token: 'watched' }],
    watchlist: [{ name: 'Watched', ats: 'ashby', token: 'WATCHED' }],
    fetchImpl: async () => { throw new Error('must not call fetch') }
  })
  assert.equal(rows.length, 4)
  assert.ok(rows.every(row => row.status === 'SKIPPED already watched'))
})

test('adds only HTTP 200 boards with India target jobs and never duplicates an ATS token', () => {
  const rows = [
    { name: 'A', ats: 'greenhouse', token: 'a', status: '200', india: 2 },
    { name: 'A', ats: 'lever', token: 'a', status: '404', india: '' },
    { name: 'B', ats: 'ashby', token: 'b', status: '200', india: 0 },
    { name: 'C', ats: 'ashby', token: 'c', status: '200', india: 1 },
    { name: 'C duplicate', ats: 'ashby', token: 'C', status: '200', india: 1 }
  ]
  const existing = [{ name: 'A', ats: 'greenhouse', token: 'a' }]
  const added = additionsFrom(rows, existing, '2026-12-02')
  assert.deepEqual(added, [{ name: 'C', ats: 'ashby', token: 'c', verifiedOn: '2026-12-02' }])
})

test('verification report records when it ran and how many companies and ATS boards it checked', () => {
  const report = markdown([
    { name: 'Acme', ats: 'greenhouse', token: 'acme', status: '200', total: 3, india: 2 },
    { name: 'Acme', ats: 'lever', token: 'acme', status: '404' },
    { name: 'Beta', ats: 'ashby', token: 'beta', status: '200', total: 1, india: 1 }
  ], '2026-12-04T10:00:00.000Z')
  assert.match(report, /Generated:\*\* 2026-12-04T10:00:00\.000Z/)
  assert.match(report, /Candidate companies:\*\* 2/)
  assert.match(report, /ATS checks:\*\* 3/)
})
