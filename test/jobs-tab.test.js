'use strict'
// 🎯 Jobs tab (Adi, 2026-11-29): a fourth notebook for finding real jobs you can take from India.
// Only 🌍 remote worldwide, 🇮🇳 remote India and 🏢 India on-site roles; remote US/EU-only is left out.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { loadAppWithDom, evalIn, notebookSource } = require('./load-app')
// Jobs is Adi's own job hunt: only his GitHub account (cacti23) opens it (2026-12-17).
const OWNER = { 'tracker-sync-token': 'test-token', 'tracker-sync-login': 'cacti23' }
const { startServer, openBrowser, SKIP } = require('./prod-server')

const ROOT = path.join(__dirname, '..')
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
const CSS = fs.readFileSync(path.join(ROOT, 'css', 'notebook.css'), 'utf8')

function sources() {
  const sb = {}
  vm.createContext(sb)
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'jobs', 'sources.js'), 'utf8') + '\n;this.S = JOB_SOURCES; this.T = JOB_TIERS; this.W = JOB_WHERE; this.K = JOB_KINDS', sb)
  return sb
}

test('Jobs is a fourth tab, and its sidebar shows only its own pages', () => {
  assert.match(HTML, /data-mode="jobs" data-click="switchHub" data-args='\["jobs"\]'/)
  assert.match(HTML, /id="nav-companies" data-hub="jobs" data-click="loadEmbed" data-args='\["companies"\]'/)
  assert.match(HTML, /id="nav-jobtoolkit" data-hub="jobs" data-click="loadEmbed" data-args='\["jobtoolkit"\]'/)
  assert.doesNotMatch(HTML, /id="nav-inventory"|id="nav-jobs"|id="nav-jobtools"|id="nav-apply"/)
  assert.match(HTML, /id="nav-applications" data-hub="jobs" data-click="loadEmbed" data-args='\["applications"\]'/)
  assert.match(CSS, /body\[data-hub-mode="jobs"\] #sidebar \.sidebar-nav > :not\(\[data-hub="jobs"\]\)/)
  // The phone bottom bar gives each visible tab an equal column: three for a visitor, four for Adi.
  assert.match(CSS, /grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\);/, 'one column per visible tab')
})

test('the Jobs tab opens Today, and a reload restores the last Jobs page', () => {
  const { sandbox, getElement } = loadAppWithDom(OWNER)
  evalIn(sandbox, "switchHub('jobs')")
  assert.equal(evalIn(sandbox, 'document.body.dataset.hubMode'), 'jobs')
  assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/today.html')
  const again = loadAppWithDom({ ...OWNER, 'dsa-hub-mode': 'jobs', 'dsa-current-view-v1': 'applications' })
  assert.equal(again.getElement('jobs-frame').getAttribute('src'), 'jobs/applications.html')
  assert.equal(evalIn(again.sandbox, 'document.body.dataset.hubMode'), 'jobs')
})

// Adi, 2026-12-04: switching to Jobs flickered. Jobs pages share no frame with the other notebooks,
// so leaving and coming back keeps the page; a swap to another Jobs page hides the old one until the
// new one loads, instead of fading in on the old page and then jumping.
test('Jobs keeps its own frame across tabs, and hides a stale page while swapping', () => {
  const { sandbox, getElement } = loadAppWithDom(OWNER)
  evalIn(sandbox, "switchHub('jobs')")
  evalIn(sandbox, "loadEmbed('myquestions')")
  assert.equal(getElement('page-frame').getAttribute('src'), 'sysdesign/my-questions.html')
  assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/today.html', 'Jobs page untouched by SD')
  evalIn(sandbox, "switchHub('jobs')")
  assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/today.html')
  evalIn(sandbox, "loadEmbed('jobfeed')")
  assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/feed.html')
  // _swapFrame on a frame that records its classes: hidden only when it already showed a page.
  const r = JSON.parse(evalIn(sandbox, `(() => {
    const mk = src => { const c = new Set(), on = {}; return { c, on, src, getAttribute: () => src, setAttribute(k, v) { this.src = v },
      classList: { add: x => c.add(x), remove: x => c.delete(x) }, addEventListener: (e, fn) => { on[e] = fn } } }
    const first = mk(''), swap = mk('jobs/today.html')
    _swapFrame(first, 'jobs/feed.html'); _swapFrame(swap, 'jobs/feed.html')
    const during = swap.c.has('swapping'); swap.on.load()
    return JSON.stringify({ first: first.c.has('swapping'), during, after: swap.c.has('swapping') })
  })()`))
  assert.deepEqual(r, { first: false, during: true, after: false })
  assert.match(CSS, /\.embed-frame\.swapping \{ visibility: hidden; \}/)
})

