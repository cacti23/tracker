'use strict'
// 💯 Drill in a real browser (Adi, 2026-12-23: the % ring overlapped topic cards in places). The page
// loads made-up question files through a stubbed GitHub API, never real questions. Checks that the ring
// touches nothing else on any card, at phone, tablet and desktop widths in both themes, with short and
// long topic names; that the mixed card comes first; and that ⏭ Skip moves a question to the back.
// Skipped (not failed) when Playwright isn't installed.
//
// Run with: node --test test/drill-layout.test.js

const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const http = require('http')
const path = require('path')

const ROOT = path.join(__dirname, '..')

let chromium = null
try { chromium = require('playwright').chromium } catch (e) {}

let server, base, browser, skipReason = null

// Short (Kafka, Caching) and long (Review: Ad Click Aggregator) lesson names from the page's flow.
const SECS = ['net-request', 'caching', 'hashing-cap', 'bitly-patterns', 'ad-click-aggregator', 'kafka']
function file(sec, n) {
  const L = ['# 🗃️ Question bank · XX · `sd-' + sec + '`', '', '## 🟢 Recall']
  for (let i = 1; i <= n; i++) {
    const g = ['✅', '⚠️', '🔧', '–'][i % 4]
    L.push('### XX-Q' + String(i).padStart(3, '0') + (g === '⚠️' || g === '🔧' ? ' · 🔁 redo' : '') + (i % 5 ? '' : ' · ⭐ core'))
    L.push('📅 First asked: 2026-12-01 · Drill 1 · Recall ' + i + ' · concept XX-C01')
    L.push('📊 Grade: ' + g + ' · Times asked: ' + (g === '–' ? 0 : 2) + ' · Last practised: 2026-12-10')
    L.push('❓ **Made-up question ' + sec + ' ' + i + '?**', '', '<details><summary>✅ Answer</summary>', '', 'Made-up answer.', '', '</details>', '', '---')
  }
  // Kafka also has two chains (3 steps, then 2), the same number reused as in the merged 100 Drill.
  if (sec === 'kafka') [[101, 1], [102, 2], [103, 3], [111, 1], [112, 2]].forEach(([id, step]) => {
    L.push('### XX-Q' + id, '📅 First asked: 2026-12-01 · Drill 0 · Chain 1·' + step + ' · concept –', '📊 Grade: – · Times asked: 0 · Last practised: 2026-12-01',
      '❓ **Made-up chain ' + id + ' step ' + step + (step === 1 ? ': the scene ' + id : '') + '**', '', '<details><summary>✅ Answer</summary>', '', 'Made-up answer.', '', '</details>', '', '---')
  })
  return L.join('\n')
}

before(async () => {
  if (!chromium) { skipReason = 'playwright not installed'; return }
  try { browser = await chromium.launch() } catch (e) { skipReason = 'chromium unavailable: ' + e.message.split('\n')[0]; return }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }
  server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname))
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' })
    fs.createReadStream(f).pipe(res)
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (browser) await browser.close()
  if (server) await new Promise(r => server.close(r))
})

