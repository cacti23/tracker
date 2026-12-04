'use strict'
// 📡 Jobs Phase 3 (Adi, 2026-11-29): a feed read straight from company hiring systems every 3 hours
// (scripts/fetch-jobs.js + .github/workflows/jobs-feed.yml). Fixtures follow each API's real shape.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { normalize, roleFit, keep, build, rss } = require('../scripts/fetch-jobs')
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

test('role matching focuses on full-stack, backend and frontend SWE titles', () => {
  assert.equal(roleFit('Senior Backend Engineer').category, 'Backend')
  assert.equal(roleFit('Full Stack Software Engineer').category, 'Full-stack')
  assert.equal(roleFit('Frontend Engineer').category, 'Frontend')
  assert.equal(roleFit('Engineering Manager'), null)
  assert.equal(roleFit('Technical Support Engineer'), null)
  assert.equal(roleFit('SDE III').category, 'Software engineering')
  assert.equal(roleFit('Junior Software Engineer'), null)
  for (const title of ['Senior Solution Engineer','Senior Solutions Engineer','Customer Engineer','Senior Customer Experience Engineer','Quality Engineer III','Software Engineer in Test','Senior SDET','AI Deployment Strategist']) assert.equal(roleFit(title), null, title+' is not a product software engineering role')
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
  const prev = { jobs: [{ company: 'Beta', url: 'https://jobs.lever.co/acme/a', firstSeen: '2026-11-27T01:00:00Z' }, { company: 'Down', title: 'Backend Engineer', location: 'Bengaluru, India', url: 'https://boards.greenhouse.io/down/jobs/9', where: 'on', firstSeen: '2026-11-28T01:00:00Z' }] }
  const feed = build(companies, [{ data: GH }, { data: LEVER }, { data: ASHBY }, { error: 'HTTP 503' }], prev, '2026-11-29T09:00:00Z')
  assert.equal(feed.jobs[0].title, 'Senior Software Engineer, Backend')
  assert.equal(feed.jobs.find(j => j.url.endsWith('/a')).firstSeen, '2026-11-27T01:00:00Z')
  assert.equal(feed.jobs.find(j => j.url.endsWith('/b')).firstSeen, '2026-11-29T09:00:00Z')
  assert.deepEqual(feed.sources.map(s => s.ok), [true, true, true, false])
  assert.equal(feed.jobs.find(j => j.company === 'Down').sourceStale, true, 'one last-known-good listing is retained and marked stale during a transient outage')
  assert.equal(feed.sources[0].notTarget, 1)
  assert.equal(feed.sources[0].notIndia, 1)
  assert.equal(feed.sources[0].worldwide, 0)
  const xml = rss(feed, 'https://example.com/')
  assert.match(xml, /<item><title>Acme: Senior Software Engineer, Backend \(🏢 India on-site\)<\/title>/)
  assert.match(xml, /Remote worldwide/)
  assert.doesNotMatch(xml, /Remote - US/)
})

