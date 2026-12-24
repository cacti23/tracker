'use strict'
// 🖍️ Margin Notes for real: Chromium with margin-notes/ loaded on a test article.
// Adi (2026-12-24): the 📝 sat on top of the next word, a plain highlight felt like it made a note,
// notes should show on the left, more colours, the page jumped when the side panel opened, and
// notes went blank after going to another page and back.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { startServer, ROOT, SKIP } = require('./prod-server')

async function until(check, what) {
  for (let i = 0; i < 100; i++) { if (await check()) return; await new Promise(r => setTimeout(r, 100)) }
  assert.fail('timed out waiting for ' + what)
}

// A copy of margin-notes/ that treats the local test server as the tracker.
function copyFor(origin) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'margin-notes-'))
  fs.cpSync(path.join(ROOT, 'margin-notes'), dir, { recursive: true })
  const common = path.join(dir, 'src', 'common.js')
  const src = fs.readFileSync(common, 'utf8')
  assert.ok(src.includes('"https://tracker-roan-nine.vercel.app"'))
  fs.writeFileSync(common, src.replace('"https://tracker-roan-nine.vercel.app"', JSON.stringify(origin)))
  return dir
}

async function launch(asTracker) {
  const { chromium } = require('playwright')
  const { server, base } = await startServer()
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'margin-notes-profile-'))
  const ext = asTracker ? copyFor(base) : path.join(ROOT, 'margin-notes')
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 },
    args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext],
  })
  const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
  const close = async () => {
    await context.close(); server.close(); fs.rmSync(profile, { recursive: true, force: true })
    if (asTracker) fs.rmSync(ext, { recursive: true, force: true })
  }
  return { context, sw, base, close }
}

// A saved highlight, as the extension stores it, on the paragraph with this id.
async function seed(sw, url, anns) {
  await sw.evaluate(([key, anns]) => chrome.storage.local.set({ ['page:' + key]: { url: key, title: 'Margin test article', anns, updated: Date.now() } }), [url, anns])
}
function ann(id, exact, note, color = 'yellow') {
  return { id, color, note, exact, prefix: '', suffix: '', start: 0, created: 1, updated: 1 }
}
const ui = (page, sel) => page.locator('margin-notes-ui ' + sel)

test('the bar has 8 colours, a plain highlight makes no note, and its menu has no note box until asked', { skip: SKIP, timeout: 90000 }, async () => {
  const { context, base, close } = await launch()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/test/fixtures/margin-article.html')
    await page.waitForTimeout(300)
    await page.evaluate(() => {
      const t = document.getElementById('p2').firstChild
      const r = document.createRange(); r.setStart(t, 0); r.setEnd(t, 13)
      getSelection().removeAllRanges(); getSelection().addRange(r)
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    })
    await until(() => ui(page, '.bar').isVisible(), 'the colour bar')
    assert.equal(await ui(page, '.bar .dot').count(), 8)
    await ui(page, '.bar .dot.purple').click()
    await page.waitForTimeout(300)
    assert.equal(await ui(page, '.card, .marker').count(), 0, 'a plain highlight shows nothing in the margin')

    // Clicking the highlight opens colours, copy and delete, with "Add note" instead of a note box.
    const box = await page.evaluate(() => {
      const t = document.getElementById('p2').firstChild
      const r = document.createRange(); r.setStart(t, 2); r.setEnd(t, 3)
      const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
    })
    await page.mouse.click(box.x, box.y)
    await until(() => ui(page, '.pop').isVisible(), 'the highlight menu')
    assert.ok(await ui(page, '.pop textarea').isHidden(), 'no note box until asked')
    await ui(page, '.pop .addnote').click()
    assert.ok(await ui(page, '.pop textarea').isVisible(), 'Add note shows the box')
    assert.deepEqual(errors, [])
  } finally { await close() }
})