test('start-up warms only the notebooks this device has opened', () => {
  const fresh = loadAppWithDom(OWNER)
  evalIn(fresh.sandbox, '_warmFrames()')
  assert.equal(fresh.getElement('sysdesign-frame')?.getAttribute('src') || null, null, 'a new visitor loads nothing extra')
  assert.equal(fresh.getElement('jobs-frame')?.getAttribute('src') || null, null)
  const used = loadAppWithDom({ ...OWNER, 'dsa-hub-mode': 'dsa', 'dsa-hub-last-view-v1': JSON.stringify({ sd: 'sysdesign', jobs: 'applications' }) })
  evalIn(used.sandbox, '_warmFrames()')
  assert.equal(used.getElement('sysdesign-frame').getAttribute('src'), 'sysdesign/system-design.html')
  assert.equal(used.getElement('jobs-frame').getAttribute('src'), 'jobs/applications.html')
})

test('legacy Jobs views redirect to the consolidated destinations', () => {
  const { sandbox, getElement } = loadAppWithDom(OWNER)
  for (const key of ['jobs','inventory','companies']) {
    evalIn(sandbox, "loadEmbed('" + key + "')")
    assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/companies.html', key)
  }
  for (const key of ['jobtools','apply','jobtoolkit']) {
    evalIn(sandbox, "loadEmbed('" + key + "')")
    assert.equal(getElement('jobs-frame').getAttribute('src'), 'jobs/toolkit.html', key)
  }
})

test('applications sync across devices, merged job by job', () => {
  const { sandbox } = loadAppWithDom(OWNER)
  assert.ok(evalIn(sandbox, 'BACKUP_KEYS').includes('jobs-applications-v1'))
  assert.match(fs.readFileSync(path.join(ROOT, 'jobs', 'applications.js'), 'utf8'), /const KEY\s*=\s*'jobs-applications-v1'/)
})

test('every source has a tier, a known place, a type and an https link, listed once', () => {
  const { S, T, W, K } = sources()
  assert.ok(S.length >= 30)
  const names = new Set()
  for (const s of S) {
    assert.ok(T[s.t], s.n + ': tier')
    assert.ok(K[s.k], s.n + ': type')
    assert.ok(s.f.length && s.f.every(x => W[x]), s.n + ': where')
    assert.match(s.u, /^https:\/\//, s.n)
    assert.ok(!names.has(s.n), s.n + ' listed twice')
    names.add(s.n)
  }
  for (const t of [1, 2, 3]) assert.ok(S.some(s => s.t === t), 'tier ' + t + ' has sources')
  assert.deepEqual(Object.keys(W).sort(), ['in', 'on', 'ww'], 'no US/EU-only place')
})

test('job pages run only their own script files (no inline scripts to pin in the CSP)', () => {
  for (const f of ['jobs.html', 'companies.html', 'feed.html', 'applications.html', 'inventory.html', 'tools.html', 'apply.html', 'today.html']) {
    const page = fs.readFileSync(path.join(ROOT, 'jobs', f), 'utf8')
    assert.doesNotMatch(page, /<script>/, f)
    assert.match(page, /class="skip-link"/, f + ' has keyboard skip navigation')
  }
})

test('Job sites filters, and My applications adds, re-statuses and deletes a job', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  // The Jobs pages open only for Adi's GitHub account (jobs/theme.js); sign this browser in as him.
  await context.addInitScript(() => { localStorage.setItem('tracker-sync-token', 'test-token'); localStorage.setItem('tracker-sync-login', 'cacti23') })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/jobs/jobs.html')
    const all = await page.$$eval('#tiers .src', a => a.length)
    await page.click('#where button[data-v="ww"]')
    const ww = await page.$$eval('#tiers .src', a => a.length)
    assert.ok(ww > 0 && ww < all, 'the worldwide filter narrows the list')
    assert.equal(await page.evaluate(() => location.hash), '#ww')
    await page.click('#kind button[data-v="alert"]')
    const expectedAlerts = sources().S.filter(s => s.k === 'alert').length
    assert.equal(await page.locator('#tiers .src').count(), expectedAlerts, 'all alert sources are listed')

    await page.goto(base + '/jobs/applications.html')
    await page.fill('#f-company', 'Acme')
    await page.fill('#f-role', 'SWE III')
    await page.click('.more-fields summary')
    await page.fill('#f-posted', '2026-11-27')
    await page.fill('#f-applied', '2026-11-28')
    await page.fill('#f-follow-up', new Date().toISOString().slice(0, 10))
    await page.fill('#f-next-action', 'Ask recruiter for feedback')
    await page.fill('#f-recruiter', 'Recruiter at Acme')
    await page.fill('#f-salary', '₹30–35 LPA')
    await page.fill('#f-resume', 'Backend v3')
    await page.fill('#f-rounds', 'R1 DSA, R2 system design')
    await page.fill('#f-notes', 'Referral from an engineer')
    await page.check('#f-checks input[value="0"]')
    await page.click('#add button[type="submit"]')
    const row = await page.$eval('#rows tr', tr => tr.textContent)
    assert.match(row, /Acme/)
    assert.match(row, /1 day/)
    assert.match(row, /1\/6/)
    assert.match(row, /Details/)
    assert.match(row, /Recruiter at Acme/)
    assert.match(row, /Ask recruiter for feedback/)
    await page.click('#summary button[data-s="followup"]')
    assert.match(await page.textContent('#rows'), /Acme/)
    await page.selectOption('#rows select', '🗣 Interviewing')
    const saved = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('jobs-applications-v1'))))
    assert.equal(saved.length, 1)
    assert.equal(saved[0].status, '🗣 Interviewing')
    assert.equal(saved[0].history.length, 2, 'status changes are timestamped')
    await page.click('#rows details summary')
    assert.match(await page.textContent('#rows'), /Status timeline/)
    await page.click('#rows button[data-del]')
    await page.click('#rows button[data-del]')
    assert.equal(await page.evaluate(() => localStorage.getItem('jobs-applications-v1')), '{}')
    assert.deepEqual(errors, [])
  } finally { await browser.close(); server.close() }
})

