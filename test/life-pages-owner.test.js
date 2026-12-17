'use strict'
// 🌱 Life pages (Habits, the 5-day gym split) are Adi's own: anyone not signed in as cacti23 is sent to
// the hub, even when they type the page's address. The sidebar link is hidden too (github-signin.test.js).
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const vm = require('vm')

const ROOT = path.join(__dirname, '..')
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8')
const PAGES = ['apps/habits.html', 'apps/gym-5day.html']

// Runs js/owner.js the way a page's <head> would, and reports where it sent the browser.
function run(store, attrs = { 'data-owner-page': '../index.html' }) {
  let sentTo = null
  const docEl = { style: {} }
  const sandbox = {
    localStorage: { getItem: k => (k in store ? store[k] : null) },
    location: { replace: u => { sentTo = u } },
    document: {
      readyState: 'loading', documentElement: docEl, addEventListener() {}, querySelectorAll: () => [],
      currentScript: attrs && { hasAttribute: a => a in attrs, getAttribute: a => attrs[a] },
    },
  }
  sandbox.window = sandbox
  vm.runInNewContext(read('js/owner.js'), sandbox)
  return { sentTo, hidden: docEl.style.visibility === 'hidden' }
}

test('each Life page loads the owner check in <head>, before anything draws', () => {
  for (const p of PAGES) {
    const html = read(p)
    const head = html.slice(0, html.indexOf('</head>'))
    assert.match(head, /<script src="\.\.\/js\/owner\.js" data-owner-page="\.\.\/index\.html"><\/script>/, p)
    assert.ok(head.indexOf('owner.js') < head.indexOf('<link rel="stylesheet"'), p + ': runs before the styles load')
  }
})

test('not signed in: sent to the hub, page hidden', () => {
  assert.deepEqual(run({}), { sentTo: '../index.html', hidden: true })
})

test('signed in as someone else: sent to the hub', () => {
  assert.equal(run({ 'tracker-sync-token': 't', 'tracker-sync-login': 'someone' }).sentTo, '../index.html')
})

test('a login left behind without a token does not count', () => {
  assert.equal(run({ 'tracker-sync-login': 'cacti23' }).sentTo, '../index.html')
})

test('signed in as cacti23: the page opens', () => {
  assert.deepEqual(run({ 'tracker-sync-token': 't', 'tracker-sync-login': 'cacti23' }), { sentTo: null, hidden: false })
})

test('owner.js without data-owner-page (Guide page) never redirects', () => {
  assert.equal(run({}, {}).sentTo, null)
  assert.equal(run({}, null).sentTo, null)
})

test('the Habits app works offline with the check cached', () => {
  assert.match(read('apps/habits-sw.js'), /'\.\.\/js\/owner\.js'/)
})