test('India-eligible roles are retained before worldwide leads when the 500-job cap is reached', () => {
  const jobs = Array.from({ length: 500 }, (_, i) => ({
    title: 'Backend Engineer', location: 'Remote worldwide', isRemote: true, isListed: true,
    jobUrl: 'https://jobs.ashbyhq.com/acme/ww-' + i,
    publishedAt: new Date(Date.UTC(2026, 10, 29, 0, i)).toISOString()
  }))
  jobs.push({ title: 'Backend Engineer', location: 'Remote India', isRemote: true, isListed: true,
    jobUrl: 'https://jobs.ashbyhq.com/acme/india', publishedAt: '2026-01-01T00:00:00Z' })
  const feed = build([{ name: 'Acme', ats: 'ashby' }], [{ data: { jobs } }], null, '2026-11-30T00:00:00Z')
  assert.equal(feed.jobs.length, 500)
  assert.ok(feed.jobs.some(j => j.url.endsWith('/india')), 'older India role survives the cap')
  assert.equal(feed.jobs.filter(j => j.where === 'ww').length, 499)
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
  assert.match(html,/id="f-resume-url"/)
  assert.match(js,/data-edit=/)
  assert.match(js,/Save changes/)
  assert.match(js,/resumeUrl/)
  const feedJs=fs.readFileSync(path.join(ROOT,'jobs','feed.js'),'utf8')
  assert.match(feedJs,/Feed data updated/)
  assert.match(feedJs,/last recorded feed update/)
  assert.match(feedJs,/solutions\? engineer/)
  assert.match(feedJs,/customer experience engineer/)
})
test('an application can be edited and keep its resume version link', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/jobs/applications.html')
    await page.fill('#f-company', 'Acme')
    await page.fill('#f-role', 'Software Engineer')
    await page.locator('.more-fields summary').click()
    await page.fill('#f-resume', 'Backend v3')
    await page.fill('#f-resume-url', 'https://drive.google.com/file/d/resume-v3')
    await page.click('#add button[type="submit"]')
    await page.locator('button[data-edit]').waitFor()
    await page.click('button[data-edit]')
    await page.fill('#f-role', 'Senior Software Engineer')
    await page.click('#add button[type="submit"]')
    await page.waitForSelector('tbody tr')
    assert.match(await page.textContent('tbody'), /Senior Software Engineer/)
    await page.locator('.app-details summary').click()
    const resume = page.locator('.app-details a')
    assert.equal(await resume.getAttribute('href'), 'https://drive.google.com/file/d/resume-v3')
    assert.deepEqual(errors, [])
  } finally { await browser.close(); server.close() }
})

test('the watchlist names real systems, and the workflow refreshes every 3 hours without a vNNN commit', () => {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'jobs', 'watchlist.json'), 'utf8'))
  assert.ok(list.length >= 35, 'expanded watchlist covers saved ATS employers')
  assert.ok(!list.some(c => ['RevenueCat','Quantinuum','Dream11','Upstox','Deno','Whatnot','LMArena'].includes(c.name)), 'known 404 boards are retired until re-verified')
  const keys = list.map(c => c.ats + ':' + c.token.toLowerCase())
  assert.equal(new Set(keys).size, keys.length, 'no duplicate ATS boards')
  for (const c of list) assert.ok(['greenhouse', 'lever', 'ashby'].includes(c.ats) && c.name && c.token, JSON.stringify(c))
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'jobs-feed.yml'), 'utf8')
  assert.match(wf, /cron: '17 \*\/3 \* \* \*'/)
  assert.match(wf, /node scripts\/fetch-jobs\.js/)
  assert.match(wf, /git push --force origin HEAD:refs\/heads\/jobs-feed-data/)
  assert.doesNotMatch(wf, /git push\s*$/m, 'scheduled feed data must never be pushed to main')
  assert.match(wf, /branches: \[main\]/, 'watchlist and fetcher changes refresh the data branch after merge')
  const feedJs=fs.readFileSync(path.join(ROOT,'jobs','feed.js'),'utf8')
  assert.match(feedJs,/raw\.githubusercontent\.com\/cacti23\/tracker\/jobs-feed-data\/jobs\/feed\.json/)
  assert.match(feedJs,/loadFeed\('feed\.json'\)/, 'local snapshot is the fallback until the data branch is available')
  const feedHtml=fs.readFileSync(path.join(ROOT,'jobs','feed.html'),'utf8')
  assert.match(feedHtml,/jobs-feed-data\/jobs\/feed\.xml/)
  assert.doesNotMatch(wf, /git commit -m "v\d/, 'a vNNN bot commit would break the footer-version check')
})

