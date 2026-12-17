'use strict'
// 🧰 Jobs Phase 2 (Adi, 2026-11-29): fresh-job search links, link checker, location reader and the
// "Hires in India" company list. The checks are pure functions on window.JobTools.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { loadAppWithDom, evalIn } = require('./load-app')
const { startServer, openBrowser, SKIP } = require('./prod-server')

const ROOT = path.join(__dirname, '..')
function tools() {
  const sb = { window: {}, URL }
  vm.createContext(sb)
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'jobs', 'tools.js'), 'utf8'), sb)
  return sb.window.JobTools
}
const T = tools()

test('location reader: India, worldwide, region-locked and unclear', () => {
  const v = s => T.readLocation(s).verdict
  assert.equal(v('Remote - India'), 'in')
  assert.equal(v('Remote (US or India)'), 'in', 'India wins over another region')
  assert.equal(v('Bengaluru, Hybrid'), 'on')
  assert.equal(v('Hyderabad'), 'on')
  assert.equal(v('Remote (Anywhere)'), 'unclear', 'worldwide wording still needs India in the eligible-country list')
  assert.equal(v('Remote (Anywhere, India)'), 'in')
  assert.equal(v('Remote worldwide, India excluded'), 'no')
  assert.equal(v('Remote, anywhere except India'), 'no')
  assert.equal(v('Remote, APAC'), 'unclear', 'APAC is not proof that India is eligible')
  assert.equal(v('Remote (US)'), 'no')
  assert.equal(v('Remote - US'), 'no', 'hyphenated US locations must not be classified as worldwide leads')
  assert.equal(v('Remote (EST hours)'), 'no')
  assert.equal(v('Remote, Europe only'), 'no')
  assert.equal(v('Remote (EU)'), 'no')
  assert.equal(v('Remote'), 'unclear', 'a bare Remote is a question, not a yes')
  assert.equal(v('Remote IST hours'), 'unclear', 'a time-zone requirement does not prove India hiring eligibility')
  assert.equal(v('Remote, come join us'), 'unclear', '"us" as a word is not the US')
  assert.equal(T.readLocation('  '), null)
  // 2026-12-17: more tech cities, and states given instead of a city.
  for (const p of ['Coimbatore', 'Thiruvananthapuram, Kerala', 'Indore', 'Chandigarh', 'Mohali', 'Remote - Karnataka', 'Telangana, Hybrid']) assert.notEqual(v(p), 'unclear', p)
  assert.equal(v('Remote - Karnataka'), 'in')
})

test('link checker: hiring systems, boards, unknown sites and red flags', () => {
  const v = s => T.checkLink(s).verdict
  assert.equal(v('https://boards.greenhouse.io/acme/jobs/123'), 'ok')
  assert.equal(v('https://jobs.lever.co/acme/abc'), 'ok')
  assert.equal(v('https://acme.wd5.myworkdayjobs.com/en-US/careers/job/1'), 'ok')
  assert.equal(v('linkedin.com/jobs/view/1'), 'board')
  assert.equal(v('https://www.naukri.com/job-listings-1'), 'board')
  assert.equal(v('https://acme.com/careers'), 'check')
  assert.equal(v('https://t.me/remotejobs'), 'bad')
  assert.equal(v('https://wa.me/919999999999'), 'bad')
  assert.equal(v('https://forms.gle/abc'), 'bad')
  assert.equal(v('hr.acme@gmail.com'), 'bad')
  assert.equal(v('jobs@acme.com'), 'check')
  assert.equal(v('http://1.2.3.4/apply'), 'bad')
  assert.equal(T.checkLink(''), null)
})

test('search builder: newest-first links filtered to the chosen place and window', () => {
  const ww = T.searchLinks('Backend Engineer', 'ww', 1)
  const li = ww.find(l => l.n === 'LinkedIn').u
  assert.match(li, /keywords=Backend%20Engineer/)
  assert.match(li, /location=Worldwide/)
  assert.match(li, /f_TPR=r3600/)
  assert.match(li, /f_WT=2/)
  assert.match(ww[0].u, /tbs=qdr:h$/)
  assert.ok(!ww.some(l => /indeed|wellfound/.test(l.u)), 'India-only boards are left out for worldwide')
  const on = T.searchLinks('', 'on', 24)
  assert.match(on.find(l => l.n === 'LinkedIn').u, /keywords=software%20engineer&location=India&f_TPR=r86400&f_WT=1%2C3/)
  assert.match(on.find(l => l.n === 'Indeed India').u, /fromage=1/)
  for (const l of [...ww, ...on]) assert.match(l.u, /^https:\/\//)
})

test('Job Toolkit and Company Directory open in the Jobs notebook', () => {
  const { sandbox, getElement } = loadAppWithDom({ 'tracker-sync-token': 'test-token', 'tracker-sync-login': 'cacti23' })   // Jobs opens only for Adi
  evalIn(sandbox, "loadEmbed('jobtools')")
  assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/toolkit.html')
  assert.equal(evalIn(sandbox, 'document.body.dataset.hubMode'), 'jobs')
  evalIn(sandbox, "loadEmbed('companies')")
  assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/companies.html')
})

test('every company has an https careers link and an explicit location status, listed once', () => {
  const sb = {}
  vm.createContext(sb)
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'jobs', 'companies.js'), 'utf8') + ';this.C = JOB_COMPANIES', sb)
  const names = new Set()
  for (const c of sb.C) {
    assert.match(c.u, /^https:\/\//, c.n)
    assert.ok(['on', 'in', 'unknown'].includes(c.where), c.n)
    if (c.where === 'unknown') assert.match(c.city, /not confirmed|verify/i, c.n)
    assert.ok(!names.has(c.n), c.n + ' twice')
    names.add(c.n)
  }
})

test('the tools page answers as you type', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  // The Jobs pages open only for Adi's GitHub account (jobs/theme.js); sign this browser in as him.
  await context.addInitScript(() => { localStorage.setItem('tracker-sync-token', 'test-token'); localStorage.setItem('tracker-sync-login', 'cacti23') })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/jobs/tools.html')
    assert.ok(await page.$$eval('#sb-out .src', a => a.length) >= 3)
    await page.fill('#lr-in', 'Remote (EST hours)')
    assert.match(await page.textContent('#lr-out'), /Not open to India/)
    await page.fill('#lc-in', 'https://t.me/jobs')
    assert.match(await page.textContent('#lc-out'), /Chat app/)
    await page.goto(base + '/jobs/companies.html')
    await page.waitForFunction(() => (document.querySelector('#co-meta')?.textContent || '').includes('connected to the live job feed'))
    const connectedText = await page.textContent('#co-meta')
    const connected = Number.parseInt(connectedText, 10)
    assert.ok(Number.isFinite(connected) && connected >= 78, 'the verified ATS watchlist should remain populated as it grows')
    assert.ok(await page["$$eval"]('#co-list .src', a => a.length) >= 100)
    await page.goto(base + '/jobs/inventory.html')
    await page.waitForSelector('#inventory-list .inventory-card')
    assert.ok(await page.$$eval('#inventory-list .inventory-card', a => a.length) >= 100)
    assert.deepEqual(errors, [])
  } finally { await browser.close(); server.close() }
})