test('a note sits in the left margin, never on the words, and the side panel setting can shrink or hide it', { skip: SKIP, timeout: 90000 }, async () => {
  const { context, sw, base, close } = await launch()
  try {
    const url = base + '/test/fixtures/margin-article.html'
    await seed(sw, url, [ann('a1', 'Virtual nodes', 'Each server gets ~100 points', 'teal'), ann('a2', 'Replication copies', 'N = 3 usually')])
    const page = await context.newPage()
    await page.goto(url)
    await until(async () => (await ui(page, '.card').count()) === 2, 'two note cards')
    const geo = await page.evaluate(() => {
      const root = document.querySelector('margin-notes-ui').shadowRoot
      const cards = [...root.querySelectorAll('.card')].map(c => c.getBoundingClientRect())
      const p2 = document.getElementById('p2').getBoundingClientRect()
      return { cards: cards.map(c => ({ left: c.left, right: c.right, top: c.top, bottom: c.bottom })), textLeft: p2.left, p2top: p2.top }
    })
    for (const c of geo.cards) assert.ok(c.right <= geo.textLeft, 'card ' + JSON.stringify(c) + ' stays left of the text at ' + geo.textLeft)
    assert.ok(Math.abs(geo.cards[0].top - geo.p2top) < 30, 'the first card is level with its line')
    assert.ok(geo.cards[1].top >= geo.cards[0].bottom, 'cards never overlap')
    assert.match(await ui(page, '.card').first().textContent(), /100 points/)

    await sw.evaluate(() => chrome.storage.local.set({ settings: { margin: 'dots' } }))
    await until(async () => (await ui(page, '.marker').count()) === 2 && (await ui(page, '.card').count()) === 0, 'small icons only')
    const dotRight = await page.evaluate(() => document.querySelector('margin-notes-ui').shadowRoot.querySelector('.marker').getBoundingClientRect().right)
    assert.ok(dotRight <= geo.textLeft, 'the icon is in the margin too')
    await sw.evaluate(() => chrome.storage.local.set({ settings: { margin: 'off' } }))
    await until(async () => (await ui(page, '.marker, .card').count()) === 0, 'nothing beside the text')
  } finally { await close() }
})

test('notes come back after an in-page navigation away and back', { skip: SKIP, timeout: 90000 }, async () => {
  const { context, sw, base, close } = await launch()
  try {
    const url = base + '/test/fixtures/margin-article.html'
    await seed(sw, url, [ann('a1', 'Hot keys still', 'split the key')])
    const page = await context.newPage()
    await page.goto(url)
    await until(async () => (await ui(page, '.card').count()) === 1, 'the note card')
    await page.evaluate(() => history.pushState({}, '', '/test/fixtures/other-lesson'))
    await until(async () => (await ui(page, '.card').count()) === 0, 'the other page to have no notes')
    await page.evaluate(() => history.back())
    await until(async () => (await ui(page, '.card').count()) === 1, 'the note to come back')
  } finally { await close() }
})

test('a narrower window (the side panel opening) keeps the line being read in place', { skip: SKIP, timeout: 90000 }, async () => {
  const { context, base, close } = await launch()
  try {
    const page = await context.newPage()
    await page.goto(base + '/test/fixtures/margin-article.html')
    await page.evaluate(() => document.querySelector('article').style.maxWidth = '100%')
    await page.evaluate(() => scrollTo(0, document.getElementById('p4').offsetTop - 120))
    await page.waitForTimeout(600)
    const before = await page.evaluate(() => document.getElementById('p4').getBoundingClientRect().top)
    await page.setViewportSize({ width: 700, height: 800 })
    await page.waitForTimeout(400)
    const after = await page.evaluate(() => document.getElementById('p4').getBoundingClientRect().top)
    assert.ok(Math.abs(after - before) < 40, 'the paragraph moved ' + (after - before) + 'px')
  } finally { await close() }
})

