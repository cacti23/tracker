'use strict'
// 📡 Jobs Phase 3 (Adi, 2026-11-29): a feed read straight from company hiring systems every 3 hours
// (scripts/fetch-jobs.js + .github/workflows/jobs-feed.yml). Fixtures follow each API's real shape.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { MAX_JOBS, WW_SLOTS, normalize, roleFit, keep, build, rss } = require('../scripts/fetch-jobs')
const { loadAppWithDom, evalIn } = require('./load-app')
const { startServer, openBrowser, SKIP } = require('./prod-server')

const ROOT = path.join(__dirname, '..')
const GH = { jobs: [
  { title: 'Senior Software Engineer, Backend', location: { name: 'Bangalore, India' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/1', first_published: '2026-11-29T05:00:00Z', updated_at: '2026-11-29T06:00:00Z' },
  { title: 'Software Engineer', location: { name: 'Remote - US' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/2', updated_at: '2026-11-29T04:00:00Z' },
  { title: 'Account Executive', location: { name: 'Mumbai, India' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/3', updated_at: '2026-11-29T04:00:00Z' },
  { title: 'Software Engineer', location: { name: 'Hybrid' }, metadata: [{ name: 'Job Posting Location', value: ['Bengaluru, India'] }], absolute_url: 'https://boards.greenhouse.io/acme/jobs/4', updated_at: '2026-11-28T04:00:00Z' }
] }
const LEVER = [
  { text: 'Backend Engineer', categories: { location: 'bengaluru', allLocations: ['bengaluru'] }, workplaceType: 'onsite', hostedUrl: 'https://jobs.lever.co/acme/a', createdAt: Date.parse('2026-11-27T00:00:00Z') },
  { text: 'Full Stack Developer', categories: { location: 'India' }, workplaceType: 'remote', hostedUrl: 'https://jobs.lever.co/acme/b', createdAt: Date.parse('2026-11-26T00:00:00Z') }
]
const ASHBY = { jobs: [
  { title: 'Platform Engineer', location: 'Remote', secondaryLocations: [{ location: 'APAC' }], isRemote: true, isListed: true, jobUrl: 'https://jobs.ashbyhq.com/acme/x', publishedAt: '2026-11-25T00:00:00Z' },
  { title: 'Software Engineer', location: 'Remote (US)', isRemote: true, isListed: true, jobUrl: 'https://jobs.ashbyhq.com/acme/y', publishedAt: '2026-11-25T00:00:00Z' },
  { title: 'Full Stack Engineer', location: 'Remote - India', isRemote: true, isListed: true, jobUrl: 'https://jobs.ashbyhq.com/acme/z', publishedAt: '2026-11-25T00:00:00Z' }
] }

test('each hiring system is read into the same shape', () => {
  const g = normalize('greenhouse', GH)
  assert.equal(g[0].posted, '2026-11-29T05:00:00Z', 'first published wins over updated')
  assert.match(g[3].location, /Bengaluru, India/, 'city from metadata when location.name is only "Hybrid"')
  const l = normalize('lever', LEVER)
  assert.match(l[1].location, /India · Remote/)
  assert.equal(l[0].posted, '2026-11-27T00:00:00.000Z')
  const a = normalize('ashby', ASHBY)
  assert.match(a[0].location, /APAC/)
  assert.throws(() => normalize('workday', {}))
})

test('role matching includes adjacent software engineering disciplines without filtering by seniority', () => {
  assert.equal(roleFit('Senior Backend Engineer').category, 'Backend')
  assert.equal(roleFit('Full Stack Software Engineer').category, 'Full-stack')
  assert.equal(roleFit('Frontend Engineer').category, 'Frontend')
  assert.equal(roleFit('Engineering Manager'), null)
  assert.equal(roleFit('Technical Support Engineer'), null)
  assert.equal(roleFit('Solutions Engineer').category, 'Customer / Solutions engineering')
  assert.equal(roleFit('Senior Solutions Engineer').category, 'Customer / Solutions engineering')
  assert.equal(roleFit('Customer Engineer').category, 'Customer / Solutions engineering')
  assert.equal(roleFit('Quality Engineer').category, 'Quality engineering')
  assert.equal(roleFit('Quality Assurance Engineer').category, 'Quality engineering')
  assert.equal(roleFit('QA Engineer').category, 'Quality engineering')
  assert.equal(roleFit('SDE III').category, 'Software engineering')
  assert.equal(roleFit('Junior Software Engineer').category, 'Software engineering')
  assert.equal(roleFit('Software Architect').category, 'Software engineering')
  assert.equal(roleFit('Site Reliability Engineer').category, 'Infra / Platform')
  assert.equal(roleFit('DevOps Engineer').category, 'Infra / Platform')
  assert.equal(roleFit('Network Engineer').category, 'Infra / Platform')
  assert.equal(roleFit('QA Engineer').category, 'Quality engineering')
  assert.equal(roleFit('Test Automation Engineer').category, 'Quality engineering')
})

test('India roles stay in the main feed and ambiguous remote roles are opt-in worldwide leads', () => {
  const kept = [...normalize('greenhouse', GH), ...normalize('lever', LEVER), ...normalize('ashby', ASHBY)].map(keep).filter(Boolean)
  assert.deepEqual(kept.map(j => [j.title, j.where]), [
    ['Senior Software Engineer, Backend', 'on'],
    ['Software Engineer', 'on'],
    ['Backend Engineer', 'on'],
    ['Full Stack Developer', 'in'],
    ['Platform Engineer', 'ww'],
    ['Full Stack Engineer', 'in']
  ])
  assert.match(kept.find(j => j.where === 'ww').locationEvidence, /APAC/)
})

test('the feed is newest first, keeps first-seen times, and survives a company that fails', () => {
  const companies = [{ name: 'Acme', ats: 'greenhouse' }, { name: 'Beta', ats: 'lever' }, { name: 'Gamma', ats: 'ashby' }, { name: 'Down', ats: 'greenhouse' }]
  const prev = { jobs: [{ url: 'https://jobs.lever.co/acme/a', firstSeen: '2026-11-27T01:00:00Z' }] }
  const feed = build(companies, [{ data: GH }, { data: LEVER }, { data: ASHBY }, { error: 'HTTP 404' }], prev, '2026-11-29T09:00:00Z')
  assert.equal(feed.jobs[0].title, 'Full Stack Developer', 'India-eligible remote roles rank first')
  assert.ok(feed.jobs.findIndex(j => j.where === 'on') < feed.jobs.findIndex(j => j.where === 'ww'), 'India office roles rank before worldwide leads')
  assert.equal(feed.jobs.find(j => j.url.endsWith('/a')).firstSeen, '2026-11-27T01:00:00Z')
  assert.equal(feed.jobs.find(j => j.url.endsWith('/b')).firstSeen, '2026-11-29T09:00:00Z')
  assert.deepEqual(feed.sources.map(s => s.ok), [true, true, true, false])
  assert.equal(feed.sources[0].notTarget, 1)
  assert.equal(feed.sources[0].notIndia, 1)
  assert.equal(feed.sources[0].worldwide, 0)
  const xml = rss(feed, 'https://example.com/')
  assert.ok(xml.includes('Beta: Full Stack Developer'), 'RSS includes the prioritized India-eligible remote role')
  assert.match(xml, /Remote worldwide/)
  assert.doesNotMatch(xml, /Remote - US/)
})

test('only transient ATS failures retain last-known jobs for one cycle', () => {
  const companies = [{ name: 'Transient', ats: 'greenhouse' }, { name: 'Removed', ats: 'greenhouse' }]
  const previous = { jobs: [
    { company: 'Transient', title: 'Backend Engineer', location: 'Bengaluru, India', url: 'https://jobs.example.com/transient', where: 'on', firstSeen: '2026-12-01T00:00:00Z' },
    { company: 'Removed', title: 'Backend Engineer', location: 'Bengaluru, India', url: 'https://jobs.example.com/removed', where: 'on', firstSeen: '2026-12-01T00:00:00Z' }
  ] }
  const first = build(companies, [{ error: 'HTTP 503' }, { error: 'HTTP 404' }], previous, '2026-12-04T12:00:00Z')
  assert.equal(first.jobs.length, 1)
  assert.equal(first.jobs[0].company, 'Transient')
  assert.equal(first.jobs[0].sourceStale, true)
  assert.equal(first.jobs[0].sourceError, 'HTTP 503')
  assert.equal(first.sources[0].staleJobs, 1)
  assert.equal(first.sources[1].staleJobs, 0)
  const second = build(companies, [{ error: 'HTTP 503' }, { error: 'HTTP 404' }], first, '2026-12-04T15:00:00Z')
  assert.equal(second.jobs.length, 0, 'an already-stale listing is not carried into another cycle')
})

test('feed refresh skips writes when jobs and source health are unchanged', () => {
  const source=fs.readFileSync(path.join(ROOT,'scripts','fetch-jobs.js'),'utf8')
  assert.match(source,/No job or source-health changes; skipping feed\.json\/feed\.xml writes/)
})
test('older-than-filter count only includes India-eligible target roles', () => {
  const source=fs.readFileSync(path.join(ROOT,'jobs','feed.js'),'utf8')
  assert.match(source,/effectiveWhere\(j\)==='in'\|\|effectiveWhere\(j\)==='on'/)
})
test('Applications keeps the add form compact and exposes the Today filters', () => {
  const html=fs.readFileSync(path.join(ROOT,'jobs','applications.html'),'utf8')
  assert.match(html,/<div id="today-actions"/)
  assert.match(html,/<details class="more-fields">/)
  for(const id of ['f-company','f-role','f-url','f-status'])assert.match(html,new RegExp('id="'+id+'"'))
  const js=fs.readFileSync(path.join(ROOT,'jobs','applications.js'),'utf8')
  for(const key of ['today-followup','today-saved','today-applied-week'])assert.ok(js.includes(key))
  assert.match(html,/id="f-resume-link"/)
  assert.match(js,/data-edit=/)
  assert.match(js,/resumeLink/)
  assert.match(js,/Save changes/)
})
test('the watchlist names real systems, and the workflow knocks twice an hour without a vNNN commit', () => {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'jobs', 'watchlist.json'), 'utf8'))
  assert.ok(list.length >= 35, 'expanded watchlist covers saved ATS employers')
  assert.ok(!list.some(c => ['RevenueCat','Quantinuum','Dream11','Upstox','Deno','Whatnot','LMArena','DeepMind','Hugging Face','Replicate'].includes(c.name)), 'known 404 boards are retired until re-verified')
  const keys = list.map(c => c.ats + ':' + c.token.toLowerCase())
  assert.equal(new Set(keys).size, keys.length, 'no duplicate ATS boards')
  for (const c of list) assert.ok(['greenhouse', 'lever', 'ashby', 'smartrecruiters'].includes(c.ats) && c.name && c.token, JSON.stringify(c))
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'jobs-feed.yml'), 'utf8')
  // GitHub drops most scheduled events, so the workflow knocks often and the freshness check skips.
  assert.match(wf, /cron: '17 \* \* \* \*'/)
  assert.match(wf, /cron: '47 \* \* \* \*'/)
  assert.match(wf, /if: github\.event_name == 'schedule'\n\s+run: \|\n\s+decision=\$\(node scripts\/should-refresh-jobs-feed\.js\)/, 'every scheduled run checks freshness first')
  assert.match(wf, /push:\n\s+branches: \[main\]\n\s+paths: \[jobs\/watchlist\.json\]/, 'a watchlist change refreshes the feed at once')
  assert.match(wf, /git pull --rebase origin main\n\s+git push origin HEAD:main/, 'the push survives main moving during the fetch')
  assert.match(wf, /node scripts\/feed-summary\.js >> "\$GITHUB_STEP_SUMMARY"/)
  assert.match(wf, /node scripts\/fetch-jobs\.js/)
  assert.doesNotMatch(wf, /git commit -m "v\d/, 'a vNNN bot commit would break the footer-version check')
})

test('Jobs pages use the hub sidebar instead of duplicate in-page navigation', () => {
  const pages=['jobs.html','feed.html','applications.html','companies.html','inventory.html','tools.html']
  for(const page of pages)assert.doesNotMatch(fs.readFileSync(path.join(ROOT,'jobs',page),'utf8'),/class="jobs-nav"/,page)
  const hub=fs.readFileSync(path.join(ROOT,'index.html'),'utf8')
  for(const id of ['nav-jobfeed','nav-applications','nav-companies','nav-jobtoolkit'])assert.match(hub,new RegExp('id="'+id+'"'))
  for(const id of ['nav-inventory','nav-jobs','nav-jobtools','nav-apply'])assert.doesNotMatch(hub,new RegExp('id="'+id+'"'))
  assert.match(fs.readFileSync(path.join(ROOT,'js','notebook','views.js'),'utf8'),/companies:\s*\{[^\n]*jobs\/companies\.html/)
  assert.match(fs.readFileSync(path.join(ROOT,'jobs','companies.html'),'utf8'),/id="inventory-list"/)
  assert.match(fs.readFileSync(path.join(ROOT,'jobs','companies.html'),'utf8'),/id="tiers"/)
  assert.match(fs.readFileSync(path.join(ROOT,'jobs','companies.html'),'utf8'),/id="funding-leads"/)
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT,'jobs','companies.html'),'utf8'),/id="watchlist-companies"/)
})
test('Jobs sidebar entries restore hover titles and hide decorative icons from assistive tech', () => {
  const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8')
  const expected={
    'nav-jobfeed':'Fresh roles from company hiring systems, India-eligible first',
    'nav-applications':'Every job you saved or applied to, with follow-ups',
    'nav-companies':'Employers, saved links, hiring systems and startup discovery',
    'nav-jobtoolkit':'Search, verify, prepare your resume and get referrals'
  }
  for(const [id,title] of Object.entries(expected)){
    const button=html.match(new RegExp('<button[^>]*id="'+id+'"[^>]*>.*?<\\/button>','s'))
    assert.ok(button,id+' exists')
    assert.ok(button[0].includes('title="'+title+'"'),id+' has its tooltip')
    assert.match(button[0],/<span class="nav-topic-icon" aria-hidden="true">/,id+' icon is decorative')
  }
})

