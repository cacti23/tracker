/* 💯 100 Drill: ready-made practice questions for every Recommended flow lesson, one at a time,
   for the owner only. Like ⚡ Drill it climbs ⚡ Rapid → 🟢 Recall → 🟡 Connect → 🔴 Scenario, but the
   questions are already written (no AI chat needed), up to about 100 per lesson.
   The questions are NOT in this repo (the repo and site are public). They live in the private repo
   cacti23/sd-quiz-private (practice/NN-<lesson>.md, built by scripts/build_practice.py there),
   read live through the GitHub API with the token Sign in with GitHub stored. Parsing and
   Markdown come from my-questions.js (window.MyQuestions), so both pages read one card shape. */
(function (root) {
  'use strict'

  var DIR = 'practice'
  var API = 'https://api.github.com'
  // Results: localStorage 'sd-drill100-v1' as { ID: { g, n, last } }. Only IDs and grades, never
  // question text, so the hub's gist sync (BACKUP_KEYS in js/notebook/main.js) can carry it.
  var PKEY = 'sd-drill100-v1'
  var TYPES = [['⚡ Rapid', 'R'], ['🟢 Recall', 'C'], ['🟡 Connect', 'X'], ['🔴 Scenario', 'S']]
  var GRADES = [['✅', '✅ Got it'], ['⚠️', '⚠️ Partly'], ['❌', '❌ Missed']]

  function typeOf(it) { for (var i = 0; i < TYPES.length; i++) if (it.round === TYPES[i][0]) return TYPES[i][1]; return 'C' }
  // "05-caching.md" → its place in the Recommended flow and the lesson's own title from line 1.
  function lessonOf(file) {
    var m = /^(\d+)-(.+)$/.exec(file.section), t = /\(([^)]+)\)`\s*$/.exec(file.title)
    return { section: file.section, n: m ? m[1] : '', id: m ? m[2] : file.section, name: t ? t[1] : file.section }
  }
  function readP(ls) { try { return JSON.parse(ls.getItem(PKEY) || '{}') || {} } catch (e) { return {} } }
  function record(p, id, g, day) { var r = p[id] || { n: 0 }; p[id] = { g: g, n: (r.n || 0) + 1, last: day }; return p }

  // The set for one run. pile: 'new' (never graded here) | 'miss' (last grade ⚠️/❌) | 'all'.
  // type: 'mix' keeps the ladder (Rapid → Recall → Connect → Scenario), shuffled inside each rung;
  // scenario steps stay in their written order, since a later step builds on the one before.
  function pickSet(items, p, opt, rnd) {
    var MQ = root.MyQuestions
    var pool = items.filter(function (it) {
      var r = p[it.id]
      if (opt.type !== 'mix' && typeOf(it) !== opt.type) return false
      if (opt.pile === 'new') return !r
      if (opt.pile === 'miss') return !!r && r.g !== '✅'
      return true
    })
    var rung = function (it) { return 'RCXS'.indexOf(typeOf(it)) }
    var a = MQ.pickSession(pool, pool.length, rnd)
    a.forEach(function (it, i) { it._o = typeOf(it) === 'S' ? items.indexOf(it) : i })
    a.sort(function (x, y) { return (opt.type === 'mix' ? rung(x) - rung(y) : 0) || x._o - y._o })
    if (opt.size >= a.length) return a
    // A smaller set keeps the ladder's shape: each rung gets its share of the size.
    if (opt.type !== 'mix') return a.slice(0, opt.size)
    var out = [], n = a.length
    ;['R', 'C', 'X', 'S'].forEach(function (t) {
      var of = a.filter(function (it) { return typeOf(it) === t })
      out = out.concat(of.slice(0, Math.round(opt.size * of.length / n)))
    })
    return out.slice(0, opt.size)
  }
  function stats(items, p) {
    var s = { total: items.length, seen: 0, ok: 0, miss: 0, by: {} }
    TYPES.forEach(function (t) { s.by[t[1]] = 0 })
    items.forEach(function (it) {
      s.by[typeOf(it)]++
      var r = p[it.id]; if (!r) return
      s.seen++; if (r.g === '✅') s.ok++; else s.miss++
    })
    return s
  }

  function load(deps) {
    var ls = deps.localStorage, token = ls.getItem('tracker-sync-token'), login = ls.getItem('tracker-sync-login')
    var MQ = root.MyQuestions
    if (!token || login !== MQ.OWNER) return Promise.resolve({ state: 'locked' })
    var h = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' }
    return deps.fetch(API + '/repos/' + MQ.REPO + '/contents/' + DIR, { headers: h })
      .then(function (r) {
        if (r.status === 401 || r.status === 403 || r.status === 404) return { state: 'noaccess' }
        if (!r.ok) return { state: 'error', msg: 'GitHub answered ' + r.status }
        return r.json().then(function (list) {
          var mds = (list || []).filter(function (f) { return f && f.type === 'file' && /^\d+-.+\.md$/.test(f.name) })
          mds.sort(function (a, b) { return a.name < b.name ? -1 : 1 })
          return Promise.all(mds.map(function (f) {
            return deps.fetch(API + '/repos/' + MQ.REPO + '/contents/' + DIR + '/' + encodeURIComponent(f.name), { headers: { Authorization: h.Authorization, Accept: 'application/vnd.github.raw' } })
              .then(function (r2) { if (!r2.ok) throw new Error(f.name + ': ' + r2.status); return r2.text() })
              .then(function (t) { return MQ.parseFile(f.name, t) })
          })).then(function (files) { return { state: 'ok', files: files } })
        })
      })
      .catch(function (e) { return { state: 'error', msg: 'Could not reach GitHub (' + e.message + ').' } })
  }

  root.Drill100 = { PKEY: PKEY, typeOf: typeOf, lessonOf: lessonOf, pickSet: pickSet, stats: stats, record: record, load: load }
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Drill100

  // ─── The page ────────────────────────────────────────────────────────────────
  if (typeof document === 'undefined' || !document.getElementById('d100-app')) return
  var MQ = root.MyQuestions, esc = MQ.esc, md = MQ.md
  var $ = function (id) { return document.getElementById(id) }
  var LS = localStorage
  var lessons = []          // [{ section, n, id, name, items }]
  // One view at a time: 'topics' | 'session' | 'summary'.
  var view = 'topics'
  var opt = { type: 'mix', pile: 'new', size: 25 }
  var sess = null           // { lesson, list, i, picked, revealed, results: [{ id, g }] }

  function status(html) { $('d100-status').innerHTML = html; $('d100-status').hidden = !html }
  function show() {
    $('d100-topics').hidden = view !== 'topics'
    $('d100-session').hidden = view === 'topics'
    if (view === 'topics') renderTopics(); else if (view === 'session') renderQ(); else renderSummary()
  }
  function seg(id, key, opts) {
    $(id).innerHTML = opts.map(function (o) {
      return '<button type="button" data-k="' + key + '" data-v="' + esc(o[0]) + '" aria-pressed="' + (String(opt[key]) === String(o[0])) + '">' + esc(o[1]) + '</button>'
    }).join('')
  }
  function renderTopics() {
    var p = readP(LS), all = []
    seg('d100-type', 'type', [['mix', '🔀 Mix (ladder)']].concat(TYPES.map(function (t) { return [t[1], t[0]] })))
    seg('d100-pile', 'pile', [['new', '🆕 Not seen'], ['miss', '🔁 Misses'], ['all', '📚 All']])
    seg('d100-size', 'size', [[10, '10'], [25, '25'], [50, '50'], [100, '100']])
    $('d100-grid').innerHTML = lessons.map(function (l) {
      all = all.concat(l.items)
      var s = stats(l.items, p), pct = s.total ? Math.round(100 * s.ok / s.total) : 0
      return '<article class="topic" data-sec="' + esc(l.section) + '">' +
        '<div class="ring" style="--p:' + pct + '"><b>' + pct + '%</b><small>got it</small></div>' +
        '<div class="t-head"><span class="t-tag">' + esc(l.n) + '</span><h2>' + esc(l.name) + '</h2></div>' +
        '<div class="t-nums"><span><b>' + s.total + '</b> questions</span><span>👀 ' + s.seen + ' seen</span><span>🔁 ' + s.miss + ' to redo</span></div>' +
        '<p class="t-last">' + TYPES.map(function (t) { return t[0] + ' ' + s.by[t[1]] }).join(' · ') + '</p>' +
        '<div class="t-act"><button type="button" class="primary" data-go="' + esc(l.section) + '">▶ Start</button></div></article>'
    }).join('')
    var s = stats(all, p)
    $('d100-stats').innerHTML = '💯 <b>' + s.total + '</b> questions in ' + lessons.length + ' lessons · 👀 ' + s.seen + ' seen · ✅ ' + s.ok + ' · 🔁 ' + s.miss + ' to redo'
  }
  function start(l, list) {
    if (!list.length) return status('Nothing left in this pick for ' + esc(l.name) + '. Try 📚 All or another type. ✅')
    status('')
    sess = { lesson: l, list: list, i: 0, picked: '', revealed: false, results: [] }
    view = 'session'; show(); window.scrollTo(0, 0)
  }
  function renderQ() {
    var it = sess.list[sess.i], po = MQ.parseOptions(it.question), key = MQ.answerKey(it.answer)
    var opts = po.options.map(function (o) {
      var cls = 'opt' + (sess.picked === o.k ? ' picked' : '') + (sess.revealed && key === o.k ? ' right' : '') +
        (sess.revealed && sess.picked === o.k && key && key !== o.k ? ' wrong' : '')
      return '<button type="button" class="' + cls + '" data-opt="' + o.k + '"><b>' + o.k + ')</b> ' + esc(o.text) + '</button>'
    }).join('')
    var verdict = sess.revealed && sess.picked && key ? '<p class="verdict ' + (sess.picked === key ? 'ok' : 'no') + '">' +
      (sess.picked === key ? '✅ Your pick ' + sess.picked + ' is right.' : '❌ You picked ' + sess.picked + ', the answer is ' + key + '.') + '</p>' : ''
    $('d100-session').innerHTML =
      '<div class="s-top"><span><b>' + (sess.i + 1) + ' / ' + sess.list.length + '</b> · ' + esc(sess.lesson.name) + ' · ' + esc(it.round) + (it.core ? ' · ⭐ core' : '') + '</span>' +
      '<button type="button" data-s="end">✕ End</button></div>' +
      '<div class="bar"><i style="width:' + Math.round(100 * sess.i / sess.list.length) + '%"></i></div>' +
      '<article class="q s-card" tabindex="-1"><div class="q-body">' + md(po.stem) + '</div>' + (opts ? '<div class="opts">' + opts + '</div>' : '') +
      (sess.revealed
        ? verdict + '<div class="a-body s-ans">' + md(it.answer) + '</div>' +
          '<div class="grade-row"><span>How did it go?</span>' + GRADES.map(function (g, i) { return '<button type="button" data-grade="' + g[0] + '">' + g[1] + ' <small>' + (i + 1) + '</small></button>' }).join('') + '</div>'
        : '<div class="s-act"><button type="button" class="primary" data-s="reveal">👁 Reveal answer</button>' +
          '<span class="hint">' + (opts ? 'Pick A–' + po.options[po.options.length - 1].k + ', then ' : 'Say your answer out loud, then ') + 'press Space</span></div>') +
      '</article>'
    try { if (root.Prism) root.Prism.highlightAllUnder($('d100-session')) } catch (e) {}
    $('d100-session').querySelector('.s-card').focus({ preventScroll: true })
  }
  function renderSummary() {
    var r = sess.results, c = function (g) { return r.filter(function (x) { return x.g === g }).length }
    var miss = r.filter(function (x) { return x.g !== '✅' })
    $('d100-session').innerHTML = '<article class="q summary"><p class="big">🏁 ' + c('✅') + ' / ' + r.length + ' got it</p>' +
      '<p>✅ ' + c('✅') + ' · ⚠️ ' + c('⚠️') + ' · ❌ ' + c('❌') + ' · ' + esc(sess.lesson.name) + '</p>' +
      (miss.length ? '<p>🔁 ' + miss.length + ' went to this lesson\'s misses. Pick 🔁 Misses to drill them again.</p>' : '<p>Clean run. 🎉</p>') +
      '<div class="s-act">' + (miss.length ? '<button type="button" class="primary" data-s="again">🔁 Redo the ' + miss.length + ' misses</button>' : '') +
      '<button type="button" data-s="next">▶ Next set</button><button type="button" data-s="end">↩ Lessons</button></div></article>'
  }
  function act(a) {
    var l = sess && sess.lesson
    if (a === 'reveal') { sess.revealed = true; renderQ() }
    else if (a === 'end') { view = 'topics'; sess = null; show() }
    else if (a === 'again') {
      var ids = sess.results.filter(function (x) { return x.g !== '✅' }).map(function (x) { return x.id })
      start(l, l.items.filter(function (it) { return ids.indexOf(it.id) >= 0 }))
    } else if (a === 'next') start(l, pickSet(l.items, readP(LS), opt))
  }

  $('d100-topics').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return
    if (b.hasAttribute('data-k')) {
      var k = b.getAttribute('data-k'), v = b.getAttribute('data-v')
      opt[k] = k === 'size' ? +v : v
      try { LS.setItem('sd-drill100-opt', JSON.stringify(opt)) } catch (err) {}
      return renderTopics()
    }
    var sec = b.getAttribute('data-go'), l = lessons.filter(function (x) { return x.section === sec })[0]
    if (l) start(l, pickSet(l.items, readP(LS), opt))
  })
  $('d100-session').addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return
    if (t.hasAttribute('data-opt')) { if (!sess.revealed) { sess.picked = t.getAttribute('data-opt'); renderQ() } return }
    if (t.hasAttribute('data-grade')) {
      var g = t.getAttribute('data-grade'), id = sess.list[sess.i].id
      try { LS.setItem(PKEY, JSON.stringify(record(readP(LS), id, g, MQ.today()))) } catch (err) {}
      sess.results.push({ id: id, g: g }); sess.i++; sess.picked = ''; sess.revealed = false
      if (sess.i >= sess.list.length) view = 'summary'
      show(); window.scrollTo(0, 0); return
    }
    act(t.getAttribute('data-s'))
  })
  // Keys in a session: A–F pick, Space reveals, 1/2/3 grade, Esc ends.
  document.addEventListener('keydown', function (e) {
    if (view !== 'session' || e.metaKey || e.ctrlKey) return
    var k = e.key, it = sess.list[sess.i]
    if (k === 'Escape') return act('end')
    if (!sess.revealed && k === ' ') { e.preventDefault(); return act('reveal') }
    if (!sess.revealed && /^[a-f]$/i.test(k) && MQ.parseOptions(it.question).options.some(function (o) { return o.k === k.toUpperCase() })) { sess.picked = k.toUpperCase(); return renderQ() }
    if (sess.revealed && /^[123]$/.test(k)) { var b = $('d100-session').querySelector('[data-grade="' + GRADES[+k - 1][0] + '"]'); if (b) b.click() }
  })
  try { var o = JSON.parse(LS.getItem('sd-drill100-opt')); if (o && o.type) opt = { type: o.type, pile: o.pile || 'new', size: +o.size || 25 } } catch (e) {}
  try {
    var th = LS.getItem('dsa-theme') || 'dark'
    if (th === 'dark' || th === 'light') document.documentElement.dataset.theme = th
    root.addEventListener('storage', function (e) { if (e.key === 'dsa-theme' && e.newValue) document.documentElement.dataset.theme = e.newValue })
  } catch (e) {}

  status('Loading your 💯 questions from the private repo…')
  load({ localStorage: LS, fetch: fetch.bind(root) }).then(function (res) {
    if (res.state === 'locked') return status('🔒 This page is private. Sign in with GitHub as the owner to see it.')
    if (res.state === 'noaccess') return status('🔑 <b>No access to the private repo yet.</b> The same GitHub App access as 🔒 My questions is needed (Contents: Read-only on <code>' + esc(MQ.REPO) + '</code>).')
    if (res.state === 'error') return status('⚠️ ' + esc(res.msg))
    if (!res.files.length) return status('No 💯 questions yet: the <code>practice/</code> folder in the private repo is empty.')
    status('')
    lessons = res.files.map(function (f) { var l = lessonOf(f); l.items = f.items; return l })
    show()
  })
})(typeof window !== 'undefined' ? window : globalThis)