async function open(width, theme) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 900 } })
  await ctx.route(url => !url.href.startsWith(base), (r) => {
    const u = r.request().url()
    if (/\/contents\/drills\/questions$/.test(u)) return r.fulfill({ json: SECS.map(s => ({ type: 'file', name: s + '.md' })) })
    const m = /\/questions\/([\w-]+)\.md$/.exec(u)
    if (m && r.request().method() === 'GET') return r.fulfill({ body: file(m[1], 12) })
    return r.abort()
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(t => {
    localStorage.setItem('tracker-sync-token', 'ghu_test'); localStorage.setItem('tracker-sync-login', 'cacti23'); localStorage.setItem('dsa-theme', t)
  }, theme)
  await page.goto(base + '/sysdesign/my-questions.html')
  await page.waitForSelector('.topic')
  if (process.env.DRILL_SHOTS) await page.screenshot({ path: path.join(process.env.DRILL_SHOTS, `cards-${width}-${theme}.png`) })
  return { ctx, page, errors }
}

test('the mastery ring never overlaps the title, numbers or buttons on any topic card', async (t) => {
  if (skipReason) return t.skip(skipReason)
  for (const width of [390, 820, 1280]) {
    for (const theme of ['dark', 'light']) {
      const { ctx, page, errors } = await open(width, theme)
      const res = await page.evaluate(() => {
        const box = e => e.getBoundingClientRect()
        const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5
        const bad = [], cards = [...document.querySelectorAll('.topic')]
        cards.forEach(c => {
          const ring = box(c.querySelector('.ring')), card = box(c)
          if (ring.right > card.right || ring.top < card.top) bad.push(c.dataset.sec + ': ring outside card')
          c.querySelectorAll('.t-tag, h2, .t-nums span, .t-last, .t-act button').forEach(e => { if (hit(ring, box(e))) bad.push(c.dataset.sec + ': ' + e.textContent.trim()) })
        })
        return { bad, n: cards.length }
      })
      assert.equal(res.n, SECS.length + 1, 'one card per topic plus the mixed card')
      assert.deepEqual(res.bad, [], `overlaps at ${width}px ${theme}`)
      assert.deepEqual(errors, [])
      await ctx.close()
    }
  }
})

test('the mixed card comes first; ⏭ Skip sends the question to the back of the set ungraded', async (t) => {
  if (skipReason) return t.skip(skipReason)
  const { ctx, page, errors } = await open(1280, 'dark')
  assert.equal(await page.locator('.topic').first().getAttribute('data-sec'), 'all')
  await page.locator('.topic[data-sec="kafka"] [data-t="smart"]').click()
  await page.waitForSelector('.s-card')
  const first = await page.locator('.s-card .q-body').innerText()
  assert.match(await page.locator('.s-top').innerText(), /Question 1 of 10 · Kafka · XX-Q/)
  await page.keyboard.press('s')
  assert.notEqual(await page.locator('.s-card .q-body').innerText(), first, 'S shows the next question')
  assert.match(await page.locator('.s-top').innerText(), /Question 1 of 10/, 'a skip is not an answer')
  await page.locator('[data-s="reveal"]').click()
  assert.equal(await page.locator('.grade-row kbd').count(), 3, 'grade buttons show their 1/2/3 keys')
  if (process.env.DRILL_SHOTS) await page.screenshot({ path: path.join(process.env.DRILL_SHOTS, 'test-answer.png') })
  // Answer the rest: the skipped question is the last one asked.
  for (let i = 0; i < 9; i++) {
    if (i) await page.locator('[data-s="reveal"]').click()
    await page.keyboard.press('1')
  }
  assert.equal(await page.locator('.s-card .q-body').innerText(), first)
  assert.equal(await page.locator('[data-s="skip"]').count(), 0, 'no skip on the last question')
  const graded = JSON.parse(await page.evaluate(() => localStorage.getItem('sd-quiz-practice-v1')))
  assert.equal(Object.keys(graded).length, 9, 'the skipped question has no grade yet')
  assert.deepEqual(errors, [])
  await ctx.close()
})

// Adi, 2026-12-23: "when I reload it or hard reload it ... it should not be removed".
test('a reload keeps the test on the same question, and the list with its filters', async (t) => {
  if (skipReason) return t.skip(skipReason)
  const { ctx, page, errors } = await open(1280, 'dark')
  await page.locator('.topic[data-sec="kafka"] [data-t="smart"]').click()
  await page.waitForSelector('.s-card')
  await page.locator('[data-s="reveal"]').click()
  await page.keyboard.press('1')   // question 1 graded, on to question 2
  await page.locator('[data-s="reveal"]').click()
  const q2 = await page.locator('.s-card .q-body').innerText()
  const back = async (label) => {
    await page.waitForSelector('.s-card')
    assert.match(await page.locator('.s-top').innerText(), /Question 2 of 10 · Kafka/, label)
    assert.equal(await page.locator('.s-card .q-body').innerText(), q2, label)
    assert.equal(await page.locator('.grade-row').count(), 1, label + ': the answer stays revealed')
  }
  await page.reload(); await back('reload')
  // A hard reload, or a new tab, has no cached copy of the questions: the page loads them again first.
  await page.evaluate(() => sessionStorage.clear())
  await page.reload(); await back('reload without the tab cache')
  // Finish the test and the summary survives a reload too.
  for (let i = 1; i < 10; i++) {
    if (i > 1) await page.locator('[data-s="reveal"]').click()
    await page.keyboard.press('3')
  }
  await page.waitForSelector('.summary')
  await page.reload(); await page.waitForSelector('.summary')
  assert.match(await page.locator('.summary .big').innerText(), /1 \/ 10 got it/)
  // The list: section, pile and search come back (⭐ core is fixed in the files, so the count is too).
  await page.locator('[data-s="end"]').click()
  await page.locator('.topic[data-sec="kafka"] [data-t="browse"]').click()
  await page.locator('#mq-pile [data-v="core"]').click()
  await page.fill('#mq-search', 'kafka 1')
  const count = await page.locator('#mq-count').innerText()
  await page.reload(); await page.waitForSelector('#mq-list .q')
  assert.equal(await page.locator('#mq-tools').isVisible(), true, 'still on the list')
  assert.equal(await page.inputValue('#mq-search'), 'kafka 1')
  assert.equal(await page.locator('#mq-pile [aria-pressed="true"]').getAttribute('data-v'), 'core')
  assert.equal(await page.locator('#mq-count').innerText(), count)
  assert.deepEqual(errors, [])
  await ctx.close()
})

// Adi, 2026-12-23: chain questions lean on the steps around them, so a set never serves one alone and
// 🔗 Chains runs a whole chain in order, with step 1's scene one tap away.
// Adi, 2026-12-31: a test may bring chains, but each one whole and in story order (it used to leave them out).
test('a set of 20 brings each chain whole, in order; 🔗 Chains runs one chain in order, then the next', async (t) => {
  if (skipReason) return t.skip(skipReason)
  const { ctx, page, errors } = await open(1280, 'dark')
  await page.locator('#mq-tsize [data-v="20"]').click()
  await page.locator('.topic[data-sec="kafka"] [data-t="smart"]').click()
  await page.waitForSelector('.s-card')
  assert.match(await page.locator('.s-top').innerText(), /Question 1 of 17 · Kafka/, 'the 12 plain questions and both chains, whole')
  const seen = []
  for (let i = 0; i < 17; i++) {
    const m = /chain (\d+) step (\d)/.exec(await page.locator('.s-card > .q-body').innerText())
    if (m) {
      seen.push(m[1] + '·' + m[2])
      assert.equal(await page.locator('[data-s="skip"]').count(), 0, 'a chain step never skips')
      assert.equal(await page.locator('.setup').count(), m[2] === '1' ? 0 : 1, 'a later step can open its scene')
    }
    await page.locator('[data-s="reveal"]').click(); await page.keyboard.press('1')
  }
  const order = seen.join(' ')
  assert.ok(order === '101·1 102·2 103·3 111·1 112·2' || order === '111·1 112·2 101·1 102·2 103·3', 'each chain whole, in story order: ' + order)
  await page.waitForSelector('.summary')
  await page.locator('[data-s="end"]').click()
  const btn = page.locator('.topic[data-sec="kafka"] [data-t="chain"]')
  assert.equal(await btn.innerText(), '🔗 Chains 2')
  await btn.click()
  await page.waitForSelector('.s-card')
  const steps = []
  for (let i = 1; i <= 3; i++) {
    assert.match(await page.locator('.s-top').innerText(), new RegExp('🔗 Chain 1 · Step ' + i + ' of 3 · Kafka'))
    steps.push(await page.locator('.s-card > .q-body').innerText())
    assert.equal(await page.locator('[data-s="skip"]').count(), 0, 'a chain keeps its order')
    assert.equal(await page.locator('.setup').count(), i > 1 ? 1 : 0)
    if (i === 2) {
      await page.locator('.setup summary').click()
      assert.match(await page.locator('.setup .q-body').innerText(), /the scene 101/)
      await page.reload(); await page.waitForSelector('.s-card')
      assert.match(await page.locator('.s-top').innerText(), /🔗 Chain 1 · Step 2 of 3/, 'a reload stays in the chain')
    }
    await page.locator('[data-s="reveal"]').click(); await page.keyboard.press(i === 2 ? '3' : '1')
  }
  assert.deepEqual(steps.map(s => /step (\d)/.exec(s)[1]), ['1', '2', '3'])
  await page.waitForSelector('.summary')
  assert.equal(await page.locator('[data-s="again"]').innerText(), '🔁 Replay this chain')
  await page.locator('[data-s="new"]').click()
  assert.match(await page.locator('.s-top').innerText(), /🔗 Chain 1 · Step 1 of 2/, 'Next chain is the other chain 1')
  assert.match(await page.locator('.s-card > .q-body').innerText(), /chain 111/)
  // The list: ▶ Practise counts every question (chains come whole), 🔗 Practise a chain counts chains.
  await page.locator('[data-s="end"]').click()
  await page.locator('.topic[data-sec="kafka"] [data-t="browse"]').click()
  assert.equal(await page.locator('#mq-chain').innerText(), '🔗 Practise a chain (2)')
  await page.locator('#mq-size [data-v="50"]').click()
  assert.equal(await page.locator('#mq-start').innerText(), '▶ Practise 17')
  assert.deepEqual(errors, [])
  await ctx.close()
})