test('Fresh feed opens in the Jobs notebook', () => {
  const { sandbox, getElement } = loadAppWithDom({ 'tracker-sync-token': 'test-token', 'tracker-sync-login': 'cacti23' })   // Jobs opens only for Adi
  evalIn(sandbox, "loadEmbed('jobfeed')")
  assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/feed.html')
  assert.equal(evalIn(sandbox, 'document.body.dataset.hubMode'), 'jobs')
  evalIn(sandbox, "loadEmbed('companies')")
  assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/companies.html')
  evalIn(sandbox, "loadEmbed('jobtoolkit')")
  assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/toolkit.html')
})

test('the feed page lists, filters and marks new jobs', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  // The Jobs pages open only for Adi's GitHub account (jobs/theme.js); sign this browser in as him.
  await context.addInitScript(() => { localStorage.setItem('tracker-sync-token', 'test-token'); localStorage.setItem('tracker-sync-login', 'cacti23') })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(base + '/jobs/feed.html')
    assert.equal(await page.locator('.jobs-nav').count(), 0, 'standalone Jobs pages do not duplicate the hub sidebar')
    const now = new Date().toISOString()
    const feed = build([{ name: 'Acme', ats: 'greenhouse' }, { name: 'Beta', ats: 'lever' }, { name: 'Gamma', ats: 'ashby' }, { name: 'Down', ats: 'greenhouse' }], [{ data: GH }, { data: LEVER }, { data: ASHBY }, { error: 'HTTP 404' }], null, now)
    // The fixtures use fixed 2026-11 dates; the page's 7-day filter would hide them once they age. Keep them fresh.
    for (const j of feed.jobs) j.posted = new Date(Date.now() - 86400000).toISOString()
    await page.route('**/jobs/feed.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(feed) }))
    await page.addInitScript(() => localStorage.setItem('jobs-feed-last-visit-v1', '2026-01-01T00:00:00Z'))
    await page.goto(base + '/jobs/feed.html')
    await page.waitForSelector('#feed tbody tr')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 6)
    assert.match(await page.textContent('#feed tbody tr'), /🆕/)
    assert.match(await page.textContent('#feed-meta'), /Feed data updated · 3\/4 sources last recorded OK/)
    assert.match(await page.textContent('#source-health'), /Failing sources · 1/)
    assert.match(await page.textContent('#source-health'), /Down: HTTP 404/)
    assert.match(await page.textContent('#hidden-meta'), /Hidden:/)
    assert.match(await page.textContent('#feed tbody tr:first-child'), /Why shown/)
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 6, 'the verify bucket is shown by default so no role is missed')
    assert.match(await page.textContent('#feed'), /check India eligibility/)
    assert.match(await page.textContent('#feed tbody tr:last-child'), /Verify/, 'verify rows sort after India rows')
    await page.click('#worldwide-filter button')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 5, 'the bucket can be hidden')
    await page.click('#worldwide-filter button')
    assert.equal(await page.evaluate(() => window.__feed.effectiveWhere({ where: 'ww', location: 'Remote worldwide, India excluded' })), null)
    assert.equal(await page.evaluate(() => window.__feed.effectiveWhere({ where: 'in', location: 'Remote India not available' })), null)
    await page.click('#feed tbody tr:first-child button.save-job')
    assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jobs-applications-v1'))).length), 1)
    await page.click('#where button[data-v="in"]')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 2)
    await page.fill('#feed-q', 'nothing matches this')
    assert.match(await page.textContent('#feed'), /No roles match/)
    assert.deepEqual(errors, [])
  } finally { await browser.close(); server.close() }
})

