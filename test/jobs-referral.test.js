'use strict'
// 🤝 Referral button (Adi, 2026-12-23): Feed, Today and Applications rows open a LinkedIn people
// search for the company in India, copy a short note with the job link, and record the ask so Today
// shows a follow-up FOLLOW_DAYS later. Adi sends the messages himself; nothing reads LinkedIn.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { build } = require('../scripts/fetch-jobs')
const { startServer, openBrowser, SKIP } = require('./prod-server')

const ROOT = path.join(__dirname, '..')

function loadReferral() {
  const sandbox = { window: {}, localStorage: { getItem: () => null, setItem() {} }, document: {}, navigator: {} }
  vm.createContext(sandbox)
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'dates.js'), 'utf8'), sandbox)
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'jobs', 'referral.js'), 'utf8'), sandbox)
  return sandbox.window.JobReferral
}

test('the search link is a LinkedIn people search for the company, limited to India', () => {
  const R = loadReferral()
  const u = new URL(R.searchUrl('Razorpay'))
  assert.equal(u.origin + u.pathname, 'https://www.linkedin.com/search/results/people/')
  assert.equal(u.searchParams.get('keywords'), 'Razorpay software engineer')
  assert.equal(u.searchParams.get('geoUrn'), '["102713980"]')
})

test('the note names the role, the company and the job link, and fits a LinkedIn connection note', () => {
  const R = loadReferral()
  const n = R.note({ company: 'Razorpay', title: 'Backend Engineer II', url: 'https://jobs.lever.co/razorpay/0c3b7f1e-1234-4abc-9def-0123456789ab' })
  assert.match(n, /Backend Engineer II role at Razorpay: https:\/\/jobs\.lever\.co\/razorpay\//)
  assert.match(n, /refer/)
  assert.ok(n.length <= 300, 'LinkedIn connection notes allow 300 characters; got ' + n.length)
})

test('asking records the referral: a new role is saved as asked with a 3-day follow-up', () => {
  const R = loadReferral()
  const all = {}
  const id = R.record(all, null, { company: 'Acme', role: 'Backend Engineer', url: 'https://x/1', where: 'on', found: 'Tracker fresh feed' }, '2026-12-30', '2026-12-30T05:00:00.000Z')
  assert.equal(all[id].status, R.STATUS)
  assert.equal(all[id].referralAsked, '2026-12-30')
  assert.equal(all[id].followUp, '2027-01-02', 'three calendar days later, across the year end')
  assert.deepEqual(JSON.parse(JSON.stringify(all[id].history)), [{ status: R.STATUS, at: '2026-12-30T05:00:00.000Z' }])
  assert.equal(all[id].found, 'Tracker fresh feed')
})

test('asking on a saved role moves it to Referral asked; an applied role keeps its status', () => {
  const R = loadReferral()
  const all = {
    s: { added: '2026-12-20T00:00:00Z', company: 'Acme', role: 'SDE2', url: 'https://x/s', status: '🔖 Saved' },
    a: { added: '2026-12-20T00:00:00Z', company: 'Beta', role: 'SDE3', url: 'https://x/a', status: '📨 Applied', followUp: '2026-12-24' }
  }
  // Found by its job link, as the feed does, not by id.
  assert.equal(R.record(all, null, { company: 'Acme', role: 'SDE2', url: 'https://x/s' }, '2026-12-23', '2026-12-23T05:00:00Z'), 's')
  assert.equal(Object.keys(all).length, 2, 'no duplicate record')
  assert.equal(all.s.status, R.STATUS)
  assert.deepEqual(JSON.parse(JSON.stringify(all.s.history.map(h => h.status))), ['🔖 Saved', R.STATUS])
  assert.equal(all.s.followUp, '2026-12-26')
  R.record(all, 'a', { company: 'Beta', role: 'SDE3', url: 'https://x/a' }, '2026-12-23', '2026-12-23T05:00:00Z')
  assert.equal(all.a.status, '📨 Applied')
  assert.equal(all.a.referralAsked, '2026-12-23')
  assert.equal(all.a.followUp, '2026-12-24', 'a sooner follow-up already set stays')
})

test('the three pages load referral.js before their own script, and Applications lists the new status', () => {
  for (const [page, own] of [['feed.html', 'feed.js'], ['today.html', 'today.js'], ['applications.html', 'applications.js']]) {
    const html = fs.readFileSync(path.join(ROOT, 'jobs', page), 'utf8')
    assert.ok(html.indexOf('<script src="referral.js">') > 0 && html.indexOf('<script src="referral.js">') < html.indexOf('<script src="' + own + '">'), page)
  }
  assert.match(fs.readFileSync(path.join(ROOT, 'jobs', 'applications.js'), 'utf8'), /'🔖 Saved','🤝 Referral asked','📨 Applied'/)
})

test('🤝 Refer in the feed opens the search, copies the note, and Today shows the follow-up', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  await context.addInitScript(() => {
    localStorage.setItem('tracker-sync-token', 'test-token'); localStorage.setItem('tracker-sync-login', 'cacti23')
    window.__opened = []
    window.open = (u) => { window.__opened.push(u); return null }
    window.__copied = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__copied.push(t); return Promise.resolve() } } })
  })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const now = new Date().toISOString()
    const gh = { jobs: [{ title: 'Senior Backend Engineer', location: { name: 'Bangalore, India' }, absolute_url: 'https://boards.greenhouse.io/acme/jobs/1', first_published: now }] }
    const feed = build([{ name: 'Acme', ats: 'greenhouse' }], [{ data: gh }], null, now)
    await context.route('**/jobs/feed.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(feed) }))
    await page.goto(base + '/jobs/feed.html')
    await page.waitForSelector('#feed tbody tr button.refer-job')
    await page.click('#feed tbody tr button.refer-job')
    await page.waitForSelector('#referral-toast')
    assert.match(await page.textContent('#referral-toast'), /note is copied/)
    const opened = await page.evaluate(() => window.__opened)
    assert.equal(opened.length, 1)
    assert.match(opened[0], /^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=Acme%20software%20engineer/)
    assert.match((await page.evaluate(() => window.__copied))[0], /Senior Backend Engineer role at Acme: https:\/\/boards\.greenhouse\.io\/acme\/jobs\/1/)
    assert.match(await page.textContent('#feed tbody tr'), /🤝 Asked/, 'the row shows the ask instead of the button')
    const apps = await page.evaluate(() => JSON.parse(localStorage.getItem('jobs-applications-v1')))
    const rec = Object.values(apps)[0]
    assert.equal(rec.status, '🤝 Referral asked')

    // Three days later the follow-up is due: pretend that day has come.
    await page.evaluate(() => {
      const all = JSON.parse(localStorage.getItem('jobs-applications-v1'))
      for (const r of Object.values(all)) r.followUp = LocalDate.key()
      localStorage.setItem('jobs-applications-v1', JSON.stringify(all))
    })
    await page.goto(base + '/jobs/today.html')
    await page.waitForSelector('#t-follow-body li')
    assert.match(await page.textContent('#t-follow-body'), /Acme.*Follow up on the referral you asked for/)

    await page.goto(base + '/jobs/applications.html')
    assert.equal(await page.locator('#rows select').inputValue(), '🤝 Referral asked')
    assert.deepEqual(errors, [])
  } finally { await browser.close(); server.close() }
})
