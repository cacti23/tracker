'use strict'
// 15 Dec 2026 public launch review: what a stranger sees must not be Adi's own workflow.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { startServer, openBrowser, ROOT, SKIP } = require('./prod-server')
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8')

// The ⚡ Drill button copies a prompt. Only Adi's signed-in browser gets the steps that
// use his private repo; a visitor's prompt keeps its revision list in the AI chat itself.
async function copiedPrompts(owner) {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
    if (owner) await context.addInitScript(() => localStorage.setItem('tracker-sync-login', 'cacti23'))
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/sysdesign/system-design.html')
    const out = []
    for (const label of ['⚡ Drill this card']) {
      await page.locator('button.quiz-btn', { hasText: label }).first().click()
      out.push(await page.evaluate(() => navigator.clipboard.readText()))
    }
    assert.deepEqual(errors, [])
    return out
  } finally { await browser.close(); server.close() }
}

test('a visitor\'s copied drill prompt never mention the private repo', { skip: SKIP }, async () => {
  for (const text of await copiedPrompts(false)) {
    assert.ok(text.length > 5000)
    assert.doesNotMatch(text, /sd-quiz-private|Build system design notes|\$\{/)
    assert.match(text, /REVISION BANK\n- Keep a running revision list in this chat/)
  }
})

test('the owner still gets the private-repo prompts', { skip: SKIP }, async () => {
  const [drill] = await copiedPrompts(true)
  assert.match(drill, /PICK THE FLOW FIRST/)
  assert.match(drill, /sd-quiz-private\/sd-drill-bank\.md/)
})

test('a design-problem lesson (topic Designs) gets the article pointer, a concept lesson gets the drill', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
    const page = await context.newPage()
    await page.goto(base + '/sysdesign/system-design.html')
    const copyFor = async id => {
      // The card may be filtered out of the current view, so click through the DOM
      await page.evaluate(i => [...document.querySelectorAll('#' + i + ' button.quiz-btn')].find(b => b.textContent === '⚡ Drill this card').click(), id)
      await page.waitForTimeout(200)
      return page.evaluate(() => navigator.clipboard.readText())
    }
    const design = await copyFor('sd-bitly-setup')
    assert.match(design, /go to the article in practice/)
    assert.doesNotMatch(design, /Designs|walkthrough|classif/i)
    assert.doesNotMatch(design, /📄 NOTES/)
    const concept = await copyFor('sd-idx-core')
    assert.doesNotMatch(concept, /go to the article in practice/)
    assert.match(concept, /📄 NOTES/)
  } finally { await browser.close(); server.close() }
})

test('the Interviews log speaks to visitors, not to its author', () => {
  const html = read('google/google-onsite-log.html')
  for (const own of ['to add<', 'Not added<', 'failed your Step', 'Target level for this prep', 'SDE2 → L3/L4']) {
    assert.ok(!html.includes(own), own)
  }
})

test('personal pages are kept out of search engines', () => {
  // The Life pages (Habits, gym) are checked in cacti23/life.
  for (const p of ['sysdesign/my-questions.html']) {
    assert.match(read(p), /<meta name="robots" content="noindex">/, p)
    assert.ok(!read('sitemap.xml').includes(p), p)
  }
  assert.ok(!fs.existsSync(path.join(ROOT, 'docs/workout-plan-review.md')))
})

test('page counts load only on the live site, top window, same origin', () => {
  const js = read('js/analytics.js')
  assert.match(js, /\.vercel\\\.app\$/)
  assert.match(js, /window\.top !== window/)
  assert.match(js, /'\/_vercel\/insights\/script\.js'/)
  assert.match(read('sw.js'), /startsWith\('\/_vercel\/'\)\) return/)
  assert.match(read('index.html'), /<script src="js\/analytics\.js" defer><\/script>/)
})

// The focus timer used to copy another product's look (red screen, "Time to focus!", START).
// It now uses the hub's tokens and its own words, and follows the hub's light/dark choice.
test('the focus timer uses the hub look and its own words', () => {
  const css = read('apps/focus.css'), html = read('apps/focus.html'), js = read('apps/focus.js')
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b/i, 'colours come from hub tokens only')
  for (const own of ['Time to focus!', "'START'", 'Pomodoro<', 'Finish At', 'pomofocus']) {
    assert.ok(!(html + js).includes(own), own)
  }
  assert.match(js, /localStorage\.getItem\('dsa-theme'\)/)
  assert.match(html, /class="cycle-hint"/)
  assert.match(html, /<nav class="hub-bar"/)
})