test('the title rule keeps every engineering role family and drops non-engineering ones', () => {
  const kept = { 'AI Engineer': 'AI / ML', 'Machine Learning Engineer': 'AI / ML', 'Forward Deployed Engineer': 'Forward-deployed', 'Member of Technical Staff': 'Software engineering', 'Founding Engineer': 'Product engineering', 'iOS Engineer': 'Mobile', 'Data Engineer': 'Data', 'Infrastructure Engineer': 'Infra / Platform', 'Security Engineer': 'Security', 'Web Developer': 'Frontend', 'Java Developer': 'Backend', 'Engineer II': 'Software engineering', 'Staff Software Engineer': 'Software engineering', 'Principal Engineer': 'Software engineering' }
  for (const [title, category] of Object.entries(kept)) assert.equal(roleFit(title) && roleFit(title).category, category, title)
  for (const title of ['Recruiter', 'Account Executive', 'Sales Engineer', 'Hardware Engineer', 'Engineering Manager', 'Data Scientist', 'Software Engineer Intern']) assert.equal(roleFit(title), null, title)
})

test('the Jobs sidebar consolidates companies, inventory and discovery sources', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  const at = s => html.indexOf(s)
  const order = ['Jobs · daily', 'id="nav-jobfeed"', 'id="nav-applications"', '🏢 Job discovery', 'id="nav-companies"', 'id="nav-jobtoolkit"'].map(at)
  assert.ok(order.every(n => n > 0), 'every remaining group and entry exists')
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'groups and entries are in the planned order')
  for (const removed of ['nav-inventory','nav-jobs','nav-jobtools','nav-apply']) assert.equal(at('id="'+removed+'"'), -1)
})

