'use strict'
// Adi, 2026-11-29: his saved system design questions and answers moved to the private repo
// cacti23/sd-quiz-private. The hub's 🔒 My questions page reads them live for him only, with the
// Sign in with GitHub token; no question text may ever sit in this public repo.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const MQ = require('../sysdesign/my-questions.js')

const ROOT = path.join(__dirname, '..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

// A made-up file in the private repo's card format (never real questions).
const FILE = [
  '# 🗃️ Question bank · XX · `sd-example`',
  '',
  '**Card shape**',
  '```',
  '### XX-Q001 · 🔁 redo',
  '📅 First asked: YYYY-MM-DD · Drill N · Recall 4 · concept XX-C03',
  '```',
  '',
  '## ⚡ Rapid',
  '| ID | Date | Drill | Concept | Grade | Times | Question |',
  '|---|---|---|---|---|---|---|',
  '| XX-R001 | 2026-11-27 | 3 | XX-F01 | ✅ | 1 | 🆕 Name a colour. |',
  '| XX-R002 🔁 | 2026-11-19 | 2 (Rapid 5) | – | 🔧 | 1 | Name a <b>shape</b>. |',
  '',
  '<details><summary>✅ ⚡ Rapid answers</summary>',
  '',
  '- **XX-R001** · Blue.',
  '- **XX-R002** · A circle.',
  '',
  '</details>',
  '',
  '## 🟢 Recall · 🟡 Connect · 🔴 Chains',
  '',
  '### XX-Q001 · 🔁 redo · ⭐ core',
  '📅 First asked: 2026-11-27 · Drill 3 · Chain 1·2 · concept XX-C01',
  '📊 Grade: ⚠️ · Times asked: 2 · Last practised: 2026-11-28',
  '❓ **Q1**',
  '',
  '**Which one?** *Pick one*',
  '',
  'A) This',
  '',
  '<details><summary>✅ Answer</summary>',
  '',
  '**A.**',
  '1. Step one.',
  '2. Step two.',
  '',
  '</details>',
  '',
  '---',
  '',
  '### XX-Q002',
  '📅 First asked: 2026-11-28 · Drill 3 · Recall 2 · concept XX-C02',
  '📊 Grade: ✅ · Times asked: 1 · Last practised: 2026-11-28',
  '❓ **Plain question.**',
].join('\n')

test('parseFile reads cards and Rapid rows with their answers, and skips the header example', () => {
  const f = MQ.parseFile('example.md', FILE)
  assert.equal(f.section, 'example')
  assert.deepEqual(f.items.map((i) => i.id), ['XX-R001', 'XX-R002', 'XX-Q001', 'XX-Q002'])
  const [r1, r2, q1, q2] = f.items
  assert.equal(r1.answer, 'Blue.')
  assert.equal(r1.redo, false)
  assert.equal(r2.redo, true)
  assert.equal(r2.grade, '🔧')
  assert.equal(q1.kind, 'card')
  assert.equal(q1.redo && q1.core, true)
  assert.equal(q1.grade, '⚠️')
  assert.equal(q1.times, 2)
  assert.equal(q1.round, 'Chain 1·2')
  assert.match(q1.answer, /Step two/)
  assert.doesNotMatch(q1.question, /Answer|First asked|Grade:/)
  assert.equal(q2.answer, '')
})

test('a Quiz card parses like a Drill card, so the dashboard shows both modes', () => {
  const text = [
    '# 🗃️ Question bank · XX',
    '### XX-Q010',
    '📅 First asked: 2026-12-05 · Quiz 2 · Deep 1 · concept XX-C04',
    '📊 Grade: ⚠️ · Times asked: 1 · Last practised: 2026-12-05',
    '❓ **Why?**',
    '',
    '<details><summary>✅ Answer</summary>',
    'Because.',
    '</details>',
  ].join('\n')
  const [q] = MQ.parseFile('example.md', text).items
  assert.equal(q.id, 'XX-Q010')
  assert.equal(q.round, 'Deep 1')
  assert.equal(q.concept, 'XX-C04')
  assert.equal(q.grade, '⚠️')
  assert.equal(q.times, 1)
  assert.equal(q.answer, 'Because.')
})

test('md escapes HTML from the repo text', () => {
  const html = MQ.md('Name a <b>shape</b> <img src=x onerror=alert(1)>\n\n| a | <script>x</script> |\n|---|---|\n| 1 | 2 |')
  assert.doesNotMatch(html, /<b>|<img|<script>/)
  assert.match(html, /&lt;img/)
  assert.match(html, /<table>/)
  const card = MQ.cardHtml(MQ.parseFile('example.md', FILE).items[1])
  assert.doesNotMatch(card, /<b>shape/)
})

// Adi, 2026-12-05: answers showed links as raw text, headings as bold lines and code uncoloured.
test('md: real links (http only), headings and language-tagged code', () => {
  const html = MQ.md('## Why\n### Detail\nSee [Redis docs](https://redis.io/docs) or https://example.com/a?b=1&c=2.\n[bad](javascript:alert(1)) and `https://in.code`\n\n```sql\nSELECT 1;\n```')
  assert.match(html, /<h4 class="h">Why<\/h4><h5 class="h">Detail<\/h5>/)
  assert.match(html, /<a href="https:\/\/redis\.io\/docs" target="_blank" rel="noopener noreferrer">Redis docs<\/a>/)
  assert.match(html, /<a href="https:\/\/example\.com\/a\?b=1&amp;c=2"[^>]*>https:\/\/example\.com\/a\?b=1&amp;c=2<\/a>\./, 'bare URL, trailing dot left out')
  assert.doesNotMatch(html, /href="javascript/)
  assert.match(html, /<code>https:\/\/in\.code<\/code>/, 'a URL inside code stays code')
  assert.match(html, /<pre class="language-sql"><code class="language-sql">SELECT 1;<\/code><\/pre>/)
})

test('filters: section, redo pile, kind, grade, search', () => {
  const items = MQ.parseFile('example.md', FILE).items
  const base = { section: 'all', pile: 'all', kind: 'all', grade: 'all', q: '' }
  const ids = (f) => items.filter((i) => MQ.match(i, { ...base, ...f })).map((i) => i.id)
  assert.deepEqual(ids({ pile: 'redo' }), ['XX-R002', 'XX-Q001'])
  assert.deepEqual(ids({ pile: 'core' }), ['XX-Q001'])
  assert.deepEqual(ids({ kind: 'rapid' }), ['XX-R001', 'XX-R002'])
  assert.deepEqual(ids({ grade: '✅' }), ['XX-R001', 'XX-Q002'])
  assert.deepEqual(ids({ q: 'circle' }), ['XX-R002'])
  assert.deepEqual(ids({ section: 'other' }), [])
})

const store = (o) => ({ getItem: (k) => (k in o ? o[k] : null) })
const OWNER_LS = { 'tracker-sync-token': 'tok', 'tracker-sync-login': 'cacti23' }

test('nothing is fetched unless the owner is signed in', async () => {
  let calls = 0
  const fetch = async () => { calls++; return { ok: true, status: 200, json: async () => [] } }
  assert.equal((await MQ.load({ localStorage: store({}), fetch })).state, 'locked')
  assert.equal((await MQ.load({ localStorage: store({ ...OWNER_LS, 'tracker-sync-login': 'someone' }), fetch })).state, 'locked')
  assert.equal(calls, 0)
})

test('owner: lists the private repo folder and reads each file with the token', async () => {
  const seen = []
  const fetch = async (url, o) => {
    seen.push({ url, auth: o.headers.Authorization })
    if (url.endsWith('/contents/drills/questions')) return { ok: true, status: 200, json: async () => [{ type: 'file', name: 'example.md' }, { type: 'file', name: 'x.png' }] }
    return { ok: true, status: 200, text: async () => FILE }
  }
  const res = await MQ.load({ localStorage: store(OWNER_LS), fetch })
  assert.equal(res.state, 'ok')
  assert.equal(res.files[0].items.length, 4)
  assert.equal(seen.length, 2)
  for (const s of seen) {
    assert.ok(s.url.startsWith('https://api.github.com/repos/cacti23/sd-quiz-private/contents/'), s.url)
    assert.equal(s.auth, 'token tok')
  }
})

test('no repo access yet (404) gives the setup hint, not an error', async () => {
  const fetch = async () => ({ ok: false, status: 404 })
  assert.equal((await MQ.load({ localStorage: store(OWNER_LS), fetch })).state, 'noaccess')
})

test('the page holds no question text and the sidebar entry is owner only', () => {
  const page = read('sysdesign/my-questions.html')
  assert.doesNotMatch(page, /<script>(?!<\/script>)/, 'no inline script (CSP)')
  assert.match(page, /<script src="my-questions.js"><\/script>/)
  assert.doesNotMatch(page + read('sysdesign/my-questions.js'), /[A-Z]{2,3}-Q\d{3}/, 'no saved card IDs in the public repo')
  const html = read('index.html')
  assert.match(html, /id="nav-myquestions" data-hub="sd" data-click="loadEmbed" data-args='\["myquestions"\]'/)
  const css = read('css/notebook.css')
  assert.match(css, /#nav-myquestions \{ display: none; \}/)
  assert.match(css, /body\[data-signed-in-as="cacti23"\] #nav-myquestions \{ display: flex; \}/)
  assert.match(read('js/notebook/views.js'), /myquestions: \{[^}]*src: 'sysdesign\/my-questions.html'/)
})

test('no access: the diagnosis names the sign-in type and what the app can see, never the token', async () => {
  const ls = (t) => store({ 'tracker-sync-token': t, 'tracker-sync-login': 'cacti23' })
  const oauth = await MQ.diagnose({ localStorage: ls('gho_secret'), fetch: async () => { throw new Error('no call') } })
  assert.match(oauth[0], /old OAuth app/)
  const fetch = async (url) => {
    if (url.endsWith('/user/installations')) return { ok: true, json: async () => ({ installations: [{ id: 7, account: { login: 'cacti23' }, permissions: { metadata: 'read' } }] }) }
    return { ok: true, json: async () => ({ repositories: [{ full_name: 'cacti23/tracker' }] }) }
  }
  const lines = await MQ.diagnose({ localStorage: ls('ghu_secret'), fetch })
  assert.match(lines.join('\n'), /NOT in its repositories/)
  assert.match(lines.join('\n'), /Contents permission: none/)
  assert.doesNotMatch(lines.join('\n'), /secret/)
})

// Adi, 2026-11-29: practise here instead of in chat. Pick a topic, take a test, grade yourself;
// results stay as IDs + grades in 'sd-quiz-practice-v1' (synced through the gist, never text).
require('vm').runInThisContext(read('js/dates.js'))

test('practice: a newer self-grade overrides the repo card, a newer drill result wins back', () => {
  const [, r2, q1] = MQ.parseFile('example.md', FILE).items
  let p = MQ.record({}, 'XX-Q001', '✅', '2026-11-29')
  p = MQ.record(p, 'XX-Q001', '✅', '2026-11-29')
  assert.deepEqual(p['XX-Q001'], { g: '✅', n: 2, u: 2, last: '2026-11-29' })
  const q = MQ.withPractice(q1, p)
  assert.equal(q.grade, '✅'); assert.equal(q.redo, false); assert.equal(q.times, 4); assert.equal(q.core, true)
  const miss = MQ.withPractice(r2, MQ.record({}, 'XX-R002', '❌', '2026-11-29'))
  assert.equal(miss.redo, true)
  const older = MQ.withPractice(q1, MQ.record({}, 'XX-Q001', '✅', '2026-11-20'))
  assert.equal(older.grade, '⚠️', 'the drill on 2026-11-28 is newer than the page grade')
})

test('practice: options, answer letter, smart test order, topic numbers', () => {
  const po = MQ.parseOptions('**Q3**\n\n**Which?** *Pick one*\n\nA) Postgres\n\nB) Redis')
  assert.deepEqual(po.options.map((o) => o.k), ['A', 'B'])
  assert.doesNotMatch(po.stem, /Q3|Postgres/)
  assert.equal(MQ.parseOptions('Just say it.').options.length, 0)
  assert.equal(MQ.answerKey('**B. Postgres, one transaction.**'), 'B')
  assert.equal(MQ.answerKey('**False.**'), '')
  const now = '2026-11-29'
  const list = [
    { id: 'fresh', grade: '✅', times: 1, last: '2026-11-28' }, { id: 'old', grade: '✅', times: 1, last: '2026-11-01' },
    { id: 'miss', grade: '⚠️', times: 1, last: '2026-11-25', redo: true }, { id: 'never', times: 0, last: '2026-11-29' }
  ]
  assert.deepEqual(MQ.smartPick(list, 4, now, () => 0.5).map((x) => x.id), ['miss', 'never', 'old', 'fresh'])
  assert.equal(MQ.smartPick(list, 2, now).length, 2)
  // Due: miss tomorrow, ⚠️ in 3 days, ✅ in 7, ✅ 3+ times in 14; never asked = now.
  assert.equal(MQ.dueIn({ grade: '❌', times: 1, last: '2026-11-28' }, now), 0)
  assert.equal(MQ.dueIn({ grade: '⚠️', times: 1, last: '2026-11-28' }, now), 2)
  assert.equal(MQ.dueIn({ grade: '✅', times: 1, last: '2026-11-28' }, now), 6)
  assert.equal(MQ.dueIn({ grade: '✅', times: 3, last: '2026-11-28' }, now), 13)
  assert.equal(MQ.dueIn({ times: 0 }, now), 0)
  const s = MQ.topicStats([{ grade: '✅', times: 1, last: now }, { grade: '⚠️', times: 1, redo: true, core: true, last: '2026-11-01' }], now)
  assert.deepEqual([s.n, s.ok, s.redo, s.core, s.due, s.pct, s.last], [2, 1, 1, 1, 1, 50, now])
  assert.deepEqual(MQ.topicName('# 🗃️ Question bank · DM · `sd-dm-databases (data modeling: which database)`', 'dm'), { tag: 'DM', name: 'Data modeling: which database' })
})

test('practice results sync with the hub and hold no question text', () => {
  assert.match(read('js/notebook/main.js'), /'sd-quiz-practice-v1'/)
  assert.equal(MQ.PKEY, 'sd-quiz-practice-v1')
  const page = read('sysdesign/my-questions.html')
  assert.match(page, /<script src="\.\.\/js\/dates\.js"><\/script>\s*(<script src="\.\.\/vendor\/prism\/[^"]+"><\/script>\s*)*<script src="my-questions.js">/)
  for (const id of ['mq-topics', 'mq-topic-grid', 'mq-session', 'mq-start', 'mq-nav']) assert.match(page, new RegExp('id="' + id + '"'))
})

// Adi, 2026-11-30: page grades go back into the private repo's cards, so the drill thread
// (which reads only the repo) sees misses from the page too.
test('write-back: page grades update card meta, redo mark and Rapid row; the header example is left alone', () => {
  const res = MQ.applyGrades(FILE, {
    'XX-Q001': { g: '✅', u: 1, last: '2026-11-30' },
    'XX-Q002': { g: '❌', u: 2, last: '2026-11-30' },
    'XX-R001': { g: '⚠️', u: 1, last: '2026-11-30' }
  })
  assert.deepEqual(res.done.sort(), ['XX-Q001', 'XX-Q002', 'XX-R001'])
  assert.match(res.text, /### XX-Q001 · ⭐ core\n📅[^\n]*\n📊 Grade: ✅ · Times asked: 3 · Last practised: 2026-11-30/)
  assert.match(res.text, /### XX-Q002 · 🔁 redo\n📅[^\n]*\n📊 Grade: 🔧 · Times asked: 3 · Last practised: 2026-11-30/)
  assert.match(res.text, /\| XX-R001 🔁 \| 2026-11-27 \| 3 \| XX-F01 \| ⚠️ \| 2 \| 🆕 Name a colour\. \|/)
  assert.match(res.text, /```\n### XX-Q001 · 🔁 redo\n📅 First asked: YYYY/, 'the card-shape example is untouched')
  const again = MQ.parseFile('example.md', res.text).items
  assert.equal(again.find((i) => i.id === 'XX-Q001').redo, false)
  assert.equal(again.find((i) => i.id === 'XX-R001').redo, true)
})

test('write-back: one commit per file, only unsaved grades, and a saved grade is not counted twice', async () => {
  const mem = { ...OWNER_LS }
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v) } }
  let p = MQ.record({}, 'XX-Q002', '❌', '2026-11-30')
  p = MQ.record(p, 'XX-Q002', '❌', '2026-11-30')
  mem[MQ.PKEY] = JSON.stringify(p)
  const items = MQ.parseFile('example.md', FILE).items
  const puts = []
  const fetch = async (url, o = {}) => {
    if (o.method === 'PUT') { puts.push(JSON.parse(o.body)); return { ok: true, status: 200 } }
    return { ok: true, status: 200, json: async () => ({ sha: 'abc', content: Buffer.from(FILE).toString('base64') }) }
  }
  const res = await MQ.saveGrades({ localStorage: ls, fetch }, items)
  assert.deepEqual(res, { state: 'ok', saved: 1 })
  assert.equal(puts.length, 1)
  assert.equal(puts[0].sha, 'abc')
  assert.match(Buffer.from(puts[0].content, 'base64').toString(), /XX-Q002 · 🔁 redo\n📅[^\n]*\n📊 Grade: 🔧 · Times asked: 3/)
  const after = JSON.parse(mem[MQ.PKEY])['XX-Q002']
  assert.equal(after.u, 0); assert.equal(after.n, 2)
  assert.deepEqual(await MQ.saveGrades({ localStorage: ls, fetch }, items), { state: 'none', saved: 0 })
  // After the card holds the grade, the page adds nothing on top.
  const card = MQ.parseFile('example.md', Buffer.from(puts[0].content, 'base64').toString()).items.find((i) => i.id === 'XX-Q002')
  assert.equal(MQ.withPractice(card, JSON.parse(mem[MQ.PKEY])).times, 3)
  const denied = async (url, o = {}) => o.method === 'PUT' ? { ok: false, status: 403 } : fetch(url, o)
  mem[MQ.PKEY] = JSON.stringify(MQ.record(JSON.parse(mem[MQ.PKEY]), 'XX-Q002', '✅', '2026-11-30'))
  assert.equal((await MQ.saveGrades({ localStorage: ls, fetch: denied }, items)).state, 'noperm')
  assert.equal(JSON.parse(mem[MQ.PKEY])['XX-Q002'].u, 1, 'kept for a later try')
})

// Adi, 2026-12-21: answers must read in seconds, so sources, fact-checks and SDE3 extras fold
// into "📘 More" instead of sitting between the lines he revises. Nothing is dropped.
test('answers fold sources, fact-checks and deeper notes into 📘 More', () => {
  const card = ['**B. Use a cache.**', '', '1. Reads repeat.', '', 'SDE3 add-on: warm it.', 'Sources: [x](https://example.com)', '',
    '🔎 **Fact-check (2026-12-05):**', '- still true', '📘 Source: https://example.com'].join('\n')
  const p = MQ.splitAnswer(card)
  assert.equal(p.main, '**B. Use a cache.**\n\n1. Reads repeat.')
  assert.match(p.more, /SDE3 add-on/); assert.match(p.more, /still true/); assert.match(p.more, /Sources:/)
  const rapid = MQ.splitAnswer('The WAL record. 📘 https://example.com/wal')
  assert.equal(rapid.main, 'The WAL record.'); assert.equal(rapid.more, '📘 https://example.com/wal')
  assert.deepEqual(MQ.splitAnswer('Plain answer.'), { main: 'Plain answer.', more: '' })
  const html = MQ.answerHtml(card)
  assert.match(html, /<details class="more">/)
  assert.ok(html.indexOf('Reads repeat') < html.indexOf('details class="more"'))
  assert.doesNotMatch(MQ.answerHtml('Plain answer.'), /details/)
  const deep = MQ.splitAnswer('**A. Yes.**\n\n1. Short.\n\n➕ Go deeper:\n1. Long old line.\n\n**Fact-check note:** fine')
  assert.equal(deep.main, '**A. Yes.**\n\n1. Short.'); assert.match(deep.more, /Long old line/)
})

// Adi, 2026-12-22: "**…**" showed its asterisks when the bold ran across a code span or held *italics*.
test('bold may run across a code span or hold italics', () => {
  assert.equal(MQ.md('**e `/api/*` f** and `x*y`'), '<p><strong>e <code>/api/*</code> f</strong> and <code>x*y</code></p>')
  assert.equal(MQ.md('**stop *any* future feature**'), '<p><strong>stop <em>any</em> future feature</strong></p>')
})

// Adi, 2026-12-23: a stuck question can wait without a fake grade; the grade keys show on the buttons.
test('skipAt moves one question to the back; gradeRow can show its 1/2/3 keys', () => {
  assert.deepEqual(MQ.skipAt(['a', 'b', 'c', 'd'], 1), ['a', 'c', 'd', 'b'])
  assert.deepEqual(MQ.skipAt(['a', 'b'], 1), ['a', 'b'], 'the last question stays put')
  assert.doesNotMatch(MQ.gradeRow('X', ''), /<kbd>/)
  assert.match(MQ.gradeRow('X', '', true), /<kbd>1<\/kbd>✅ Got it.*<kbd>2<\/kbd>⚠️ Partly.*<kbd>3<\/kbd>❌ Missed/)
})

// Adi, 2026-12-23: a reload or hard reload keeps him where he was, in a test or in the list.
test('place: a snapshot holds keys, not text, and comes back against the current bank', () => {
  const items = ['A', 'B', 'C', 'D'].map((x) => ({ id: 'XX-Q00' + x, section: 'kafka', question: 'secret ' + x }))
  const f = { section: 'kafka', pile: 'redo', kind: 'all', type: 'all', grade: 'all', q: 'lag', now: '2026-12-23' }
  const sess = { list: [items[0], items[1], items[2]], pool: items, i: 1, picked: 'B', revealed: true, results: [{ id: 'XX-Q00A', g: '✅' }], from: 'topics' }
  const snap = MQ.placeSnapshot('session', f, 20, sess, 340)
  assert.doesNotMatch(JSON.stringify(snap), /secret/, 'no question text is stored')
  assert.deepEqual(snap.sess.list, ['kafka|XX-Q00A', 'kafka|XX-Q00B', 'kafka|XX-Q00C'])
  const back = MQ.placeRestore(JSON.parse(JSON.stringify(snap)), items)
  assert.equal(back.view, 'session'); assert.equal(back.size, 20); assert.equal(back.scroll, 340); assert.equal(back.f.q, 'lag')
  assert.equal(back.sess.list[back.sess.i].id, 'XX-Q00B'); assert.equal(back.sess.picked, 'B'); assert.equal(back.sess.revealed, true)
  // The question on screen was deleted from the bank: the next one shows, not answered yet.
  const gone = MQ.placeRestore(snap, items.filter((x) => x.id !== 'XX-Q00B'))
  assert.equal(gone.sess.list[gone.sess.i].id, 'XX-Q00C'); assert.equal(gone.sess.revealed, false)
  // Nothing left to ask: the summary if anything was graded.
  assert.equal(MQ.placeRestore(snap, [items[0]]).view, 'summary')
  assert.equal(MQ.placeRestore({ v: 1, view: 'session' }, items).view, 'topics', 'a test with no saved set opens the topics')
  assert.equal(MQ.placeRestore({ v: 1, view: 'nope' }, items), null)
  assert.equal(MQ.placeSnapshot('browse', f, 10, sess, 0).sess, undefined, 'the list view keeps no test')
})

// Adi, 2026-12-28: Drill showed "Could not save grades to your repo… will be retried" and no grade
// reached the repo after 2026-12-23. The 8-hour GitHub App token (ghu_) was renewed only by sync.js,
// which this page doesn't load, so an open tab outlived its token: every save got 401 and every
// retry sent the same dead token. The page now renews it the way sync.js does.
function expiringDevice({ token, expiresAt, renew }) {
  const mem = { 'tracker-sync-token': token, 'tracker-sync-login': 'cacti23', 'tracker-sync-expires': String(expiresAt) }
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v) }, removeItem: (k) => { delete mem[k] } }
  mem[MQ.PKEY] = JSON.stringify(MQ.record({}, 'XX-Q002', '❌', '2026-12-28'))
  const valid = new Set([renew])
  const calls = []
  const fetch = async (url, o = {}) => {
    const auth = ((o.headers && o.headers.Authorization) || '').replace('token ', '')
    calls.push({ url, method: o.method || 'GET', auth })
    if (url === '/api/github-oauth?action=refresh') return renew ? { ok: true, status: 200, json: async () => ({ access_token: renew, expires_in: 28800 }) } : { ok: false, status: 401 }
    if (!valid.has(auth)) return { ok: false, status: 401, json: async () => ({}) }
    if (o.method === 'PUT') return { ok: true, status: 200 }
    return { ok: true, status: 200, json: async () => ({ sha: 'abc', content: Buffer.from(FILE).toString('base64') }) }
  }
  return { mem, ls, fetch, calls, items: MQ.parseFile('example.md', FILE).items }
}

test('write-back: an expired sign-in token is renewed before saving, not retried dead', async () => {
  const d = expiringDevice({ token: 'ghu_old', expiresAt: Date.now() - 1000, renew: 'ghu_new' })
  const res = await MQ.saveGrades({ localStorage: d.ls, fetch: d.fetch }, d.items)
  assert.deepEqual(res, { state: 'ok', saved: 1 })
  assert.equal(d.mem['tracker-sync-token'], 'ghu_new')
  assert.ok(!d.calls.some((c) => c.auth === 'ghu_old'), 'the dead token is never sent to GitHub')
  assert.equal(JSON.parse(d.mem[MQ.PKEY])['XX-Q002'].u, 0)
})

test('write-back: a 401 on a token that looked fresh renews once and saves', async () => {
  const d = expiringDevice({ token: 'ghu_old', expiresAt: Date.now() + 3600e3, renew: 'ghu_new' })
  assert.deepEqual(await MQ.saveGrades({ localStorage: d.ls, fetch: d.fetch }, d.items), { state: 'ok', saved: 1 })
  assert.equal(d.calls.filter((c) => c.url.includes('action=refresh')).length, 1)
})

test('write-back: when renewal fails, the grades stay here and the page asks for a new sign-in', async () => {
  const d = expiringDevice({ token: 'ghu_old', expiresAt: Date.now() - 1000, renew: null })
  const res = await MQ.saveGrades({ localStorage: d.ls, fetch: d.fetch }, d.items)
  assert.equal(res.state, 'auth')
  assert.equal(d.calls.filter((c) => c.url.includes('action=refresh')).length, 1, 'renewal is tried once, not in a loop')
  assert.equal(JSON.parse(d.mem[MQ.PKEY])['XX-Q002'].u, 1, 'kept for a later try')
})

test('load: an expired sign-in token is renewed before the questions are read', async () => {
  const d = expiringDevice({ token: 'ghu_old', expiresAt: Date.now() - 1000, renew: 'ghu_new' })
  const fetch = async (url, o) => /contents\/drills\/questions$/.test(url) && (o.headers.Authorization === 'token ghu_new') ? { ok: true, status: 200, json: async () => [] } : d.fetch(url, o)
  assert.equal((await MQ.load({ localStorage: d.ls, fetch })).state, 'ok')
  assert.ok(!d.calls.some((c) => c.auth === 'ghu_old'))
})

// Adi, 2026-12-28 (after v827): the page said only "no answer from GitHub". A request that gets no
// answer now names what failed and where, and the other files still save.
test('write-back: a request with no answer names the error and file, and other files still save', async () => {
  const mem = { ...OWNER_LS }
  const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v) } }
  const B = FILE.replace(/XX-/g, 'YY-')
  let p = MQ.record({}, 'XX-Q002', '❌', '2026-12-28')
  p = MQ.record(p, 'YY-Q002', '✅', '2026-12-28')
  mem[MQ.PKEY] = JSON.stringify(p)
  const items = MQ.parseFile('a.md', FILE).items.concat(MQ.parseFile('b.md', B).items)
  const gets = []
  const fetch = async (url, o = {}) => {
    if (o.method === 'PUT') { if (/a\.md$/.test(url)) throw new TypeError('Failed to fetch'); return { ok: true, status: 200 } }
    gets.push(o.cache)
    return { ok: true, status: 200, json: async () => ({ sha: 'abc', content: Buffer.from(/a\.md$/.test(url) ? FILE : B).toString('base64') }) }
  }
  const res = await MQ.saveGrades({ localStorage: ls, fetch }, items)
  assert.equal(res.state, 'error')
  assert.equal(res.status, 0)
  assert.equal(res.why, 'Failed to fetch · saving a')
  assert.equal(res.saved, 1, 'b.md still saved')
  const after = JSON.parse(mem[MQ.PKEY])
  assert.equal(after['XX-Q002'].u, 1, 'the failed one waits for the next try')
  assert.equal(after['YY-Q002'].u, 0)
  assert.deepEqual(gets, ['no-store', 'no-store'], 'never a browser-cached copy with a stale sha')
})

// Adi, 2026-12-28: "⏳ 1 grade waiting to save" stayed after every save. It was a grade for a question
// the bank had dropped, which has no card to go into. Only questions still in the bank count.
test('waiting count leaves out grades for questions no longer in the bank', () => {
  let p = MQ.record({}, 'XX-Q002', '❌', '2026-12-28')
  p = MQ.record(p, 'XX-Q999', '✅', '2026-12-22')   // dropped from the bank
  const items = MQ.parseFile('example.md', FILE).items
  assert.equal(MQ.waiting(p, items), 1)
})