// Item 9: a 📌 pin is a note written on the article at a spot, with no highlight.
test('📌 Pin makes a note on the article without colouring the words', { skip: SKIP, timeout: 90000 }, async () => {
  const { context, sw, base, close } = await launch()
  try {
    const url = base + '/test/fixtures/margin-article.html'
    const page = await context.newPage()
    await page.goto(url)
    await page.waitForTimeout(300)
    await page.evaluate(() => {
      const t = document.getElementById('p3').firstChild
      const r = document.createRange(); r.setStart(t, 0); r.setEnd(t, 11)
      getSelection().removeAllRanges(); getSelection().addRange(r)
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    })
    await until(() => ui(page, '.bar').isVisible(), 'the bar')
    await ui(page, '.bar button:has-text("Pin")').click()
    await until(() => ui(page, '.pop textarea').isVisible(), 'the note box')
    await ui(page, '.pop textarea').fill('see quorum below')
    await until(async () => {
      const saved = await sw.evaluate(k => chrome.storage.local.get(k), 'page:' + url)
      const p = saved['page:' + url]
      return p && p.anns[0] && p.anns[0].note === 'see quorum below' && p.anns[0].kind === 'pin'
    }, 'the pin to save')
    await page.keyboard.press('Escape')
    await until(async () => /📌 see quorum below/.test(await ui(page, '.card').first().textContent().catch(() => '')), 'the pin card')
    const painted = await page.evaluate(() => [...CSS.highlights.keys()].filter(k => !k.includes('note')).reduce((n, k) => n + CSS.highlights.get(k).size, 0))
    assert.equal(painted, 0, 'a pin colours nothing')
  } finally { await close() }
})

// Items 3, 4 and 9: pictures with their link shown as is, plain links as is, [[references]], and
// HTML/CSS diagrams drawn in a sandbox where no script runs.
test('All notes draws pictures, links as they are, references and sandboxed diagrams, with the page note', { skip: SKIP, timeout: 90000 }, async () => {
  const { context, sw, base, close } = await launch()
  try {
    const url = base + '/test/fixtures/margin-article.html'
    const note = ['![ring](https://example.test/ring.png)', 'more at https://example.test/page', '[[Quorum reads]]', '```diagram 120', '<div style="border:2px solid">A → B</div><script>parent.hacked = 1</script>', '```'].join('\n')
    await seed(sw, url, [ann('a1', 'Virtual nodes', note)])
    await sw.evaluate(k => chrome.storage.local.get(k).then(o => chrome.storage.local.set({ [k]: { ...o[k], pageNote: 'Topic: hashing', pageNoteUpdated: 2 } })), 'page:' + url)
    const id = new URL(sw.url()).host
    const lib = await context.newPage()
    await lib.goto('chrome-extension://' + id + '/pages/library.html')
    await until(() => lib.locator('.note-diagram').count().then(n => n === 1), 'the diagram')
    assert.equal(await lib.getAttribute('.note-img img', 'src'), 'https://example.test/ring.png')
    assert.equal(await lib.textContent('.note-img .note-link'), 'https://example.test/ring.png', 'the picture keeps its link, as is')
    assert.equal(await lib.locator('.note-line > a.note-link').first().textContent(), 'https://example.test/page')
    assert.equal(await lib.textContent('.note-ref'), '→ Quorum reads')
    assert.equal(await lib.getAttribute('.note-diagram', 'sandbox'), '')
    assert.equal(await lib.evaluate(() => getComputedStyle(document.querySelector('.note-diagram')).height), '120px')
    assert.match(await lib.getAttribute('.note-diagram', 'srcdoc'), /A → B/)
    assert.equal(await lib.evaluate(() => window.hacked), undefined, 'no script in a diagram runs')
    assert.match(await lib.textContent('.pagenote'), /Topic: hashing/)
  } finally { await close() }
})