test('Job Toolkit groups search tools and application resources', () => {
  const hub = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  assert.match(hub, /id="nav-jobtoolkit"[^>]*data-args='\["jobtoolkit"\]'/)
  assert.match(fs.readFileSync(path.join(ROOT, 'js', 'notebook', 'views.js'), 'utf8'), /jobtoolkit:\s*\{[^\n]*jobs\/toolkit\.html/)
  const toolkit = fs.readFileSync(path.join(ROOT, 'jobs', 'toolkit.html'), 'utf8')
  assert.match(toolkit, /href="tools\.html"/)
  assert.match(toolkit, /href="apply\.html"/)
  const page = fs.readFileSync(path.join(ROOT, 'jobs', 'apply.html'), 'utf8')
  assert.doesNotMatch(page, /utm_source|http:\/\//)
  for (const m of page.matchAll(/<a [^>]*href="(https:[^"]+)"[^>]*>/g)) assert.match(m[0], /rel="noopener noreferrer"/, m[1])
  assert.match(page, /Never pay/)
})

test('Today page: lists fresh India roles that are not saved, India-first, and links to the live post', () => {
  const t = fs.readFileSync(path.join(ROOT, 'jobs', 'today.js'), 'utf8')
  const sandbox = { window: {}, localStorage: { getItem: () => null, setItem() {} }, document: { getElementById: () => ({ addEventListener() {} }) }, LocalDate: { key: () => '2026-12-02' } }
  sandbox.window.fetch = () => new Promise(() => {})
  vm.runInNewContext(t, sandbox)
  const { newRoles } = sandbox.window.__today
  const now = Date.parse('2026-12-02T12:00:00Z')
  const job = (title, where, hoursOld, extra) => Object.assign({ company: 'Co', title, url: 'https://x/' + title, where, roleFit: 'Backend', posted: new Date(now - hoursOld * 3600000).toISOString() }, extra)
  const feed = { jobs: [job('onsite', 'on', 5), job('remote', 'in', 20), job('old', 'in', 200), job('verify', 'ww', 2), job('saved', 'in', 3), job('misc', 'in', 2, { roleFit: 'Mobile' })] }
  const out = newRoles(feed, { a: { url: 'https://x/saved' } }, now).map(x => x.j.title)
  assert.deepEqual(out, ['remote', 'onsite', 'misc'])
})
test('Today page is the first Jobs sidebar entry', () => {
  const hub = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  assert.ok(hub.indexOf('id="nav-jobtoday"') > hub.indexOf('Jobs · daily') && hub.indexOf('id="nav-jobtoday"') < hub.indexOf('id="nav-jobfeed"'))
  assert.match(fs.readFileSync(path.join(ROOT, 'js', 'notebook', 'views.js'), 'utf8'), /jobtoday:\s*\{[^\n]*jobs\/today\.html/)
})

test('the find-companies Cline workflow keeps its accuracy gates', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.clinerules', 'workflows', 'find-companies.md'), 'utf8')
  for (const gate of [/Never invent a token/, /Drop it unless the status is 200/, /Never add a row I did not approve/, /Merge it\?/, /verify boards/, /NOT OPENED/]) assert.match(wf, gate)
  assert.doesNotMatch(wf, /ghp_|gho_|github_pat_/, 'no tokens in a public repo')
})

test('India-eligible roles are retained before worldwide leads when the feed reaches its cap', () => {
  const jobs = Array.from({ length: MAX_JOBS + 10 }, (_, i) => ({
    title: 'Software Engineer',
    location: { name: i < 60 ? 'Bengaluru, India' : 'Remote worldwide' },
    absolute_url: 'https://boards.greenhouse.io/acme/jobs/' + i,
    first_published: new Date(Date.UTC(2026, 11, i < 60 ? 1 : 4, 0, 0, 0)).toISOString()
  }))
  const feed = build(
    [{ name: 'Acme', ats: 'greenhouse' }],
    [{ data: { jobs } }],
    null,
    '2026-12-04T09:00:00Z'
  )
  assert.equal(feed.jobs.length, MAX_JOBS)
  assert.equal(feed.jobs.filter(j => j.where === 'on').length, 60, 'all India on-site roles are retained')
  assert.equal(feed.jobs.filter(j => j.where === 'ww').length, MAX_JOBS - 60, 'worldwide leads fill remaining capacity')
  assert.ok(feed.jobs.slice(0, 60).every(j => j.where === 'on'))
  assert.ok(feed.jobs.slice(60).every(j => j.where === 'ww'))
})

test('worldwide leads keep reserved slots when India roles alone exceed the feed cap', () => {
  const INDIA_COUNT = MAX_JOBS + 10
  const jobs = Array.from({ length: INDIA_COUNT + 450 }, (_, i) => ({
    title: 'Software Engineer',
    location: { name: i < INDIA_COUNT ? 'Bengaluru, India' : 'Remote worldwide' },
    absolute_url: 'https://boards.greenhouse.io/acme/jobs/' + i,
    first_published: new Date(Date.UTC(2026, 11, i < INDIA_COUNT ? 1 : 4, 0, 0, 0)).toISOString()
  }))
  const feed = build(
    [{ name: 'Acme', ats: 'greenhouse' }],
    [{ data: { jobs } }],
    null,
    '2026-12-04T09:00:00Z'
  )
  assert.equal(feed.jobs.length, MAX_JOBS)
  assert.equal(feed.jobs.filter(j => j.where === 'on').length, MAX_JOBS - WW_SLOTS, 'India roles keep all but the reserved slots')
  assert.equal(feed.jobs.filter(j => j.where === 'ww').length, WW_SLOTS, 'worldwide leads are never fully crowded out')
  assert.ok(feed.jobs.slice(0, MAX_JOBS - WW_SLOTS).every(j => j.where === 'on'))
  assert.ok(feed.jobs.slice(MAX_JOBS - WW_SLOTS).every(j => j.where === 'ww'))
})

test('last-known jobs remain visible and are marked stale when their ATS is unavailable', () => {
  const previous = { jobs: [{
    company: 'Down',
    title: 'Senior Software Engineer',
    location: 'Bengaluru, India',
    url: 'https://boards.greenhouse.io/down/jobs/123',
    posted: '2026-12-01T00:00:00Z',
    firstSeen: '2026-12-01T01:00:00Z',
    where: 'on',
    roleFit: 'Software engineering'
  }] }
  const feed = build(
    [{ name: 'Down', ats: 'greenhouse' }],
    [{ error: 'HTTP 503' }],
    previous,
    '2026-12-04T09:00:00Z'
  )
  assert.equal(feed.jobs.length, 1)
  assert.equal(feed.jobs[0].sourceStale, true)
  assert.equal(feed.jobs[0].sourceError, 'HTTP 503')
  assert.equal(feed.sources[0].staleJobs, 1)
})
test('applications can edit saved records and link the exact resume file', () => {
  const html=fs.readFileSync(path.join(ROOT,'jobs','applications.html'),'utf8')
  const js=fs.readFileSync(path.join(ROOT,'jobs','applications.js'),'utf8')
  assert.match(html,/id="f-resume-link" type="url"/)
  assert.match(html,/id="cancel-edit"/)
  assert.match(js,/button type="button" class="btn quiet" data-edit=/)
  assert.match(js,/function edit\(id\)/)
  assert.match(js,/resumeLink:v\('f-resume-link'\)/)
  assert.match(js,/history\.push\(\{status:fields\.status,at:now\}\)/)
  assert.match(js,/Open linked resume/)
})


test('application editing updates one record, keeps history, and displays its linked resume', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  // The Jobs pages open only for Adi's GitHub account (jobs/theme.js); sign this browser in as him.
  await context.addInitScript(() => { localStorage.setItem('tracker-sync-token', 'test-token'); localStorage.setItem('tracker-sync-login', 'cacti23') })
  try {
    const page = await context.newPage()
    await page.goto(base + '/jobs/applications.html')
    await page.evaluate(() => localStorage.setItem('jobs-applications-v1', JSON.stringify({
      jtest: {
        added: '2026-12-01T09:00:00.000Z',
        company: 'Acme',
        role: 'Senior Full-stack Engineer',
        url: 'https://example.com/jobs/1',
        where: 'on',
        found: 'Company careers page',
        posted: '2026-12-01',
        applied: '',
        status: '🔖 Saved',
        checks: [0],
        history: [{ status: '🔖 Saved', at: '2026-12-01T09:00:00.000Z' }],
        resume: 'Fullstack-v1',
        notes: 'Original note'
      }
    })))
    await page.reload()
    await page.locator('#rows button[data-edit="jtest"]').click()
    assert.equal(await page.locator('#f-resume').inputValue(), 'Fullstack-v1')
    assert.ok(await page.locator('#add .more-fields').getAttribute('open') !== null)
    await page.fill('#f-resume', 'Fullstack-v2')
    await page.fill('#f-resume-link', 'https://drive.google.com/file/d/resume-v2/view')
    await page.fill('#f-notes', 'Updated after recruiter feedback')
    await page.locator('#f-status').selectOption('📨 Applied')
    await page.click('#add-submit')
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('jobs-applications-v1')))
    assert.equal(Object.keys(saved).length, 1, 'editing must not create a duplicate application')
    assert.equal(saved.jtest.resume, 'Fullstack-v2')
    assert.equal(saved.jtest.resumeLink, 'https://drive.google.com/file/d/resume-v2/view')
    assert.equal(saved.jtest.notes, 'Updated after recruiter feedback')
    assert.equal(saved.jtest.status, '📨 Applied')
    assert.equal(saved.jtest.history.length, 2)
    assert.equal(await page.locator('#add .more-fields').getAttribute('open'), null, 'the form returns to its compact state after saving')
    await page.locator('#rows .app-details summary').click()
    assert.equal(await page.locator('#rows a[href="https://drive.google.com/file/d/resume-v2/view"]').count(), 1)
  } finally { await browser.close(); server.close() }
})

