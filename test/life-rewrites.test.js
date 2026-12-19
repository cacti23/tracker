'use strict'
// The 🌱 Life pages (Habits, the 5-day split) moved to the private repo cacti23/life on 2026-12-18, so
// this repo can be public. vercel.json rewrites their old /apps/ addresses to that Vercel project. A
// rewrite (not a redirect) keeps the browser on this site, so the pages keep this origin: the same
// sign-in, sync token, saved data and shared ../js, ../css, ../fonts and ../icons files.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))
const LIFE = [
  'apps/habits.html', 'apps/habits-app.js', 'apps/habits-sw.js', 'apps/habits-manifest.json',
  'apps/gym-5day.html', 'apps/gym-5day-app.js',
  'apps/study-plan.html', 'apps/study-plan-app.js',
]
// The gym plan is Adi's own, so the Life project serves it from a function that answers only his
// GitHub token (cacti23/life api/gym-plan.js); the gym page fetches it here on the same origin.
// The 30-day study plan works the same way (cacti23/life api/study-plan.js, Adi 2026-12-19).
const LIFE_API = ['api/gym-plan', 'api/study-plan']

test('every Life file is rewritten, path for path, to one Life host', () => {
  const rewrites = vercel.rewrites || []
  const hosts = new Set()
  for (const f of [...LIFE, ...LIFE_API]) {
    const r = rewrites.find((x) => x.source === '/' + f)
    assert.ok(r, `no rewrite for /${f}`)
    const u = new URL(r.destination)
    assert.equal(u.protocol, 'https:')
    assert.equal(u.pathname, '/' + f, `/${f} must keep its path`)
    assert.equal(u.search + u.hash, '')
    hosts.add(u.host)
  }
  assert.equal(hosts.size, 1, 'all Life files come from one project')
  assert.equal(rewrites.length, LIFE.length + LIFE_API.length, 'no other rewrites')
})

test('the Life files are gone from this repo, so the rewrites apply (a file on disk wins over a rewrite)', () => {
  for (const f of LIFE) assert.ok(!fs.existsSync(path.join(ROOT, f)), f + ' must not be in this repo')
  for (const f of LIFE_API) assert.ok(!fs.existsSync(path.join(ROOT, f + '.js')), f + '.js must not be in this repo')
})

test('the Life pages are not redirects, so the browser stays on this site', () => {
  for (const r of vercel.redirects || []) assert.ok(!LIFE.some((f) => r.source === '/' + f), r.source)
})

test('the sidebar still links to both Life pages at their old addresses', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  assert.match(html, /<a href="apps\/habits\.html"/)
  assert.match(html, /<a href="apps\/gym-5day\.html"/)
})

test('DataSync.token renews a token about to run out before handing it over', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'sync.js'), 'utf8')
  assert.match(src, /token: function \(\) \{\s*return \(needsRenew\(\) \? renewToken\(\) : Promise\.resolve\(true\)\)\.then\(function \(\) \{ return getToken\(\); \}\);/)
})
