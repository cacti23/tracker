const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const vm = require('vm')

// Both service workers run on one origin and share one CacheStorage, so each must
// clean up only its own old caches, never the other app's offline copy.
async function activate(file, existing) {
  const handlers = {}
  const deleted = []
  const self = {
    addEventListener: (t, fn) => { handlers[t] = fn },
    skipWaiting() {},
    clients: { claim() {} },
  }
  const caches = {
    keys: async () => existing.slice(),
    delete: async (k) => { deleted.push(k); return true },
  }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { self, caches })
  let done
  handlers.activate({ waitUntil: (p) => { done = p } })
  await done
  return deleted.sort()
}

const ALL = ['tracker-cache-v0', 'tracker-cache-v1', 'habits-cache-v4', 'habits-cache-v5', 'habits-cache-v6', 'someone-else']


test('offline app shells precache the self-hosted font CSS and font files', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8')
  const habits = fs.readFileSync(path.join(__dirname, '..', 'apps', 'habits-sw.js'), 'utf8')
  for (const asset of [
    'css/fonts.css',
    'fonts/AtkinsonHyperlegible-Regular.woff2',
    'fonts/AtkinsonHyperlegible-Bold.woff2',
    'fonts/AtkinsonHyperlegible-Italic.woff2',
    'fonts/AtkinsonHyperlegible-BoldItalic.woff2',
  ]) assert.ok(main.includes(asset), asset)
  for (const asset of [
    '../css/fonts.css',
    '../fonts/AtkinsonHyperlegible-Regular.woff2',
    '../fonts/AtkinsonHyperlegible-Bold.woff2',
    '../fonts/AtkinsonHyperlegible-Italic.woff2',
    '../fonts/AtkinsonHyperlegible-BoldItalic.woff2',
  ]) assert.ok(habits.includes(asset), asset)
})

test('main service worker keeps the habits cache', async () => {
  const deleted = await activate('sw.js', ALL)
  assert.deepStrictEqual(deleted, ['tracker-cache-v0'])
})

test('habits service worker keeps the main app cache', async () => {
  const deleted = await activate('apps/habits-sw.js', ALL)
  assert.deepStrictEqual(deleted, ['habits-cache-v4', 'habits-cache-v5'])
})

// Engineering audit 2026-11-25. The first visit to the site root "/" happens before the
// service worker controls the page, so only the precached "index.html" is in the cache, not
// "/". Opening "/" offline after that first visit then failed (net::ERR_FAILED) instead of
// showing the app. A navigation to a folder URL must fall back to that folder's index.html.
function offlineFetch(file, url, cachedUrls) {
  const handlers = {}
  const self = { addEventListener: (t, fn) => { handlers[t] = fn }, skipWaiting() {}, clients: { claim() {} } }
  const caches = {
    match: async (req) => (cachedUrls.includes(typeof req === 'string' ? req : req.url) ? 'CACHED ' + (typeof req === 'string' ? req : req.url) : undefined),
    open: async () => ({ put: async () => {} }),
  }
  const fetch = () => Promise.reject(new TypeError('offline'))
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { self, caches, fetch, URL, setTimeout: () => {} })
  let out
  handlers.fetch({ request: { method: 'GET', mode: 'navigate', url }, respondWith: (p) => { out = p } })
  return out
}

test('offline, the site root opens the cached index.html', async () => {
  assert.strictEqual(await offlineFetch('sw.js', 'https://t.example/', ['https://t.example/index.html']), 'CACHED https://t.example/index.html')
})

test('offline, a cached page still opens itself, and an uncached page is not swapped for the notebook', async () => {
  assert.strictEqual(await offlineFetch('sw.js', 'https://t.example/index.html', ['https://t.example/index.html']), 'CACHED https://t.example/index.html')
  assert.strictEqual(await offlineFetch('sw.js', 'https://t.example/apps/gym-5day.html', ['https://t.example/index.html']), undefined)
})

// Pokémon sprites showed as ⚪ in production: the habits worker re-fetched them itself, and a
// worker's fetch is checked against connect-src, which doesn't list the sprite hosts.
// Requests to other sites must go straight to the browser (no respondWith).
test('habits service worker leaves other sites\' requests alone', () => {
  const handlers = {}
  const self = { addEventListener: (t, fn) => { handlers[t] = fn }, skipWaiting() {}, clients: { claim() {} }, location: { origin: 'https://tracker.example' } }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'apps/habits-sw.js'), 'utf8'), { self, caches: { match: async () => undefined }, fetch: async () => ({}), URL })
  const handled = (url) => {
    let used = false
    handlers.fetch({ request: { method: 'GET', url, mode: 'no-cors' }, respondWith() { used = true } })
    return used
  }
  assert.strictEqual(handled('https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/4.png'), false)
  assert.strictEqual(handled('https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/4.png'), false)
  assert.strictEqual(handled('https://tracker.example/icons/icon-192.png'), true)
})

// Tabs were slow (2026-12-07): every page and script waited a full trip to the server first.
// A cached page or script now opens at once, and the network answer refreshes the cache for next time.
test('a cached page opens at once from the cache while the network refreshes it', async () => {
  const handlers = {}
  const self = { addEventListener: (t, fn) => { handlers[t] = fn }, skipWaiting() {}, clients: { claim() {} } }
  const put = []
  let answer
  const caches = { match: async (r) => 'CACHED ' + r.url, open: async () => ({ put: async (r) => { put.push(r.url) } }) }
  const fetch = () => new Promise((res) => { answer = res })
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), { self, caches, fetch, URL })
  let out
  const request = { method: 'GET', mode: 'navigate', url: 'https://t.example/jobs/applications.html' }
  handlers.fetch({ request, respondWith: (p) => { out = p }, waitUntil() {} })
  assert.strictEqual(await out, 'CACHED https://t.example/jobs/applications.html')
  answer({ status: 200, clone: () => ({}) })
  await new Promise((r) => setImmediate(r))
  assert.deepStrictEqual(put, ['https://t.example/jobs/applications.html'])
})

// Audit 2026-12-16: data files (jobs/feed.json...) were answered from the cache first, so the Jobs
// pages showed the feed from the last visit, then stored "last visit = now", and jobs that arrived
// in between never got a 🆕 badge. Data JSON now comes from the network, with the cache only offline.
function jsonFetch(fetchImpl, cached) {
  const handlers = {}
  const self = { addEventListener: (t, fn) => { handlers[t] = fn }, skipWaiting() {}, clients: { claim() {} } }
  const caches = { match: async (r) => (cached ? 'CACHED ' + (r.url || r) : undefined), open: async () => ({ put: async () => {} }) }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), { self, caches, fetch: fetchImpl, URL })
  let out
  handlers.fetch({ request: { method: 'GET', mode: 'cors', url: 'https://t.example/jobs/feed.json' }, respondWith: (p) => { out = p }, waitUntil() {} })
  return out
}

test('data JSON comes from the network even when a cached copy exists', async () => {
  const fresh = { status: 200, clone: () => ({}), body: 'FRESH' }
  const got = await jsonFetch(async () => fresh, true)
  assert.strictEqual(got, fresh)
})

test('offline, data JSON falls back to the cached copy', async () => {
  const got = await jsonFetch(() => Promise.reject(new TypeError('offline')), true)
  assert.strictEqual(got, 'CACHED https://t.example/jobs/feed.json')
})