test('feed priority is India remote, India on-site, worldwide remote, then regional-only leads', () => {
  const jobs = [
    { title: 'Software Engineer', location: { name: 'Bengaluru, India' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/in-onsite', first_published: '2026-12-04T12:00:00Z' },
    { title: 'Software Engineer', location: { name: 'APAC' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/apac', first_published: '2026-12-04T15:00:00Z' },
    { title: 'Software Engineer', location: { name: 'Remote - Worldwide' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/remote', first_published: '2026-12-04T09:00:00Z' },
    { title: 'Software Engineer', location: { name: 'Remote - India' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/in-remote', first_published: '2026-12-04T08:00:00Z' }
  ]
  const feed = build([{ name: 'Acme', ats: 'greenhouse' }], [{ data: { jobs } }], null, '2026-12-04T16:00:00Z')
  assert.deepEqual(feed.jobs.map(j => j.url.split('/').pop()), ['in-remote', 'in-onsite', 'remote', 'apac'])
})


test('worldwide leads must name no country or city, only global words (2026-12-06)', () => {
  const { globalOnly, keep } = require('../scripts/fetch-jobs.js')
  for (const l of ['Remote', 'Remote, Global · Remote', 'Remote, APAC · Remote', 'Remote - Worldwide', 'Anywhere in the World']) assert.ok(globalOnly(l), l)
  for (const l of ['San Francisco · Remote', 'Remote - Colombia', 'Spain (Remote)', 'Distributed · Beijing, China', 'US-CA-Remote']) {
    assert.equal(globalOnly(l), false, l)
    assert.equal(keep({ title: 'Software Engineer', location: l, url: 'https://x.test/1' }), null, l)
  }
})

test('staff-and-above and new-grad titles are dropped; senior, lead and MTS stay (SDE2/SDE3 target)', () => {
  const { levelFit, build } = require('../scripts/fetch-jobs.js')
  for (const t of ['Senior Software Engineer', 'Lead Engineer', 'Member of Technical Staff', 'Software Engineer II']) assert.ok(levelFit(t), t)
  for (const t of ['Staff Software Engineer', 'Principal Engineer', 'Graduate Software Engineer', 'Software Architect']) assert.equal(levelFit(t), false, t)
  const data = { jobs: [
    { title: 'Staff Software Engineer', location: { name: 'Bengaluru, India' }, absolute_url: 'https://boards.greenhouse.io/a/1' },
    { title: 'Senior Software Engineer', location: { name: 'Bengaluru, India' }, absolute_url: 'https://boards.greenhouse.io/a/2' }
  ] }
  const feed = build([{ name: 'Acme', ats: 'greenhouse', token: 'a' }], [{ data }], null, '2026-12-06T00:00:00Z')
  assert.deepEqual(feed.jobs.map(j => j.title), ['Senior Software Engineer'])
  assert.equal(feed.sources[0].notLevel, 1)
})

test('the feed summary lists role counts and failing boards for the Action run page', () => {
  const { summary } = require('../scripts/feed-summary')
  const md = summary({
    updated: '2026-12-16T05:58:34Z',
    jobs: [{ where: 'in' }, { where: 'on' }, { where: 'on' }, { where: 'ww' }],
    sources: [
      { company: 'GitLab', ok: true, kept: 3 },
      { company: 'Notion', ok: true, kept: 0 },
      { company: 'Acme', ok: false, error: 'HTTP 404', staleJobs: 0 },
      { company: 'Beta', ok: false, error: 'timeout', staleJobs: 2 }
    ]
  })
  assert.match(md, /\*\*Roles:\*\* 4 \(🇮🇳 remote India 1, 🏢 India office 2, 🌍 worldwide 1\)/)
  assert.match(md, /\*\*Boards:\*\* 2 of 4 answered/)
  assert.match(md, /no target role right now:\*\* 1/)
  assert.match(md, /- Acme: HTTP 404\n/)
  assert.match(md, /- Beta: timeout \(kept 2 last-known roles\)/)
})

// 2026-12-17 review (Adi: "make sure we not losing any jobs").
test('the cap holds every India role a real day produces: 626 passed the filters on 2026-12-17, 500 fit', () => {
  assert.ok(MAX_JOBS >= 1000)
  const jobs = Array.from({ length: 626 }, (_, i) => ({
    title: 'Software Engineer', location: { name: 'Bengaluru, India' },
    absolute_url: 'https://boards.greenhouse.io/acme/jobs/' + i,
    first_published: new Date(Date.UTC(2026, 6, 1) + i * 3600000).toISOString()
  }))
  const feed = build([{ name: 'Acme', ats: 'greenhouse' }], [{ data: { jobs } }], null, '2026-12-17T09:00:00Z')
  assert.equal(feed.jobs.length, 626, 'the oldest India roles are no longer cut')
})

test('India given only as a country code (Lever) or address (Ashby) still reaches the feed', () => {
  const lever = normalize('lever', [
    { text: 'Backend Engineer', categories: { location: 'Remote' }, country: 'IN', workplaceType: 'remote', hostedUrl: 'https://jobs.lever.co/acme/in', createdAt: Date.parse('2026-12-10T00:00:00Z') },
    { text: 'Backend Engineer', categories: { location: 'Remote' }, country: 'US', workplaceType: 'remote', hostedUrl: 'https://jobs.lever.co/acme/us', createdAt: Date.parse('2026-12-10T00:00:00Z') }
  ])
  assert.equal(keep(lever[0]).where, 'in', 'Lever country IN + remote is Remote India')
  assert.equal(keep(lever[1]).where, 'ww', 'another country code is not added: a worldwide lead stays one')
  const ashby = normalize('ashby', { jobs: [
    { title: 'Software Engineer', location: 'Remote', isRemote: true, address: { postalAddress: { addressCountry: 'India' } }, jobUrl: 'https://jobs.ashbyhq.com/acme/1', publishedAt: '2026-12-10T00:00:00Z' },
    { title: 'Software Engineer', location: 'San Francisco', secondaryLocations: [{ location: 'Remote', address: { postalAddress: { addressCountry: 'India' } } }], jobUrl: 'https://jobs.ashbyhq.com/acme/2', publishedAt: '2026-12-10T00:00:00Z' }
  ] })
  assert.equal(keep(ashby[0]).where, 'in')
  assert.ok(keep(ashby[1]), 'a secondary India address counts too')
})

test('tech lead and SDET titles count as engineering roles; a tech lead manager still does not', () => {
  for (const t of ['Tech Lead - Payments', 'Technical Lead', 'SDET II', 'Senior SDET']) assert.ok(roleFit(t), t)
  assert.equal(roleFit('Tech Lead Manager'), null)
  assert.equal(roleFit('Technical Lead, Sales'), null)
})
