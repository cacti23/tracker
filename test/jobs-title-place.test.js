'use strict'
// 🎯 Feed quality audit (2026-12-16): the place in a job's title, and roles that are not engineering.
// Speechify posts one "Software Engineer, AI Data - <City>, <Country>" per city with location "Remote",
// which filled 83 of the 100 worldwide slots and hid its Bangalore and Hyderabad roles from Today.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { roleFit, keep, build } = require('../scripts/fetch-jobs')

const job = (title, location) => ({ title, location, url: 'https://jobs.example.com/' + encodeURIComponent(title), posted: '' })

test('a city named at the end of the title is read as the job\'s place', () => {
  const blr = keep(job('Software Engineer, AI Data - Bangalore, India', 'Remote'))
  assert.equal(blr.where, 'in', 'Remote plus a city in India in the title is remote India')
  assert.match(blr.location, /Bangalore, India/, 'the place from the title is shown with the job')
  assert.equal(keep(job('Software Engineer, AI Data - Berlin, Germany', 'Remote')), null, 'tied to Germany: not a worldwide lead')
  assert.equal(keep(job('Software Engineer, AI Data - Austin, TX', 'Remote')), null, 'a named city is not "worldwide"')
})

test('a title suffix that is not a place leaves the job alone', () => {
  assert.equal(keep(job('Software Engineer - Pipelines', 'Remote, Global')).where, 'ww')
  assert.equal(keep(job('Senior Backend Engineer - Payments', 'Bengaluru, India')).where, 'on')
  assert.equal(keep(job('Backend Engineer', 'Remote')).where, 'ww')
})

test('cloned city postings no longer fill the worldwide slots', () => {
  const cities = ['Berlin, Germany', 'Austin, TX', 'Paris, France', 'Lagos, Nigeria', 'Bangalore, India', 'Hyderabad, India']
  const data = { jobs: cities.map((c, i) => ({ title: 'Software Engineer, AI Data - ' + c, location: { name: 'Remote' }, absolute_url: 'https://jobs.example.com/sp' + i })) }
  const feed = build([{ name: 'Speechify', ats: 'greenhouse' }], [{ data }], null, '2026-12-16T00:00:00Z')
  assert.deepEqual(feed.jobs.map(j => j.where).sort(), ['in', 'in'], 'only the two India roles stay, both remote India')
  assert.equal(feed.sources[0].notIndia, 4, 'the other four count as not open to India')
})

test('titles that are not engineering stay out of the feed', () => {
  for (const t of ['Senior AI Business Process Analyst', 'Senior Product Designer, AI', 'CX AI Systems Specialist',
    'Senior UX Designer, AI / Mobile', 'AI Data Analyst', 'AI Ops Application Operations Lead',
    'Senior Technical PM, Applied AI', 'Developer Advocate', 'Forward Deployed Solution Strategist'])
    assert.equal(roleFit(t), null, t)
})

test('real engineering titles that mention another team are kept', () => {
  assert.equal(roleFit('Software Engineer, Finance Platform').category, 'Software engineering')
  assert.equal(roleFit('Backend Engineer - Marketing Tech').category, 'Backend')
  assert.equal(roleFit('Senior Software Engineer, Customer Support Platform').category, 'Software engineering')
  assert.equal(roleFit('AI Engineer').category, 'AI / ML')
  assert.equal(roleFit('Applied Scientist, LLM').category, 'AI / ML')
  assert.equal(roleFit('Senior Android Engineer').category, 'Mobile')
  // ...while the roles the filter is for stay out
  assert.equal(roleFit('Software Engineering Manager'), null)
  assert.equal(roleFit('Technical Support Engineer'), null)
  assert.equal(roleFit('Sales Engineer'), null)
  assert.equal(roleFit('Electrical Engineer'), null)
})
