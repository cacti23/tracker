'use strict'
// 📡 Jobs Phase 3 (Adi, 2026-11-29): a feed read straight from company hiring systems every 3 hours
// (scripts/fetch-jobs.js + .github/workflows/jobs-feed.yml). Fixtures follow each API's real shape.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { normalize, keep, build, rss, matchRole } = require('../scripts/fetch-jobs')
const { loadAppWithDom, evalIn } = require('./load-app')
const { startServer, openBrowser, SKIP } = require('./prod-server')

const ROOT = path.join(__dirname, '..')
const GH = { jobs: [
  { title: 'Senior Software Engineer, Backend', content: '<p>TypeScript, Node.js and React. Build REST APIs.</p>', location: { name: 'Bangalore, India' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/1', first_published: '2026-11-29T05:00:00Z', updated_at: '2026-11-29T06:00:00Z' },
  { title: 'Software Engineer', location: { name: 'Remote - US' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/2', updated_at: '2026-11-29T04:00:00Z' },
  { title: 'Account Executive', location: { name: 'Mumbai, India' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/3', updated_at: '2026-11-29T04:00:00Z' },
  { title: 'Systems Engineer', location: { name: 'Hybrid' }, metadata: [{ name: 'Job Posting Location', value: ['Bengaluru, India'] }], absolute_url: 'https://boards.greenhouse.io/acme/jobs/4', updated_at: '2026-11-28T04:00:00Z' }
] }
const LEVER = [
  { text: 'Backend Engineer', descriptionPlain: 'Node.js, TypeScript, REST APIs and MongoDB.', categories: { location: 'bengaluru', allLocations: ['bengaluru'] }, workplaceType: 'onsite', hostedUrl: 'https://jobs.lever.co/acme/a', createdAt: Date.parse('2026-11-27T00:00:00Z') },
  { text: 'Full Stack Developer', descriptionPlain: 'React and JavaScript experience.', categories: { location: 'India' }, workplaceType: 'remote', hostedUrl: 'https://jobs.lever.co/acme/b', createdAt: Date.parse('2026-11-26T00:00:00Z') }
]
const ASHBY = { jobs: [
  { title: 'Platform Engineer', location: 'Remote', secondaryLocations: [{ location: 'APAC' }], isRemote: true, isListed: true, jobUrl: 'https://jobs.ashbyhq.com/acme/x', publishedAt: '2026-11-25T00:00:00Z' },
  { title: 'Software Engineer', location: 'Remote (US)', isRemote: true, isListed: true, jobUrl: 'https://jobs.ashbyhq.com/acme/y', publishedAt: '2026-11-25T00:00:00Z' },
  { title: 'Backend Engineer', location: 'Remote, Global', isRemote: true, isListed: true, jobUrl: 'https://jobs.ashbyhq.com/acme/z', publishedAt: '2026-11-25T00:00:00Z' }
] }
const SMARTRECRUITERS = { content: [
  { id: '12345', name: 'Software Engineer', location: { city: 'Bengaluru', region: 'Karnataka', country: 'India' }, releasedDate: '2026-11-29T05:00:00Z' }
] }

test('each hiring system is read into the same shape', () => {
  const g = normalize('greenhouse', GH)
  assert.equal(g[0].posted, '2026-11-29T05:00:00Z', 'first published wins over updated')
  assert.match(g[3].location, /Bengaluru, India/, 'city from metadata when location.name is only "Hybrid"')
  assert.match(g[0].description, /TypeScript/)
  const l = normalize('lever', LEVER)
  assert.match(l[1].location, /India · Remote/)
  assert.equal(l[0].posted, '2026-11-27T00:00:00.000Z')
  assert.match(l[0].description, /Node.js/)
  const a = normalize('ashby', ASHBY)
  assert.match(a[0].location, /APAC/)
  const sr = normalize('smartrecruiters', SMARTRECRUITERS, 'Freshworks')
  assert.equal(sr[0].title, 'Software Engineer')
  assert.match(sr[0].location, /Bengaluru, Karnataka, India/)
  assert.match(sr[0].url, /jobs\.smartrecruiters\.com\/Freshworks\/12345-software-engineer/)
  assert.throws(() => normalize('workday', {}))
})

test('only engineering roles you can take from India are kept', () => {
  const kept = [...normalize('greenhouse', GH), ...normalize('lever', LEVER), ...normalize('ashby', ASHBY)].map(keep).filter(Boolean)
  assert.deepEqual(kept.map(j => [j.title, j.where]), [
    ['Senior Software Engineer, Backend', 'on'],
    ['Backend Engineer', 'on'],
    ['Full Stack Developer', 'in']
  ])
  const global = normalize('ashby', ASHBY)[2]
  assert.equal(keep(global), null, 'Global is not enough without a verified company policy')
  assert.equal(keep(global, { remoteEligibility: 'worldwide' }).where, 'ww')
  const worldwide = { title: 'Backend Engineer', location: 'Remote, Worldwide', url: 'https://jobs.ashbyhq.com/acme/world' }
  assert.equal(keep(worldwide), null, 'Worldwide wording alone is not country eligibility')
  assert.equal(keep(worldwide, { remoteEligibility: 'worldwide' }).where, 'ww')
  assert.equal(keep(normalize('ashby', ASHBY)[0], { remoteEligibility: 'worldwide' }), null, 'APAC is not the same as worldwide')
  const apacBackend = { title: 'Backend Engineer', location: 'Remote, APAC', url: 'https://jobs.ashbyhq.com/acme/apac' }
  assert.equal(keep(apacBackend, { remoteEligibility: 'worldwide' }), null, 'APAC-only roles remain unconfirmed')
})

test('candidate profile is explicit and stable', () => {
  const profile = JSON.parse(fs.readFileSync(require('node:path').join(__dirname, '..', 'jobs', 'candidate-profile.json'), 'utf8'))
  assert.equal(profile.experienceYears, 4.5)
  assert.deepEqual(profile.targetLevels, ['SWE II', 'SWE III', 'Senior'])
  assert.ok(profile.skills.includes('TypeScript') && profile.skills.includes('Node.js') && profile.skills.includes('React'))
})

test('candidate matching explains title, seniority and skills without guessing', () => {
  const fullstack = matchRole({ title: 'Senior Software Engineer - Full Stack', description: 'Build TypeScript and React applications with Node.js.' })
  assert.equal(fullstack.category, 'Full-stack')
  assert.equal(fullstack.level, 'Senior')
  assert.equal(fullstack.fit, 'Strong')
  assert.deepEqual(fullstack.mentionedSkills, ['TypeScript', 'Node.js', 'React'])
  assert.ok(fullstack.unmentionedSkills.includes('MongoDB'))
  assert.equal(fullstack.descriptionAvailable, true)
  const midBackend = matchRole({ title: 'Intermediate Backend Engineer' })
  assert.equal(midBackend.category, 'Backend')
  assert.equal(midBackend.level, 'SWE II')
  assert.equal(midBackend.descriptionAvailable, false)
  assert.equal(matchRole({ title: 'Staff Software Engineer' }), null)
  assert.equal(matchRole({ title: 'Personalized Support Engineer 2' }), null)
  assert.equal(matchRole({ title: 'Software Engineer - UI Test' }), null)
  assert.equal(matchRole({ title: 'Software Engineer 3 - Enterprise Architecture' }), null)
  assert.equal(matchRole({ title: 'Senior Software Engineer in Test' }), null)
})

test('committed feed snapshot contains only candidate-matched roles', () => {
  const snapshot = JSON.parse(fs.readFileSync(path.join(ROOT, 'jobs', 'feed.json'), 'utf8'))
  assert.ok(snapshot.jobs.length > 0)
  for (const job of snapshot.jobs) {
    assert.ok(job.match, job.title + ' has no match explanation')
    assert.ok(['Full-stack', 'Backend', 'Frontend', 'Software Engineering'].includes(job.match.category))
  }
  assert.equal(snapshot.jobs.filter(j => j.where === 'ww' && /\\b(apac|asia)\\b/i.test(j.location || '')).length, 0)
})

test('the feed is newest first, keeps first-seen times, and survives a company that fails', () => {
  const companies = [{ name: 'Acme', ats: 'greenhouse' }, { name: 'Beta', ats: 'lever' }, { name: 'Down', ats: 'ashby' }]
  const prev = { jobs: [
    { company: 'Beta', url: 'https://jobs.lever.co/acme/a', firstSeen: '2026-11-27T01:00:00Z' },
    { company: 'Down', title: 'Previously open backend role', location: 'Remote - India', url: 'https://jobs.ashbyhq.com/down/old', posted: '2026-11-20T00:00:00Z', firstSeen: '2026-11-20T00:00:00Z', where: 'in' }
  ] }
  const feed = build(companies, [{ data: { jobs: [...GH.jobs, GH.jobs[0]] } }, { data: LEVER }, { error: 'HTTP 404' }], prev, '2026-11-29T09:00:00Z')
  assert.equal(feed.jobs[0].title, 'Senior Software Engineer, Backend')
  assert.equal(feed.jobs.find(j => j.url.endsWith('/a')).firstSeen, '2026-11-27T01:00:00Z')
  assert.equal(feed.jobs.find(j => j.url.endsWith('/b')).firstSeen, '2026-11-29T09:00:00Z')
  assert.deepEqual(feed.sources.map(s => s.ok), [true, true, false])
  assert.equal(feed.jobs.find(j => j.url.endsWith('/old')).stale, true, 'failed sources retain last-known jobs with a warning')
  assert.equal(feed.sources[2].stale, true)
  assert.equal(feed.jobs.filter(j => j.url.endsWith('/1')).length, 1, 'duplicate URLs are collapsed')
  const xml = rss(feed, 'https://example.com/')
  assert.match(xml, /<item><title>Acme: Senior Software Engineer, Backend \(🏢 India on-site \/ hybrid\)<\/title>/)
  assert.doesNotMatch(xml, /Remote - US/)
})

test('the watchlist names real systems, and the workflow refreshes every 3 hours without a vNNN commit', () => {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'jobs', 'watchlist.json'), 'utf8'))
  assert.ok(list.length >= 10)
  for (const c of list) assert.ok(['greenhouse', 'lever', 'ashby', 'smartrecruiters'].includes(c.ats) && c.name && c.token, JSON.stringify(c))
  assert.ok(list.some(c => c.name === 'Freshworks' && c.ats === 'smartrecruiters'))
  assert.ok(list.some(c => c.name === 'Mindtickle' && c.ats === 'lever'))
  assert.ok(list.some(c => c.name === 'Zscaler' && c.ats === 'greenhouse'))
  assert.equal(list.find(c => c.name === 'Supabase').remoteEligibility, 'worldwide')
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'jobs-feed.yml'), 'utf8')
  assert.match(wf, /cron: '17 \*\/3 \* \* \*'/)
  assert.match(wf, /node scripts\/fetch-jobs\.js/)
  assert.doesNotMatch(wf, /git commit -m "v\d/, 'a vNNN bot commit would break the footer-version check')
})

test('Fresh feed opens in the Jobs notebook', () => {
  const { sandbox, getElement } = loadAppWithDom()
  evalIn(sandbox, "loadEmbed('jobfeed')")
  assert.equal(getElement('page-frame').getAttribute('src'), 'jobs/feed.html')
  assert.equal(evalIn(sandbox, 'document.body.dataset.hubMode'), 'jobs')
})

test('the feed page lists, filters and marks new jobs', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const now = new Date().toISOString()
    const feed = build([{ name: 'Acme', ats: 'greenhouse' }, { name: 'Beta', ats: 'lever' }], [{ data: GH }, { data: LEVER }], null, now)
    feed.jobs.forEach(j => { j.posted = new Date(Date.now() - 2 * 86400000).toISOString() })
    feed.jobs.push({ company: 'Acme', title: 'Old still-open role', location: 'Bengaluru, India', url: 'https://example.com/old', posted: '2026-10-01T00:00:00Z', firstSeen: now, where: 'on', match: matchRole({ title: 'Backend Engineer' }) })
    await page.route('**/jobs/feed.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(feed) }))
    await page.addInitScript(() => localStorage.setItem('jobs-feed-last-visit-v1', '2026-01-01T00:00:00Z'))
    await page.goto(base + '/jobs/feed.html')
    await page.waitForSelector('#feed tbody tr')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 3, 'default view shows only the last 7 days')
    assert.match(await page.textContent('#feed tbody tr'), /🆕/)
    assert.match(await page.textContent('#feed-health'), /All 2 watched company sources responded/)
    await page.click('#age button[data-age="all"]')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 4, 'All active includes older open postings')
    await page.click('#age button[data-age="30"]')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 3)
    await page.click('#where button[data-v="in"]')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 1)
    await page.click('#where button[data-v="all"]')
    await page.click('#role button[data-role="backend"]')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 2)
    await page.click('#level button[data-level="senior"]')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 1)
    await page.fill('#feed-q', 'nothing matches this')
    assert.match(await page.textContent('#feed'), /No jobs match/)
    assert.deepEqual(errors, [])
  } finally { await browser.close(); server.close() }
})