// Item 10: a backup carries the site blocker's list (read on the tracker), and a restored list goes
// back to the tracker, where the blocker picks it up.
test('backups carry the site blocker list from the tracker, and a restored list goes back to it', { skip: SKIP, timeout: 90000 }, async () => {
  const { context, sw, base, close } = await launch(true)
  try {
    const page = await context.newPage()
    await page.goto(base + '/test/fixtures/margin-article.html')
    await page.evaluate(() => localStorage.setItem('site-blocker-sites-v1', JSON.stringify({ sites: [{ d: 'reddit.com', tier: 'full' }, { d: 'youtube.com', tier: 'focus' }], updated: 7 })))
    await page.reload()
    await until(async () => (await sw.evaluate(() => Margin.backupSettings())).siteBlocker, 'the list copied from the tracker')
    const settings = await sw.evaluate(() => Margin.backupSettings())
    assert.deepEqual(settings.siteBlocker.sites.map(s => s.tier), ['full', 'focus'])
    assert.equal(settings.marginNotes.margin, 'cards')
    const file = await sw.evaluate(() => Margin.backupSettings().then(st => JSON.parse(Margin.backupFile([], st).json)))
    assert.deepEqual(file.settings.siteBlocker.sites.length, 2)

    await sw.evaluate(() => chrome.storage.local.set({ pendingBlocker: { sites: [{ d: 'x.com', tier: 'full' }] } }))
    await page.reload()
    await until(async () => {
      const t = await page.evaluate(() => JSON.parse(localStorage.getItem('site-blocker-sites-v1')))
      return t.sites[0].d === 'x.com' && t.updated > 7
    }, 'the restored list in the tracker')
    assert.deepEqual(await sw.evaluate(() => chrome.storage.local.get('pendingBlocker')), {})
  } finally { await close() }
})

// Item 8: notes save by themselves. On the tracker the extension copies them into the tracker's synced
// key (the tracker's sync counts it as an edit and uploads it), takes other devices' notes from it,
// and a delete reaches it as a delete.
test('notes go into the tracker as a synced edit, other devices\' notes come back, and deletes stick', { skip: SKIP, timeout: 90000 }, async () => {
  const { context, sw, base, close } = await launch(true)
  try {
    const article = base + '/test/fixtures/margin-article.html'
    await seed(sw, article, [ann('a1', 'Virtual nodes', 'spread load'), ann('a2', 'Hot keys', '')])
    const tracker = await context.newPage()
    const errors = []
    tracker.on('pageerror', e => errors.push(e.message))
    await tracker.goto(base + '/index.html')
    const cloud = () => tracker.evaluate(() => JSON.parse(localStorage.getItem('margin-notes-v1') || 'null'))
    await until(async () => { const c = await cloud(); return c && c[article] && c[article].anns.length === 2 }, 'the notes in the tracker')
    assert.ok((await tracker.evaluate(() => JSON.parse(localStorage.getItem('dsa-sync-meta') || '{}'))).lastEditAt, 'the tracker counted it as an edit to upload')

    // Another device added a highlight; the tracker's sync brought it down and reloaded.
    await tracker.evaluate(url => {
      const c = JSON.parse(localStorage.getItem('margin-notes-v1'))
      c[url].anns.push({ id: 'b9', color: 'green', note: 'from the laptop', exact: 'Replication copies', prefix: '', suffix: '', start: 300, updated: Date.now() })
      localStorage.setItem('margin-notes-v1', JSON.stringify(c))
    }, article)
    await tracker.reload()
    const local = () => sw.evaluate(k => chrome.storage.local.get(k).then(o => o[k]), 'page:' + article)
    await until(async () => (await local()).anns.some(a => a.id === 'b9'), 'the laptop\'s highlight here')

    // Delete a1 here (as the side panel does): it leaves the tracker's copy and stays gone.
    await sw.evaluate(k => chrome.storage.local.get(k).then(o => { const p = o[k]; Margin.removeAnn(p, 'a1'); return chrome.storage.local.set({ [k]: p }) }), 'page:' + article)
    await until(async () => { const c = await cloud(); return !c[article].anns.some(a => a.id === 'a1') && c[article].dead && c[article].dead.a1 }, 'the delete in the tracker')
    await tracker.reload()
    await tracker.waitForTimeout(1500)
    assert.ok(!(await local()).anns.some(a => a.id === 'a1'), 'the deleted highlight did not come back')
    const lib = await context.newPage()
    await lib.goto('chrome-extension://' + new URL(sw.url()).host + '/pages/library.html')
    await until(async () => /Saved to the tracker/.test(await lib.textContent('#syncState')), 'the library to say it synced')
    assert.deepEqual(errors, [])
  } finally { await close() }
})
