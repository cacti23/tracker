/* 🔒 My questions: browse Adi's saved system design quiz questions and answers, for the owner only.
   The questions are NOT in this repo (the repo and site are public). They live in his private repo
   cacti23/sd-quiz-private (drills/questions/<section>.md), read live through the GitHub API with
   the token Sign in with GitHub stored. Anyone else, or the owner signed out, gets nothing: the
   page shows a lock and the text never reaches them. The GitHub App needs "Contents: read" and to
   be installed on that one repo; without it the API answers 404 and the page says what to do. */
(function (root) {
  'use strict'

  var OWNER = 'cacti23'
  var REPO = 'cacti23/sd-quiz-private'
  var DIR = 'drills/questions'
  var API = 'https://api.github.com'
  var BAD = ['⚠️', '🔧', '⏭️']   // grades that count as a miss (same rule as the drill bank)

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }
  // Inline marks on already-escaped text: `code`, **bold**, *italic*.
  function inline(s) {
    return s.replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
  }
  // A small Markdown subset, enough for the cards: paragraphs, lists, tables, quotes, code fences,
  // headings. Everything is escaped first, so the repo's text can never inject HTML.
  function md(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n'), out = [], i = 0
    while (i < lines.length) {
      var l = lines[i]
      if (/^```/.test(l)) {
        var code = []; i++
        while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++])
        i++; out.push('<pre>' + esc(code.join('\n')) + '</pre>'); continue
      }
      if (/^\s*\|/.test(l)) {
        var rows = []
        while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++])
        var cells = function (r) { return r.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return inline(esc(c.trim())) }) }
        var body = rows.filter(function (r) { return !/^\s*\|[\s:|-]+\|\s*$/.test(r) })
        var head = cells(body.shift() || '')
        out.push('<table><thead><tr><th>' + head.join('</th><th>') + '</th></tr></thead><tbody>' +
          body.map(function (r) { return '<tr><td>' + cells(r).join('</td><td>') + '</td></tr>' }).join('') + '</tbody></table>')
        continue
      }
      if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
        var ordered = /^\s*\d+\./.test(l), items = []
        while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''))
        var tag = ordered ? 'ol' : 'ul'
        out.push('<' + tag + '>' + items.map(function (t) { return '<li>' + inline(esc(t)) + '</li>' }).join('') + '</' + tag + '>')
        continue
      }
      if (/^>\s?/.test(l)) {
        var q = []
        while (i < lines.length && /^>\s?/.test(lines[i])) q.push(inline(esc(lines[i++].replace(/^>\s?/, ''))))
        out.push('<blockquote>' + q.join('<br>') + '</blockquote>'); continue
      }
      if (/^#{1,6}\s/.test(l)) { out.push('<p class="h">' + inline(esc(l.replace(/^#+\s*/, ''))) + '</p>'); i++; continue }
      if (!l.trim() || l.trim() === '---') { i++; continue }
      var para = []
      while (i < lines.length && lines[i].trim() && lines[i].trim() !== '---' && !/^(```|\s*\||\s*([-*]|\d+\.)\s|>|#{1,6}\s)/.test(lines[i])) para.push(inline(esc(lines[i++])))
      out.push('<p>' + para.join('<br>') + '</p>')
    }
    return out.join('')
  }

  // One question file → { title, items }. An item is a card (X-Q###) or a Rapid row (X-R###).
  function parseFile(name, text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n')
    var section = name.replace(/\.md$/, '')
    var title = ((lines[0] || '').replace(/^#\s*/, '') || section)
    var items = [], rapidAns = {}, inFence = false, cur = null
    function close() {
      if (!cur) return
      var body = cur.lines.join('\n')
      var a = body.indexOf('<details><summary>✅ Answer</summary>')
      var answer = ''
      if (a >= 0) {
        var end = body.indexOf('</details>', a)
        answer = body.slice(a + '<details><summary>✅ Answer</summary>'.length, end < 0 ? undefined : end).trim()
        body = body.slice(0, a)
      }
      var meta = {}
      body = body.split('\n').filter(function (l) {
        var m1 = /First asked: (\S+) · Drill (\S+) · (.+) · concept (\S+)/.exec(l)
        var m2 = /Grade: (\S+) · Times asked: (\d+) · Last practised: (\S+)/.exec(l)
        if (m1) { meta.date = m1[1]; meta.drill = m1[2]; meta.round = m1[3]; meta.concept = m1[4]; return false }
        if (m2) { meta.grade = m2[1]; meta.times = +m2[2]; meta.last = m2[3]; return false }
        return true
      }).join('\n').replace(/^\s*❓\s*/m, '').trim()
      items.push({ id: cur.id, kind: 'card', section: section, redo: /redo/.test(cur.marks), core: /core/.test(cur.marks),
        grade: meta.grade || '', times: meta.times || 0, last: meta.last || meta.date || '', round: meta.round || '',
        concept: meta.concept || '', question: body, answer: answer })
      cur = null
    }
    lines.forEach(function (l) {
      if (/^```/.test(l) && !cur) { inFence = !inFence; return }
      if (inFence) return   // the card-shape example in the file header
      var c = /^### ([A-Z]+-Q\d+)(.*)$/.exec(l)
      if (c) { close(); cur = { id: c[1], marks: c[2], lines: [] }; return }
      if (/^## /.test(l)) { close(); return }
      var r = /^\| ([A-Z]+-R\d+)([^|]*?) \| (\S+) \| ([^|]+?) \| (\S+) \| (\S+) \| (\d+) \| (.*) \|\s*$/.exec(l)
      if (r && !cur) {
        items.push({ id: r[1], kind: 'rapid', section: section, redo: /🔁/.test(r[2]) || BAD.indexOf(r[6]) >= 0, core: /⭐/.test(r[2]),
          grade: r[6] === '–' ? '' : r[6], times: +r[7], last: r[3], round: 'Rapid · Drill ' + r[4].trim(), concept: r[5],
          question: r[8].replace(/^(🆕|🔁)\s*/, ''), answer: '' })
        return
      }
      var ra = /^- \*\*([A-Z]+-R\d+)\*\* · (.*)$/.exec(l)
      if (ra) { rapidAns[ra[1]] = ra[2]; return }
      if (cur) cur.lines.push(l)
    })
    close()
    items.forEach(function (it) { if (it.kind === 'rapid') it.answer = rapidAns[it.id] || '' })
    return { section: section, title: title, items: items }
  }

  // Filters: one named state object, read by match().
  function match(it, f) {
    if (f.section !== 'all' && it.section !== f.section) return false
    if (f.pile === 'redo' && !it.redo) return false
    if (f.pile === 'core' && !it.core) return false
    if (f.kind !== 'all' && it.kind !== f.kind) return false
    if (f.grade !== 'all' && it.grade !== f.grade) return false
    if (f.q) {
      var hay = (it.id + ' ' + it.concept + ' ' + it.question + ' ' + it.answer).toLowerCase()
      if (hay.indexOf(f.q.toLowerCase()) < 0) return false
    }
    return true
  }

  function creds(ls) {
    try { return { token: ls.getItem('tracker-sync-token'), login: ls.getItem('tracker-sync-login') } } catch (e) { return {} }
  }

  // Load every question file. Resolves { state, files?, msg? }, state = 'locked' | 'noaccess' | 'error' | 'ok'.
  function load(deps) {
    var c = creds(deps.localStorage)
    if (!c.token || c.login !== OWNER) return Promise.resolve({ state: 'locked' })
    var h = { Authorization: 'token ' + c.token, Accept: 'application/vnd.github+json' }
    var raw = { Authorization: 'token ' + c.token, Accept: 'application/vnd.github.raw' }
    return deps.fetch(API + '/repos/' + REPO + '/contents/' + DIR, { headers: h })
      .then(function (r) {
        if (r.status === 404 || r.status === 403) return { state: 'noaccess' }
        if (r.status === 401) return { state: 'error', msg: 'Your sign-in expired. Sign out and sign in with GitHub again.' }
        if (!r.ok) return { state: 'error', msg: 'GitHub answered ' + r.status + '.' }
        return r.json().then(function (list) {
          var mds = (list || []).filter(function (f) { return f && f.type === 'file' && /\.md$/.test(f.name) })
          return Promise.all(mds.map(function (f) {
            return deps.fetch(API + '/repos/' + REPO + '/contents/' + DIR + '/' + encodeURIComponent(f.name), { headers: raw })
              .then(function (r2) { if (!r2.ok) throw new Error(f.name + ': ' + r2.status); return r2.text() })
              .then(function (t) { return parseFile(f.name, t) })
          })).then(function (files) { return { state: 'ok', files: files } })
        })
      })
      .catch(function (e) { return { state: 'error', msg: 'Could not reach GitHub (' + e.message + ').' } })
  }


  // When GitHub says no (404/403), find out why, in plain words. Only metadata is read: the
  // sign-in type (from the token's prefix, never shown), and the app's installations.
  function diagnose(deps) {
    var c = creds(deps.localStorage)
    var t = c.token || ''
    if (/^gho_/.test(t)) return Promise.resolve(['❌ You are signed in through the old OAuth app, which can only read your gist. Sign out and sign in again. If this line stays, the GitHub App keys are missing in Vercel.'])
    if (!/^ghu_/.test(t)) return Promise.resolve(['❌ This browser uses a pasted token (⚙). Sign out and use Sign in with GitHub instead.'])
    var h = { Authorization: 'token ' + t, Accept: 'application/vnd.github+json' }
    var lines = ['✅ Signed in through the GitHub App.']
    return deps.fetch(API + '/user/installations', { headers: h })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('installations ' + r.status)) })
      .then(function (d) {
        var inst = (d && d.installations) || []
        if (!inst.length) { lines.push('❌ The app is not installed on your account: GitHub → Settings → Applications → Install.'); return lines }
        return Promise.all(inst.map(function (i) {
          return deps.fetch(API + '/user/installations/' + i.id + '/repositories?per_page=100', { headers: h })
            .then(function (r) { return r.ok ? r.json() : { repositories: [] } })
            .then(function (rs) {
              var has = ((rs && rs.repositories) || []).some(function (x) { return x.full_name === REPO })
              var perm = (i.permissions && i.permissions.contents) || 'none'
              lines.push((has ? '✅' : '❌') + ' Installed on ' + esc((i.account && i.account.login) || '?') + ': ' + (has ? 'sd-quiz-private is included' : 'sd-quiz-private is NOT in its repositories') + '.')
              lines.push((perm === 'none' ? '❌' : '✅') + ' Contents permission: ' + esc(perm) + (perm === 'none' ? ' (set Read-only in the app, then accept it under Settings → Applications)' : '') + '.')
            })
        })).then(function () { return lines })
      })
      .catch(function (e) { lines.push('⚠️ Could not check installations (' + esc(e.message) + ').'); return lines })
  }

  function cardHtml(it) {
    var marks = (it.redo ? '<span class="pill redo">🔁 redo</span>' : '') + (it.core ? '<span class="pill core">⭐ core</span>' : '')
    var meta = [it.round, it.concept && it.concept !== '–' ? it.concept : '', it.times ? '×' + it.times : '', it.last].filter(Boolean).map(esc).join(' · ')
    return '<article class="q" data-id="' + esc(it.id) + '">' +
      '<div class="q-head"><span class="q-id">' + esc(it.id) + '</span>' + (it.grade ? '<span class="grade">' + esc(it.grade) + '</span>' : '') + marks +
      '<span class="q-meta">' + meta + '</span></div>' +
      '<div class="q-body">' + md(it.question) + '</div>' +
      (it.answer ? '<details class="ans"><summary>✅ Answer</summary><div class="a-body">' + md(it.answer) + '</div></details>'
        : '<p class="none">No saved answer yet.</p>') +
      '</article>'
  }

  root.MyQuestions = { OWNER: OWNER, REPO: REPO, md: md, parseFile: parseFile, match: match, load: load, diagnose: diagnose, cardHtml: cardHtml, esc: esc }
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MyQuestions

  // ─── Page wiring (browser only) ──────────────────────────────────────────────
  if (typeof document === 'undefined' || !document.getElementById('mq-app')) return
  var $ = function (id) { return document.getElementById(id) }
  var all = [], titles = {}
  var f = { section: 'all', pile: 'all', kind: 'all', grade: 'all', q: '' }
  var shuffled = null

  function status(html) { $('mq-status').innerHTML = html; $('mq-status').hidden = !html }
  function render() {
    var list = all.filter(function (it) { return match(it, f) })
    if (shuffled) list.sort(function (a, b) { return (shuffled[a.id] || 0) - (shuffled[b.id] || 0) })
    $('mq-count').textContent = list.length + ' of ' + all.length + ' questions'
    $('mq-list').innerHTML = list.length ? list.map(cardHtml).join('') : '<p class="none">Nothing matches these filters.</p>'
  }
  function chips(id, key, opts) {
    var box = $(id)
    box.innerHTML = opts.map(function (o) {
      return '<button type="button" data-v="' + esc(o[0]) + '" aria-pressed="' + (f[key] === o[0]) + '">' + esc(o[1]) + '</button>'
    }).join('')
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return
      f[key] = b.getAttribute('data-v')
      box.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)) })
      render()
    })
  }

  status('Loading your questions from the private repo…')
  load({ localStorage: localStorage, fetch: fetch.bind(window) }).then(function (res) {
    if (res.state === 'locked') return status('🔒 This page is private. Sign in with GitHub as the owner to see it.')
    if (res.state === 'noaccess') {
      var head = '🔑 <b>No access to the private repo yet.</b> In your GitHub App settings, give it <b>Contents: Read-only</b>, install it on <code>' + esc(REPO) + '</code>, then sign out of the hub and sign in again.'
      status(head + '<p class="none">Checking why…</p>')
      return diagnose({ localStorage: localStorage, fetch: fetch.bind(window) }).then(function (lines) {
        status(head + '<ul class="diag">' + lines.map(function (l) { return '<li>' + l + '</li>' }).join('') + '</ul>')
      })
    }
    if (res.state === 'error') return status('⚠️ ' + esc(res.msg))
    status('')
    res.files.forEach(function (file) { titles[file.section] = file.title; all = all.concat(file.items) })
    var secs = res.files.map(function (x) { return [x.section, x.section] })
    chips('mq-sec', 'section', [['all', 'All sections']].concat(secs))
    chips('mq-pile', 'pile', [['all', 'All'], ['redo', '🔁 Redo'], ['core', '⭐ Core']])
    chips('mq-kind', 'kind', [['all', 'All types'], ['card', '🧩 Scenario'], ['rapid', '⚡ Rapid']])
    chips('mq-grade', 'grade', [['all', 'Any grade'], ['✅', '✅'], ['⚠️', '⚠️'], ['🔧', '🔧'], ['⏭️', '⏭️']])
    $('mq-tools').hidden = false
    render()
  })
  $('mq-search').addEventListener('input', function (e) { f.q = e.target.value.trim(); render() })
  $('mq-shuffle').addEventListener('click', function () {
    shuffled = shuffled ? null : all.reduce(function (m, it) { m[it.id] = Math.random(); return m }, {})
    $('mq-shuffle').setAttribute('aria-pressed', String(!!shuffled)); render()
  })
  $('mq-reveal').addEventListener('click', function () {
    var ds = document.querySelectorAll('details.ans'), open = [].some.call(ds, function (d) { return !d.open })
    ds.forEach(function (d) { d.open = open })
  })
  // Follow the hub's theme ('dsa-theme', same origin).
  try {
    var t = localStorage.getItem('dsa-theme') || 'dark'
    if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t
    window.addEventListener('storage', function (e) { if (e.key === 'dsa-theme' && e.newValue) document.documentElement.dataset.theme = e.newValue })
  } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis)