test('Job sites keeps a 🧰 tools card with JobHacker and the build-our-own idea (Adi, 2026-11-30)', () => {
  const page = fs.readFileSync(path.join(ROOT, 'jobs', 'jobs.html'), 'utf8')
  assert.match(page, /id="kit"[\s\S]*href="https:\/\/jobhacker\.space\/"[\s\S]*Idea for later/)
})

test('a visitor never sees Jobs: no tab, and every way in lands on DSA', () => {
  assert.match(CSS, /body:not\(\[data-signed-in-as="cacti23"\]\) \.hub-tabs button\[data-mode="jobs"\] \{ display: none; \}/)
  const visitor = loadAppWithDom()
  evalIn(visitor.sandbox, "switchHub('jobs')")
  assert.equal(evalIn(visitor.sandbox, 'document.body.dataset.hubMode'), 'dsa')
  evalIn(visitor.sandbox, "loadEmbed('applications')")
  assert.equal(evalIn(visitor.sandbox, 'document.body.dataset.hubMode'), 'dsa')
  assert.equal(visitor.getElement('jobs-frame')?.getAttribute('src') || null, null, 'no Jobs page loaded')
  const saved = loadAppWithDom({ 'dsa-hub-mode': 'jobs', 'dsa-current-view-v1': 'applications' })
  assert.equal(evalIn(saved.sandbox, 'document.body.dataset.hubMode'), 'dsa')
  // Someone else signed in with GitHub is still a visitor.
  const other = loadAppWithDom({ 'tracker-sync-token': 't', 'tracker-sync-login': 'someone-else' })
  evalIn(other.sandbox, "switchHub('jobs')")
  assert.equal(evalIn(other.sandbox, 'document.body.dataset.hubMode'), 'dsa')
})

test('the Jobs pages show a private note to visitors, and robots skip them', () => {
  const theme = fs.readFileSync(path.join(ROOT, 'jobs', 'theme.js'), 'utf8')
  assert.match(theme, /tracker-sync-login/)
  assert.match(theme, /Jobs is private/)
  assert.match(fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8'), /^Disallow: \/jobs\/$/m)
  const guide = fs.readFileSync(path.join(ROOT, 'dsa', 'how-to-use.html'), 'utf8')
  assert.match(guide, /<section id="jobs" data-owner-only hidden>/)
  assert.match(guide, /<script src="\.\.\/js\/owner\.js"><\/script>/)
})

test('jobs/theme.js runs whole for a visitor and for Adi (it hides the page only for the visitor)', () => {
  const run = (store) => {
    const ctx = {
      localStorage: { getItem: (k) => (k in store ? store[k] : null) },
      document: { documentElement: { dataset: {} }, head: { appendChild() {} }, createElement: () => ({}), addEventListener() {} },
      window: { addEventListener() {} },
    }
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'jobs', 'theme.js'), 'utf8'), ctx)
    return ctx.document.documentElement.dataset
  }
  assert.deepEqual({ ...run({}) }, { theme: 'dark', private: '' })
  assert.deepEqual({ ...run({ 'tracker-sync-token': 't', 'tracker-sync-login': 'cacti23', 'dsa-theme': 'light' }) }, { theme: 'light' })
})