test('Jobs pages use the hub sidebar instead of duplicate in-page navigation', () => {
  const pages=['jobs.html','feed.html','applications.html','companies.html','inventory.html','tools.html']
  for(const page of pages)assert.doesNotMatch(fs.readFileSync(path.join(ROOT,'jobs',page),'utf8'),/class="jobs-nav"/,page)
  const hub=fs.readFileSync(path.join(ROOT,'index.html'),'utf8')
  for(const id of ['nav-jobfeed','nav-applications','nav-companies','nav-inventory','nav-jobs','nav-jobtools'])assert.match(hub,new RegExp('id="'+id+'"'))
  assert.match(fs.readFileSync(path.join(ROOT,'js','notebook','views.js'),'utf8'),/inventory:\s*\{[^\n]*jobs\/inventory\.html/)
})
test('Jobs sidebar entries restore hover titles and hide decorative icons from assistive tech', () => {
  const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8')
  const expected={
    'nav-jobfeed':'Fresh roles from company hiring systems, India-eligible first',
    'nav-applications':'Every job you saved or applied to, with follow-ups',
    'nav-companies':'Companies that hire engineers in India, with source dates',
    'nav-inventory':'All your saved company and job-board links, grouped',
    'nav-jobs':'Job boards and sources, sorted by how they check jobs',
    'nav-jobtools':'Search builder, link checker, location reader'
  }
  for(const [id,title] of Object.entries(expected)){
    const button=html.match(new RegExp('<button[^>]*id="'+id+'"[^>]*>.*?<\\/button>','s'))
    assert.ok(button,id+' exists')
    assert.ok(button[0].includes('title="'+title+'"'),id+' has its tooltip')
    assert.match(button[0],/<span class="nav-topic-icon" aria-hidden="true">/,id+' icon is decorative')
  }
})

test('Fresh feed opens in the Jobs notebook', () => {
  const { sandbox, getElement } = loadAppWithDom()
  evalIn(sandbox, "loadEmbed('jobfeed')")
  assert.equal(getElement('page-frame').getAttribute('src'), 'jobs/feed.html')
  assert.equal(evalIn(sandbox, 'document.body.dataset.hubMode'), 'jobs')
  evalIn(sandbox, "loadEmbed('inventory')")
  assert.equal(getElement('page-frame').getAttribute('src'), 'jobs/inventory.html')
})

test('the feed page lists, filters and marks new jobs', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(base + '/jobs/feed.html')
    assert.equal(await page.locator('.jobs-nav').count(), 0, 'standalone Jobs pages do not duplicate the hub sidebar')
    const now = new Date().toISOString()
    const feed = build([{ name: 'Acme', ats: 'greenhouse' }, { name: 'Beta', ats: 'lever' }, { name: 'Gamma', ats: 'ashby' }, { name: 'Down', ats: 'greenhouse' }], [{ data: GH }, { data: LEVER }, { data: ASHBY }, { error: 'HTTP 404' }], null, now)
    // Existing snapshots can contain an old roleFit value; the page must apply current exclusions.
    feed.jobs.push({ company: 'Old board', title: 'Senior Solution Engineer', location: 'Remote worldwide', url: 'https://jobs.example.com/solution', where: 'ww', roleFit: 'Software engineering', firstSeen: now, posted: now })
    // The fixtures use fixed 2026-11 dates; the page's 7-day filter would hide them once they age. Keep them fresh.
    for (const j of feed.jobs) j.posted = new Date(Date.now() - 86400000).toISOString()
    await page.route('**/jobs/feed.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(feed) }))
    await page.addInitScript(() => localStorage.setItem('jobs-feed-last-visit-v1', '2026-01-01T00:00:00Z'))
    await page.goto(base + '/jobs/feed.html')
    await page.waitForSelector('#feed tbody tr')
    assert.equal(await page.$$eval('#feed tbody tr', r => r.length), 6)
    assert.doesNotMatch(await page.textContent('#feed'), /Senior Solution Engineer/, 'stale stored roleFit must not bypass current title exclusions')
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

test('the Jobs sidebar separates company career pages from job boards', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  const at = s => html.indexOf(s)
  const order = ['Jobs · daily', 'id="nav-jobfeed"', 'id="nav-applications"', '🏢 Company career pages', 'id="nav-companies"', 'id="nav-inventory"', '📋 Job boards and tools', 'id="nav-jobs"', 'id="nav-jobtools"'].map(at)
  assert.ok(order.every(n => n > 0), 'every group and entry exists')
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'groups and entries are in the planned order')
})

test('Apply toolkit page is in the Jobs sidebar and only links to https sources', () => {
  const hub = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  assert.match(hub, /id="nav-apply"[^>]*data-args='\["apply"\]'/)
  assert.match(fs.readFileSync(path.join(ROOT, 'js', 'notebook', 'views.js'), 'utf8'), /apply:\s*\{[^\n]*jobs\/apply\.html/)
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
