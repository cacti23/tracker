/* 💯 Drill (was 🔒 My questions, merged with 💯 100 Drill on 2026-12-22): Adi's one system design question
   bank, to browse and practise, for the owner only. Sets climb 🗺️ Map → 🧠 Why → ⚖️ Decide → 🏗️ Build.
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
  var BAD = ['⚠️', '🔧', '⏭️']   // grades that count as a miss (same rule as the drill bank); ❌ is this page's own miss

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }
  // Inline marks on already-escaped text: `code`, **bold**, *italic*, [links](https://…) and bare
  // https:// URLs (they showed as raw text, Adi 2026-12-05). Code spans are cut out first, so a URL
  // or a * inside code stays as written. Only http(s) links, so a card can never carry javascript:.
  function inline(s) {
    // Code spans are set aside first, so bold or italics may run across one (Adi, 2026-12-22: "**… `/api/*` …**"
    // showed its asterisks) and a * inside code never starts italics.
    var codes = []
    s = s.replace(/`[^`]+`/g, function (c) { codes.push(c.slice(1, -1)); return '\u0000' + (codes.length - 1) + '\u0000' })
    return s
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(^|[\s(])(https?:\/\/[^\s<)]*[^\s<).,;:!?])/g, function (m, text, href, pre, bare) {
        return href ? '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + text + '</a>'
          : pre + '<a href="' + bare + '" target="_blank" rel="noopener noreferrer">' + bare + '</a>'
      })
      .replace(/\*\*((?:[^*]|\*(?!\*))+)\*\*/g, '<strong>$1</strong>')   // may hold *italics*
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/\u0000(\d+)\u0000/g, function (m, i) { return '<code>' + codes[+i] + '</code>' })
  }
  // A small Markdown subset, enough for the cards: paragraphs, lists, tables, quotes, code fences,
  // headings. Everything is escaped first, so the repo's text can never inject HTML.
  function md(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n'), out = [], i = 0
    while (i < lines.length) {
      var l = lines[i]
      if (/^```/.test(l)) {
        // The fence's language (```sql) lets Prism colour the block; an unknown name stays plain.
        var lang = (l.slice(3).trim().match(/^[\w+-]+/) || [''])[0].toLowerCase(), code = []; i++
        while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++])
        var cls = lang ? ' class="language-' + esc(lang) + '"' : ''
        i++; out.push('<pre' + cls + '><code' + cls + '>' + esc(code.join('\n')) + '</code></pre>'); continue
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
      // Real headings: # and ## read as section titles, ### and below as sub-titles.
      if (/^#{1,6}\s/.test(l)) { var hn = l.match(/^#+/)[0].length <= 2 ? 'h4' : 'h5'; out.push('<' + hn + ' class="h">' + inline(esc(l.replace(/^#+\s*/, ''))) + '</' + hn + '>'); i++; continue }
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
    var items = [], rapidAns = {}, inFence = false, cur = null, lastRa = null
    // 🧭 Article flow (Adi, 2026-12-28): a topic whose header says so drills right after its lesson. Its Rapid
    // rows are 🗺️ Map rows, written in the article's order, so a set keeps that order (see ladder).
    var flow = /🧭 Article flow/.test(lines.slice(0, 12).join('\n'))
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
        // Drill and Quiz cards share one shape; the second word says which mode asked it.
        var m1 = /First asked: (\S+) · (?:Drill|Quiz) (\S+) · (.+) · concept (\S+)/.exec(l)
        var m2 = /Grade: (\S+) · Times asked: (\d+) · Last practised: (\S+)/.exec(l)
        if (m1) { meta.date = m1[1]; meta.drill = m1[2]; meta.round = m1[3]; meta.concept = m1[4]; return false }
        if (m2) { meta.grade = m2[1]; meta.times = +m2[2]; meta.last = m2[3]; return false }
        return true
      }).join('\n').replace(/^\s*❓\s*/m, '').trim()
      items.push({ id: cur.id, kind: 'card', section: section, drill: meta.drill || '', redo: /redo/.test(cur.marks), core: /core/.test(cur.marks),
        grade: meta.grade && meta.grade !== '–' ? meta.grade : '', times: meta.times || 0, last: meta.last || meta.date || '', round: meta.round || '',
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
          grade: r[6] === '–' ? '' : r[6], times: +r[7], last: r[3], round: (flow ? 'Map' : 'Rapid') + ' · Drill ' + r[4].trim(), concept: r[5],
          // A Map question may need lines of its own (two options, a JSON block): <br> in its cell starts a new line.
          question: r[8].replace(/^(🆕|🔁)\s*/, '').replace(/<br\s*\/?>/gi, '\n'), answer: '', flow: flow, seq: items.length,
          scene: /🎬/.test(r[2]) ? section + '|' + sceneOf(r[8]) : '' })
        return
      }
      var ra = /^- \*\*([A-Z]+-R\d+)\*\* · (.*)$/.exec(l)
      if (ra) { rapidAns[ra[1]] = ra[2]; lastRa = ra[1]; return }
      // A Map answer goes on over the lines indented under it: numbered points, one idea a line (Adi, 2026-12-31).
      if (lastRa && !cur && /^ {2}/.test(l)) { rapidAns[lastRa] += '\n' + l.slice(2); return }
      lastRa = null
      if (cur) cur.lines.push(l)
    })
    close()
    items.forEach(function (it) { if (it.kind === 'rapid') it.answer = rapidAns[it.id] || '' })
    // Drill 0 (the merged 100 Drill) reuses one chain number for different stories, so in ID order
    // each step 1 starts a new chain. A flow topic numbers each chain once, and a 🔍 Dig chain may open with an
    // older card whose ID is higher than its later steps', so there the number alone is the chain.
    var num = function (it) { return +(/\d+$/.exec(it.id) || [0])[0] }, runs = {}
    if (!flow) items.filter(chainOf).sort(function (a, b) { return num(a) - num(b) }).forEach(function (it) {
      var c = chainOf(it)
      runs[c.key] = (runs[c.key] || 0) + (c.step === 1 || !runs[c.key] ? 1 : 0)
      it.chain = c.key + '#' + runs[c.key]
    })
    return { section: section, title: title, items: items }
  }

  // Question type, four rungs. The article flow (2026-12-28) renamed them: R 🗺️ Map (was ⚡ Rapid) · C 🧠 Why
  // (🟢 Recall) · X ⚖️ Decide (🟡 Connect) · S 🏗️ Build (🔴 Scenario). Older topics keep their round names
  // ("Recall 3", "Connect 2", "Chain 1·4") and sit on the same rungs; flow topics write "Why 3", "Decide 2", "Build 1·4",
  // and "Dig 2·3" for a 🔍 Dig chain: a Why card followed by the interviewer's next, deeper questions (a Why-rung chain).
  var TYPES = [['R', '🗺️ Map'], ['C', '🧠 Why'], ['X', '⚖️ Decide'], ['S', '🏗️ Build']]
  function typeOf(it) {
    if (it.kind === 'rapid') return 'R'
    var r = it.round || ''
    return /^(Connect|Decide)/.test(r) ? 'X' : /^(Chain|Deep|Build)/.test(r) ? 'S' : 'C'
  }
  // A chain is one scenario told over steps that build on each other ("Chain 2·3", "Chain 2 step 3 of 10";
  // "Chain 1 story" retells the whole thing, so it goes last). Drills reuse chain numbers, so a chain is
  // file + drill + number (parseFile splits a number used twice). Step 1 sets the scene the later steps lean on.
  var STORY = 1e9
  function chainOf(it) {
    var m = it.kind === 'card' && /^(Chain|Build|Dig) (\d+)(?:·(\d+)| step (\d+)| (story))/.exec(it.round || '')
    if (!m) return null
    // Dig chains number from 1 like Build chains, so the family is part of the key (Dig 1 ≠ Build 1).
    var fam = m[1] === 'Dig' ? 'dig' : 'build'
    return { key: it.chain || it.section + '|' + (it.drill || '') + '|' + (fam === 'dig' ? 'dig' : '') + m[2], n: +m[2], fam: fam,
      step: m[5] ? STORY : +(m[3] || m[4]) }
  }
  function byStep(a, b) { return chainOf(a).step - chainOf(b).step }
  // 🎬 A Map scene: Map rows that walk one article example (Discord, Ticketmaster) carry 🎬 and share their stop
  // ("🧭 13/15 Ticketmaster"). Each row opens with its own setup, and the rows come together, like a chain's steps.
  function sceneOf(q) { var m = /🧭\s*\d+\/\d+\s+([^·]+)·/.exec(q || ''); return m ? m[1].trim() : '' }
  // What must come together in a set: a chain (all its steps) or a Map scene (all its rows). '' for a lone card.
  function groupOf(it) { var c = chainOf(it); return c ? c.key : it.scene || '' }
  function groupStep(it) { var c = chainOf(it); return c ? c.step : it.seq || 0 }
  // list with every chain or scene it touches made whole from items, each group in its order. A test never
  // serves one step alone: a step without the ones before it has lost its context (Adi, 2026-12-23 and 2026-12-31).
  function whole(list, items) {
    var out = [], seen = {}, idx = {}
    ;(items || list).forEach(function (it) { var g = groupOf(it); if (g) (idx[g] = idx[g] || []).push(it) })
    list.forEach(function (it) {
      var g = groupOf(it)
      if (!g) { out.push(it); return }
      if (seen[g]) return
      seen[g] = true
      var all = (idx[g] || [it]).slice().sort(function (a, b) { return groupStep(a) - groupStep(b) })
      out = out.concat(all)
    })
    return out
  }
  // Every chain with a step in list, in list order; each comes back whole from items, in story order.
  function chains(list, items) {
    var keys = [], steps = {}
    list.forEach(function (it) { var c = chainOf(it); if (c && !steps[c.key]) { steps[c.key] = []; keys.push(c.key) } })
    items.forEach(function (it) { var c = chainOf(it); if (c && steps[c.key]) steps[c.key].push(it) })
    return keys.map(function (k) { return steps[k].sort(byStep) })
  }
  // The chain to practise next, by the same bands as smartPick (due misses, never asked, due, the rest),
  // first in lesson order inside a band. not: the chain just done, so ▶ Next chain moves on.
  function chainPick(list, items, now, not) {
    var due = function (it) { return dueIn(it, now) <= 0 }
    var band = function (c) { return c.some(function (it) { return it.redo && due(it) }) ? 0 : c.some(function (it) { return !it.times }) ? 1 : c.some(due) ? 2 : 3 }
    var cs = chains(list, items)
    var rest = cs.filter(function (c) { return chainOf(c[0]).key !== not })
    var a = (rest.length ? rest : cs).map(function (c, i) { return { c: c, b: band(c), i: i } })
    a.sort(function (x, y) { return x.b - y.b || x.i - y.i })
    return a.length ? a[0].c : []
  }
  // A set climbs the rungs (Map → Why → Decide → Build); inside a rung the picked order stays, except that
  // each chain's steps sit together in story order where its first step was picked (a step builds on the last),
  // and a flow topic's Map rows sit together in file order, so they walk the article and a 🎬 scene stays whole.
  function ladder(list) {
    var a = list.map(function (it, i) {
      var map = it.kind === 'rapid' && it.flow
      return { it: it, i: i, r: 'RCXS'.indexOf(typeOf(it)), g: map ? 'map|' + it.section : groupOf(it), s: map ? it.seq : groupStep(it) }
    })
    var first = {}
    a.forEach(function (x) { if (x.g && !(x.g in first)) first[x.g] = x.i })
    a.sort(function (x, y) {
      if (x.r !== y.r) return x.r - y.r
      var px = x.g ? first[x.g] : x.i, py = y.g ? first[y.g] : y.i
      return px - py || (x.g ? x.s - y.s : 0) || x.i - y.i
    })
    return a.map(function (x) { return x.it })
  }
  // Topic files in Recommended flow order, grouped and numbered like the notes' 🧭 sidebar: Part → section
  // (its number) → lesson. Rank is the place in that flow, so Load balancing follows Networking Essentials
  // (Adi, 2026-12-22: it sorted first by name). No Common Patterns section: it only describes patterns, and
  // Bitly is a Scaling Reads review (Adi, 2026-12-29).
  var P1 = 'Part 1 · Fundamentals', P2 = 'Part 2 · The Patterns'
  var SECS = {
    '02': [P1, '02 · Foundations'], '03': [P1, '03 · Thinking in Scale'],
    '04': [P2, '04 · Scaling Reads'], '05': [P2, '05 · Scaling Writes'], '06': [P2, '06 · Real-time Updates'],
    '07': [P2, '07 · Dealing with Contention'], '08': [P2, '08 · Multi-step Processes'],
  }
  var FLOW = [
    ['net-request', '02', 'Networking Essentials'], ['load-balancing', '02', 'Networking: load balancing'],
    ['api-design', '02', 'API Design'], ['api-protocols', '02', 'API Design: protocols'],
    ['dm-databases', '02', 'Data Modeling'], ['schema-framework', '02', 'Data Modeling: schema'],
    ['indexing', '02', 'Database Indexing'],
    ['caching', '03', 'Caching'], ['sharding', '03', 'Sharding'], ['hashing-cap', '03', 'Consistent Hashing & CAP'],
    ['numbers', '03', 'Numbers to Know'],
    ['bitly-patterns', '04', 'Review: Bitly'], ['scaling-reads', '04', 'Scaling Reads'], ['postgres', '04', 'PostgreSQL'], ['redis', '04', 'Redis'],
    ['news-aggregator', '04', 'News Aggregator'],
    ['scaling-writes', '05', 'Scaling Writes'], ['kafka', '05', 'Kafka'], ['cassandra', '05', 'Cassandra'],
    ['ad-click-aggregator', '05', 'Review: Ad Click Aggregator'],
    ['fb-live-comments', '06', 'Review: FB Live Comments'], ['realtime-failures', '06', 'Real-time Updates'], ['whatsapp', '06', 'WhatsApp'],
    ['ticketmaster', '07', 'Review: Ticketmaster'], ['contention', '07', 'Dealing with Contention'], ['online-auction', '07', 'Online Auction'],
    ['multi-step', '08', 'Multi-step Processes'], ['payment-system', '08', 'Payment System'],
  ]
  var LESSONS = {}   // file stem → { rank, tag, name, part, sec }
  FLOW.forEach(function (r, i) { LESSONS[r[0]] = { rank: i, tag: r[1], name: r[2], part: SECS[r[1]][0], sec: SECS[r[1]][1] } })
  function lessonOrder(files) {
    // Files not in the flow go last, by name.
    var key = function (f) { var l = LESSONS[f.section]; return [l ? l.rank : FLOW.length, f.section] }
    return files.slice().sort(function (a, b) {
      var x = key(a), y = key(b)
      return x[0] !== y[0] ? x[0] - y[0] : (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0)
    })
  }

  // 💯 100 Drill (v792, one day) kept its grades under its own IDs in 'sd-drill100-v1'. Its questions now
  // sit in this bank, so carry each grade over once through practice/id-map.json (old ID → bank ID, in the
  // private repo: IDs only) and drop the old key. Resolves the number of grades carried over.
  var OLD_KEY = 'sd-drill100-v1'
  function migrateDrill100(deps) {
    var ls = deps.localStorage, old
    try { old = JSON.parse(ls.getItem(OLD_KEY) || 'null') } catch (e) { old = null }
    if (!old || !Object.keys(old).length) return Promise.resolve(0)
    var c = creds(ls)
    if (!c.token || c.login !== OWNER) return Promise.resolve(0)
    return deps.fetch(API + '/repos/' + REPO + '/contents/practice/id-map.json', { headers: { Authorization: 'token ' + c.token, Accept: 'application/vnd.github.raw' } })
      .then(function (r) { return r.ok ? r.json() : null })
      .then(function (map) {
        if (!map) return 0
        var p = readPractice(ls), n = 0
        Object.keys(old).forEach(function (id) {
          var to = map[id], o = old[id]
          if (!to || !o || !o.g) return
          var r = p[to]
          if (r && r.last && r.last > o.last) return   // already practised here since: that grade wins
          p[to] = { g: o.g, n: (r ? r.n || 0 : 0) + (o.n || 1), u: (r ? unsaved(r) : 0) + (o.n || 1), last: o.last }
          n++
        })
        savePractice(ls, p)
        try { ls.removeItem(OLD_KEY) } catch (e) {}
        return n
      })
      .catch(function () { return 0 })
  }

  // Filters: one named state object, read by match().
  function match(it, f) {
    if (f.section !== 'all' && it.section !== f.section) return false
    if (f.pile === 'redo' && !it.redo) return false
    if (f.pile === 'core' && !it.core) return false
    if (f.pile === 'due' && dueIn(it, f.now) > 0) return false
    if (f.kind !== 'all' && it.kind !== f.kind) return false
    if (f.type && f.type !== 'all' && typeOf(it) !== f.type) return false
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
  // A GitHub App sign-in token (ghu_) dies after 8 hours, and only js/sync.js renewed it. This page
  // doesn't load sync.js, so an open Drill tab outlived its token: every save got 401 and every retry
  // sent the same dead token (Adi, 2026-12-28). Renew the way sync.js does: same keys and the same
  // Web Lock, because GitHub replaces the refresh token on each use and two tabs must not race.
  var EXPIRES_KEY = 'tracker-sync-expires', RENEW_EARLY_MS = 5 * 60 * 1000
  function canRenew(ls) { return /^ghu_/.test(creds(ls).token || '') }
  function needsRenew(ls) {
    var at = 0
    try { at = Number(ls.getItem(EXPIRES_KEY)) || 0 } catch (e) {}
    return canRenew(ls) && at > 0 && Date.now() > at - RENEW_EARLY_MS
  }
  // Resolves true when a usable token is stored.
  function renewToken(deps) {
    var ls = deps.localStorage, before = creds(ls).token
    function run() {
      if (creds(ls).token !== before && !needsRenew(ls)) return Promise.resolve(true)   // another tab renewed
      return deps.fetch('/api/github-oauth?action=refresh', { method: 'POST', credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
        if (!r || !r.ok) return false
        return r.json().then(function (b) {
          if (!b || typeof b.access_token !== 'string' || !b.access_token) return false
          ls.setItem('tracker-sync-token', b.access_token)
          if (Number(b.expires_in) > 0) ls.setItem(EXPIRES_KEY, String(Date.now() + Number(b.expires_in) * 1000))
          else ls.removeItem(EXPIRES_KEY)
          return true
        })
      }).catch(function () { return false })
    }
    var locks = root.navigator && root.navigator.locks
    return locks && typeof locks.request === 'function' ? locks.request('tracker-token-refresh', run) : run()
  }
  function freshToken(deps) { return needsRenew(deps.localStorage) ? renewToken(deps) : Promise.resolve(true) }

  // Load every question file. Resolves { state, files?, msg? }, state = 'locked' | 'noaccess' | 'error' | 'ok'.
  function load(deps) {
    var c = creds(deps.localStorage)
    if (!c.token || c.login !== OWNER) return Promise.resolve({ state: 'locked' })
    var h, raw
    return freshToken(deps).then(function () {
      c = creds(deps.localStorage)
      h = { Authorization: 'token ' + c.token, Accept: 'application/vnd.github+json' }
      raw = { Authorization: 'token ' + c.token, Accept: 'application/vnd.github.raw' }
      return deps.fetch(API + '/repos/' + REPO + '/contents/' + DIR, { headers: h })
    })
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

  // ─── Practice (self-grading on this page) ────────────────────────────────────
  // Results live in localStorage 'sd-quiz-practice-v1' as { ID: { g, n, last } }: the latest
  // self-grade, how many times practised here, and the local date. Only IDs and grades, never
  // question text, so the hub's gist sync (BACKUP_KEYS in js/notebook/main.js) can carry it.
  var PKEY = 'sd-quiz-practice-v1'
  var GRADES = [['✅', '✅ Got it'], ['⚠️', '⚠️ Partly'], ['❌', '❌ Missed']]
  // Spaced revision: a question comes back after a gap that grows with how well it went.
  // Misses return tomorrow, ⚠️ in 3 days, ✅ in 7, and ✅ again (3+ times) in 14. Never asked = due now.
  function dueIn(it, now) {
    if (!it.times) return 0
    var gap = it.grade === '✅' ? (it.times >= 3 ? 14 : 7) : it.grade === '⚠️' ? 3 : 1
    var d = daysSince(it.last, now)
    return d === Infinity ? 0 : gap - d
  }

  function readPractice(ls) { try { return JSON.parse(ls.getItem(PKEY) || '{}') || {} } catch (e) { return {} } }
  function savePractice(ls, p) { try { ls.setItem(PKEY, JSON.stringify(p)) } catch (e) {} }
  function today(d) { return root.LocalDate.key(d) }   // js/dates.js: the local day, not UTC
  // u = grades not yet written into the repo card (older records predate write-back: all of n).
  function unsaved(r) { return r.u == null ? (r.n || 0) : r.u }
  function record(p, id, g, day) {
    var r = p[id] || { n: 0, u: 0 }
    p[id] = { g: g, n: (r.n || 0) + 1, u: unsaved(r) + 1, last: day }
    return p
  }
  // The question as it stands now: the repo card, with this page's newer self-grade on top.
  // A newer drill result in the repo (later Last practised) wins again.
  function withPractice(it, p) {
    var r = p[it.id]
    if (!r || (it.last && r.last < it.last)) return it
    var o = {}
    for (var k in it) o[k] = it[k]
    o.grade = r.g; o.last = r.last; o.times = (it.times || 0) + unsaved(r)   // saved grades are already in the card's count
    o.redo = r.g !== '✅'
    o.practised = r
    return o
  }
  function daysSince(day, now) {
    if (!day || !/^\d{4}-\d\d-\d\d$/.test(day)) return Infinity
    return Math.round((new Date(now + 'T00:00') - new Date(day + 'T00:00')) / 864e5)
  }

  // "A) text" lines become pickable options; the rest stays the question.
  function parseOptions(text) {
    var opts = [], stem = []
    String(text || '').split('\n').forEach(function (l) {
      var m = /^\s*([A-F])\)\s+(.+)$/.exec(l)
      if (m) opts.push({ k: m[1], text: m[2] }); else stem.push(l)
    })
    // The drill's own "**Q12**" label means nothing outside that drill, so it is dropped.
    stem = stem.filter(function (l) { return !/^\s*(\*\*)?Q\d+[a-z]?(\*\*)?\s*$/.test(l) })
    return opts.length >= 2 ? { stem: stem.join('\n'), options: opts } : { stem: stem.join('\n'), options: [] }
  }
  // The picked letter, when the answer opens with it ("**B. Postgres…").
  function answerKey(answer) {
    var m = /^\s*\*\*([A-F])[.):\s]/.exec(String(answer || ''))
    return m ? m[1] : ''
  }
  // N questions in random order (rnd is injectable for tests).
  function pickSession(list, n, rnd) {
    var a = list.slice(), r = rnd || Math.random
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t }
    return a.slice(0, n)
  }

  // ─── Write-back: page grades go into the private repo's cards ────────────────
  // One record of every grade, so the drill thread (which reads only the repo) sees page misses too.
  // ❌ is written as the drill's 🔧 (missed), so the repo keeps one grade vocabulary.
  function repoGrade(g) { return g === '❌' ? '🔧' : g }
  // Unsaved grades of questions still in the bank. A grade for a question the bank dropped (the Drill
  // review, sd-quiz-private #50/#51, removed ~500) has no card to go into, so counting it read as
  // "1 grade waiting" forever (Adi, 2026-12-28). Its record stays on this device.
  function waiting(p, items) {
    var inBank = {}
    items.forEach(function (it) { inBank[it.id] = true })
    return Object.keys(p).reduce(function (n, k) { return n + (inBank[k] ? unsaved(p[k]) : 0) }, 0)
  }
  // Apply { ID: { g, u, last } } to one question file's text. Returns { text, done: [ids] }.
  function applyGrades(text, grades) {
    var lines = String(text).split('\n'), done = [], fence = false
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i]
      if (/^```/.test(l)) { fence = !fence; continue }
      if (fence) continue
      var c = /^### ([A-Z]+-Q\d+)(.*)$/.exec(l)
      if (c && grades[c[1]]) {
        var gr = grades[c[1]], core = /core/.test(c[2])
        lines[i] = '### ' + c[1] + (gr.g !== '✅' ? ' · 🔁 redo' : '') + (core ? ' · ⭐ core' : '')
        for (var j = i + 1; j < Math.min(i + 4, lines.length); j++) {
          var m = /^(.*)Grade: (\S+) · Times asked: (\d+) · Last practised: (\S+)(.*)$/.exec(lines[j])
          if (m) { lines[j] = m[1] + 'Grade: ' + repoGrade(gr.g) + ' · Times asked: ' + (+m[3] + gr.u) + ' · Last practised: ' + gr.last + m[5]; done.push(c[1]); break }
        }
        continue
      }
      var r = /^\| ([A-Z]+-R\d+)([^|]*?) \| (\S+) \| ([^|]+?) \| (\S+) \| (\S+) \| (\d+) \| (.*) \|\s*$/.exec(l)
      if (r && grades[r[1]]) {
        var g2 = grades[r[1]], marks = (/⭐/.test(r[2]) ? ' ⭐' : '') + (g2.g !== '✅' ? ' 🔁' : '')
        lines[i] = '| ' + r[1] + marks + ' | ' + r[3] + ' | ' + r[4] + ' | ' + r[5] + ' | ' + repoGrade(g2.g) + ' | ' + (+r[7] + g2.u) + ' | ' + r[8] + ' |'
        done.push(r[1])
      }
    }
    return { text: lines.join('\n'), done: done }
  }
  function b64decode(b) { return decodeURIComponent(escape(atob(String(b).replace(/\s/g, '')))) }
  function b64encode(t) { return btoa(unescape(encodeURIComponent(t))) }

  // Push every unsaved page grade into its question file: one commit per file that changed.
  // items: the loaded questions (to know each ID's file).
  // Resolves { state: 'ok'|'none'|'noperm'|'auth'|'error', saved, status? }.
  function saveGrades(deps, items, renewed) {
    // renewed: falsy = not yet checked, true = token fresh, 'again' = renewed already (no second try),
    // 'dead' = renewal failed, so nothing is sent with the dead token.
    if (!renewed) {
      var tried = needsRenew(deps.localStorage)
      return freshToken(deps).then(function (ok) { return saveGrades(deps, items, !tried ? true : ok ? 'again' : 'dead') })
    }
    var c = creds(deps.localStorage)
    if (!c.token || c.login !== OWNER) return Promise.resolve({ state: 'none', saved: 0 })
    var p = readPractice(deps.localStorage), bySec = {}
    items.forEach(function (it) {
      var r = p[it.id]
      if (r && unsaved(r) > 0) (bySec[it.section] = bySec[it.section] || {})[it.id] = { g: r.g, u: unsaved(r), last: r.last }
    })
    var secs = Object.keys(bySec)
    if (!secs.length) return Promise.resolve({ state: 'none', saved: 0 })
    if (renewed === 'dead') return Promise.resolve({ state: 'auth', saved: 0 })
    var h = { Authorization: 'token ' + c.token, Accept: 'application/vnd.github+json' }
    var saved = 0
    // A failure with no HTTP status (the request never got an answer, or the answer couldn't be read)
    // carries what failed and where, so the page can say it (Adi, 2026-12-28: "no answer from GitHub"
    // alone told us nothing). no-store: a browser-cached copy would carry a stale sha.
    function why(step, sec) { return function (e) { throw e && (e.status || e.why) ? e : { status: 0, why: ((e && (e.message || e.name)) || String(e)) + ' · ' + step + ' ' + sec } } }
    function one(sec, retry) {
      var url = API + '/repos/' + REPO + '/contents/' + DIR + '/' + encodeURIComponent(sec + '.md')
      return deps.fetch(url, { headers: h, cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw { status: r.status }
        return r.json()
      }).catch(why('reading', sec)).then(function (f) {
        var res = applyGrades(b64decode(f.content), bySec[sec])
        if (!res.done.length) return
        var body = JSON.stringify({ message: 'Practice on the hub: ' + res.done.length + ' grade' + (res.done.length > 1 ? 's' : '') + ' (' + sec + ')', content: b64encode(res.text), sha: f.sha })
        return deps.fetch(url, { method: 'PUT', headers: h, body: body }).then(function (r) {
          if (r.status === 409 && !retry) return one(sec, true)   // the drill thread pushed meanwhile: re-read and re-apply
          if (!r.ok) throw { status: r.status }
          // Mark only what was sent as saved; a grade added while this ran stays unsaved.
          var now = readPractice(deps.localStorage)
          res.done.forEach(function (id) { if (now[id]) now[id].u = Math.max(0, unsaved(now[id]) - bySec[sec][id].u) })
          savePractice(deps.localStorage, now)
          saved += res.done.length
        })
      }).catch(why('saving', sec))
    }
    // One file that fails doesn't hold back the others; the first failure is what gets reported.
    var first = null
    return secs.reduce(function (pr, sec) { return pr.then(function () { return one(sec).catch(function (e) { first = first || e || { status: 0 } }) }) }, Promise.resolve())
      .then(function () { if (first) throw first; return { state: 'ok', saved: saved } })
      .catch(function (e) {
        var st = e && e.status
        if (st === 403 || st === 404) return { state: 'noperm', saved: saved }
        // 401: the token died (or was cancelled) though it looked fresh. Renew once and save the rest;
        // what was saved is already marked, so nothing goes up twice.
        if (st === 401 && renewed === true && canRenew(deps.localStorage)) {
          return renewToken(deps).then(function (ok) {
            if (!ok) return { state: 'auth', saved: saved }
            return saveGrades(deps, items, 'again').then(function (r) { r.saved += saved; return r })
          })
        }
        return st === 401 ? { state: 'auth', saved: saved } : { state: 'error', saved: saved, status: st || 0, why: (e && e.why) || '' }
      })
  }

  // "# 🗃️ Question bank · DM · `sd-dm-databases (data modeling: which database)`" → tag + name.
  function topicName(title, section) {
    var m = /\(([^)]+)\)/.exec(title || ''), t = /· ([A-Z]+) ·/.exec(title || '')
    var l = LESSONS[section]
    if (l) return { tag: l.tag, name: l.name, part: l.part, sec: l.sec }
    var name = m ? m[1] : section
    return { tag: t ? t[1] : '', name: name.charAt(0).toUpperCase() + name.slice(1) }
  }
  // One topic's numbers for its card: mastery = share of questions whose latest grade is ✅.
  function topicStats(items, now) {
    var s = { n: items.length, ok: 0, redo: 0, core: 0, due: 0, fresh: 0, last: '' }
    items.forEach(function (it) {
      if (it.grade === '✅') s.ok++
      if (it.redo) s.redo++
      if (it.core) s.core++
      if (dueIn(it, now) <= 0) s.due++
      if (it.times && it.last > s.last) s.last = it.last   // a never-asked question has no practice date
      if (!it.times) s.fresh++
    })
    s.pct = s.n ? Math.round(100 * s.ok / s.n) : 0
    return s
  }

  // A test that teaches: due misses first, then never-asked, then other due ones, then the rest; random inside each band.
  // A chain or a 🎬 Map scene comes in whole or not at all: all its steps, step 1 first, counted in n, with the band
  // of its most urgent step (Adi, 2026-12-31: "chain questions always come together"). items: the bank, so a step
  // in a filtered pool (🔁 Redo) still brings the steps around it. 🔗 Chain still practises one chain alone.
  function smartPick(list, n, now, rnd, items) {
    var band = function (it) { var due = dueIn(it, now) <= 0; return it.redo && due ? 0 : !it.times ? 1 : due ? 2 : 3 }
    var units = [], byG = {}
    pickSession(list, list.length, rnd).forEach(function (it, i) {
      var g = groupOf(it)
      if (g && byG[g]) { byG[g].b = Math.min(byG[g].b, band(it)); return }
      var u = { its: g ? whole([it], items || list) : [it], b: band(it), o: i }
      if (g) byG[g] = u
      units.push(u)
    })
    units.sort(function (x, y) { return x.b - y.b || x.o - y.o })
    var out = []
    units.forEach(function (u) { if (out.length + u.its.length <= n) out = out.concat(u.its) })
    // Only chains longer than the set: still give one whole, never an empty test.
    return out.length || !units.length ? out : units[0].its.slice()
  }

  // keys: show the 1/2/3 shortcut on each button (in a test, where the keys work).
  function gradeRow(id, cur, keys) {
    return '<div class="grade-row" data-id="' + esc(id) + '"><span>How did it go?</span>' + GRADES.map(function (g, i) {
      return '<button type="button" data-grade="' + g[0] + '" aria-pressed="' + (cur === g[0]) + '">' + (keys ? '<kbd>' + (i + 1) + '</kbd>' : '') + g[1] + '</button>'
    }).join('') + '</div>'
  }
  // ⏭ Skip in a test: the question goes to the back of the set, ungraded, so a stuck one waits
  // until the rest are done instead of costing a fake grade.
  // Skip only a lone card: a step of a chain or 🎬 scene with others of its group in the set would leave them out of order.
  function canSkipAt(sess, i) {
    var it = sess.list[i], g = it && groupOf(it)
    if (!it || i >= sess.list.length - 1 || sess.mode === 'chain') return false
    return !g || sess.list.filter(function (x) { return groupOf(x) === g }).length < 2
  }
  function skipAt(list, i) {
    var a = list.slice()
    return i < a.length - 1 ? a.concat(a.splice(i, 1)) : a
  }

  // Sources, fact-checks and SDE3 extras are true but slow to read, so they fold into "📘 More":
  // the open answer stays the few lines Adi says out loud. Nothing is dropped.
  var EXTRA = /^\s*(\*\*)?\s*(📘|🔎|Sources?:|SDE3 add-on|➕ Go deeper|Fact-check)/
  var REST = /^\s*(\*\*)?\s*(🔎|➕ Go deeper|Fact-check)/
  function splitAnswer(answer) {
    var text = String(answer || '').replace(/\r/g, '')
    if (text.indexOf('\n') < 0) {
      var at = text.indexOf(' 📘 ')
      return at < 0 ? { main: text, more: '' } : { main: text.slice(0, at), more: text.slice(at + 1) }
    }
    var main = [], more = [], rest = false
    text.split('\n').forEach(function (l) {
      // A fact-check or "Go deeper" block runs to the end: its bullets belong with it.
      if (REST.test(l)) rest = true
      if (rest || EXTRA.test(l)) more.push(l); else main.push(l)
    })
    return { main: main.join('\n').trim(), more: more.join('\n').trim() }
  }
  function answerHtml(answer) {
    var p = splitAnswer(answer)
    return md(p.main) + (p.more ? '<details class="more"><summary>📘 More: sources and deeper notes</summary>' + md(p.more) + '</details>' : '')
  }

  function cardHtml(it) {
    var marks = (it.redo ? '<span class="pill redo">🔁 redo</span>' : '') + (it.core ? '<span class="pill core">⭐ core</span>' : '') +
      (it.practised ? '<span class="pill mine">🎯 practised here</span>' : '')
    var meta = [it.round, it.concept && it.concept !== '–' ? it.concept : '', it.times ? '×' + it.times : '', it.last].filter(Boolean).map(esc).join(' · ')
    return '<article class="q" data-id="' + esc(it.id) + '">' +
      '<div class="q-head"><span class="q-id">' + esc(it.id) + '</span>' + (it.grade ? '<span class="grade">' + esc(it.grade) + '</span>' : '') + marks +
      '<span class="q-meta">' + meta + '</span></div>' +
      '<div class="q-body">' + md(it.question) + '</div>' +
      (it.answer ? '<details class="ans"><summary>✅ Answer</summary><div class="a-body">' + answerHtml(it.answer) + '</div>' + gradeRow(it.id, it.practised && it.practised.last === today() ? it.practised.g : '') + '</details>'
        : '<p class="none">No saved answer yet.</p>') +
      '</article>'
  }

  // ─── Where Adi was: kept through a reload or hard reload (Adi, 2026-12-23) ──────
  // 'sd-drill-place-v1' (this device only, not synced) holds the view, the list's filters and set size,
  // and a running test as question keys (section|id) with its place: never question text.
  var PLACE = 'sd-drill-place-v1'
  var VIEWS = ['topics', 'browse', 'session', 'summary']
  function keyOf(it) { return it.section + '|' + it.id }
  function placeSnapshot(view, f, size, sess, scroll) {
    var o = { v: 1, view: view, f: { section: f.section, pile: f.pile, kind: f.kind, type: f.type, grade: f.grade, q: f.q }, size: size, scroll: Math.round(scroll || 0) }
    if (sess && (view === 'session' || view === 'summary')) {
      o.sess = { list: sess.list.map(keyOf), pool: (sess.pool || []).map(keyOf), i: sess.i, picked: sess.picked || '', revealed: !!sess.revealed,
        results: sess.results || [], from: sess.from === 'browse' ? 'browse' : 'topics', mode: sess.mode === 'chain' ? 'chain' : 'set' }
    }
    return o
  }
  // A snapshot back into page state, against the bank as it is now: a question that has gone since
  // drops out of the test, and the place moves with it. Returns { view, f, size, scroll, sess } or null.
  function placeRestore(o, items) {
    if (!o || o.v !== 1 || VIEWS.indexOf(o.view) < 0) return null
    var by = {}
    items.forEach(function (it) { by[keyOf(it)] = it })
    var out = { view: o.view, f: o.f || {}, size: o.size, scroll: o.scroll || 0, sess: null }
    var s = o.sess
    if (s && Array.isArray(s.list)) {
      var i = Math.max(0, +s.i || 0), cur = s.list[i]
      var list = s.list.filter(function (k) { return by[k] }).map(function (k) { return by[k] })
      var at = s.list.slice(0, i).filter(function (k) { return by[k] }).length
      var still = !!by[cur]
      out.sess = { list: list, pool: (s.pool || []).filter(function (k) { return by[k] }).map(function (k) { return by[k] }), i: at,
        picked: still ? s.picked || '' : '', revealed: still && !!s.revealed, results: Array.isArray(s.results) ? s.results : [], from: s.from === 'browse' ? 'browse' : 'topics',
        mode: s.mode === 'chain' ? 'chain' : 'set' }
      if (!out.sess.pool.length) out.sess.pool = list
      if (out.view === 'session' && at >= list.length) out.view = out.sess.results.length ? 'summary' : out.sess.from
    }
    if ((out.view === 'session' || out.view === 'summary') && !out.sess) out.view = 'topics'
    return out
  }

  root.MyQuestions = { OWNER: OWNER, REPO: REPO, PKEY: PKEY, md: md, splitAnswer: splitAnswer, answerHtml: answerHtml, parseFile: parseFile, match: match, load: load, diagnose: diagnose, cardHtml: cardHtml, esc: esc,
    readPractice: readPractice, record: record, withPractice: withPractice, parseOptions: parseOptions, answerKey: answerKey, pickSession: pickSession, daysSince: daysSince, dueIn: dueIn, today: today, topicName: topicName, topicStats: topicStats, isFlow: isFlow, typeOf: typeOf, chainOf: chainOf, chains: chains, chainPick: chainPick, ladder: ladder, groupOf: groupOf, whole: whole, lessonOrder: lessonOrder, migrateDrill100: migrateDrill100, smartPick: smartPick, skipAt: skipAt, PLACE: PLACE, placeSnapshot: placeSnapshot, placeRestore: placeRestore, gradeRow: gradeRow, applyGrades: applyGrades, saveGrades: saveGrades, waiting: waiting }
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MyQuestions


  // ─── Page wiring (browser only) ──────────────────────────────────────────────
  if (typeof document === 'undefined' || !document.getElementById('mq-app')) return
  var $ = function (id) { return document.getElementById(id) }
  var LS = localStorage
  var repoItems = [], all = []
  var f = { section: 'all', pile: 'all', kind: 'all', type: 'all', grade: 'all', q: '', now: today() }
  var shuffled = null, size = 10, topics = []
  // One view at a time: 'topics' (pick a topic) | 'browse' (the list) | 'session' (one question) | 'summary'.
  var view = 'topics'
  var sess = null   // { list, i, picked, revealed, results: [{ id, g }], mode: 'set' | 'chain' (one chain, in story order) }

  // Prism (self-hosted) colours fenced code that names its language; its autoloader fetches the grammar.
  function paintCode(el) { try { if (window.Prism && el) window.Prism.highlightAllUnder(el) } catch (e) { /* plain code is fine */ } }
  function status(html) { $('mq-status').innerHTML = html; $('mq-status').hidden = !html }
  function refresh() {
    var p = readPractice(LS)
    all = repoItems.map(function (it) { return withPractice(it, p) })
    var done = Object.keys(p).filter(function (k) { return p[k].last === f.now })
    var ok = done.filter(function (k) { return p[k].g === '✅' }).length
    $('mq-stats').innerHTML = '🎯 Today <b>' + done.length + '</b> practised · ✅ ' + ok +
      ' · 🔁 redo <b>' + all.filter(function (x) { return x.redo }).length + '</b> · ⭐ core ' + all.filter(function (x) { return x.core }).length +
      ' · 📅 <b>' + all.filter(function (x) { return dueIn(x, f.now) <= 0 }).length + '</b> due today'
  }
  function filtered() { return all.filter(function (it) { return match(it, f) }) }
  function show() {
    $('mq-nav').hidden = view === 'session'
    $('mq-nav').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view)) })
    $('mq-topics').hidden = view !== 'topics'
    $('mq-tools').hidden = view !== 'browse'
    $('mq-list').hidden = view !== 'browse'
    $('mq-session').hidden = view !== 'session' && view !== 'summary'
    if (view === 'topics') renderTopics(); else if (view === 'browse') renderList(); else if (view === 'session') renderQ(); else renderSummary()
    persist()
  }
  // Nothing is written until the saved place has been read back, so the loading screen can't wipe it.
  var restored = false
  function persist() {
    if (!restored) return
    try { LS.setItem(PLACE, JSON.stringify(placeSnapshot(view, f, size, sess, window.scrollY))) } catch (e) {}
  }
  function restorePlace() {
    var o; try { o = JSON.parse(LS.getItem(PLACE) || 'null') } catch (e) { o = null }
    var r = placeRestore(o, all)
    if (!r) return null
    ;['section', 'pile', 'kind', 'type', 'grade', 'q'].forEach(function (k) { if (typeof r.f[k] === 'string') f[k] = r.f[k] })
    if (r.size > 0) size = r.size
    view = r.view; sess = r.sess
    $('mq-search').value = f.q
    return r
  }
  // A topic uses the new article flow when its file carries the 🧭 Article flow marker (any Map row
  // has flow set) or any card uses a new-flow round (Why, Decide, Build, Dig). Read from the data,
  // so a topic gets the badge the moment its file is rebuilt (Adi, 2026-12-28).
  function isFlow(items) {
    return items.some(function (x) { return x.flow || /^(Why|Decide|Build|Dig) \d/.test(x.round || '') })
  }
  function topicCard(t, items) {
    var s = topicStats(items, f.now)
    var redo = items.filter(function (x) { return x.redo }).length, nChains = chains(items, items).length
    var flow = !t.mix && isFlow(items)
    return '<article class="topic' + (t.mix ? ' mix' : '') + (flow ? ' flow' : '') + '" data-sec="' + esc(t.section || 'all') + '">' +
      '<div class="t-head"><span class="t-tag">' + esc(t.tag || '•') + '</span><h2>' + esc(t.name) +
      (flow ? ' <span class="t-flow" title="Uses the new article flow: Map, Why, Dig, Decide, Build">✨ New flow</span>' : '') + '</h2>' +
      '<div class="ring" style="--p:' + s.pct + '"><b>' + s.pct + '%</b><small>mastered</small></div></div>' +
      '<div class="t-nums"><span><b>' + s.n + '</b> questions</span><span>✅ <b>' + s.ok + '</b></span><span>🔁 <b>' + s.redo + '</b> redo</span>' +
      '<span>⭐ <b>' + s.core + '</b> core</span><span>📅 <b>' + s.due + '</b> due</span>' + (s.fresh ? '<span>🆕 <b>' + s.fresh + '</b> new</span>' : '') + '</div>' +
      '<p class="t-last">Last practised ' + esc(s.last || 'never') + '</p>' +
      '<div class="t-act"><button type="button" class="primary" data-t="smart">▶ Start test</button>' +
      (redo ? '<button type="button" data-t="redo">🔁 Redo ' + redo + '</button>' : '') +
      (nChains ? '<button type="button" data-t="chain">🔗 Chains ' + nChains + '</button>' : '') +
      '<button type="button" data-t="browse">📖 Browse</button></div></article>'
  }
  function renderTopics() {
    // Headings as in the notes' 🧭 sidebar: a Part line, then each section's title above its lessons.
    var part = null, sec = null
    var cards = topics.map(function (t) {
      var h = ''
      if (t.part !== part) { part = t.part; if (part) h += '<h2 class="t-part">' + esc(part) + '</h2>' }
      if (t.sec !== sec) { sec = t.sec; if (sec) h += '<h3 class="t-sec">' + esc(sec) + '</h3>' }
      return h + topicCard(t, all.filter(function (x) { return x.section === t.section }))
    })
    // The mixed card goes first: one press drills what is due across every topic (it sat below all 28).
    var mix = { section: 'all', tag: '∑', name: 'All topics, mixed', mix: true }
    $('mq-topic-grid').innerHTML = topicCard(mix, all) + cards.join('')
  }
  function renderList() {
    var list = filtered()
    if (shuffled) list.sort(function (a, b) { return (shuffled[a.id] || 0) - (shuffled[b.id] || 0) })
    $('mq-count').textContent = list.length + ' of ' + all.length + ' questions'
    var nChains = chains(list, all).length
    $('mq-start').textContent = '▶ Practise ' + Math.min(size, list.length)
    $('mq-start').disabled = !list.length
    $('mq-chain').textContent = '🔗 Practise a chain (' + nChains + ')'
    $('mq-chain').hidden = !nChains
    $('mq-list').innerHTML = list.length ? list.map(cardHtml).join('') : '<p class="none">Nothing matches these filters.</p>'
    paintCode($('mq-list'))
    persist()
  }
  function renderQ() {
    var it = sess.list[sess.i], po = parseOptions(it.question), key = answerKey(it.answer)
    var pct = Math.round(100 * sess.i / sess.list.length)
    // A chain or a 🎬 scene keeps its order, so none of its steps skips; each later chain step can open the scene its
    // first step set, in 🔗 Chain practice and in a test alike.
    var ch = chainOf(it), inChain = sess.mode === 'chain' ? ch : null, canSkip = canSkipAt(sess, sess.i)
    var step1 = ch ? sess.list.filter(function (x) { var c = chainOf(x); return c && c.key === ch.key })[0] : null
    var where = inChain ? (ch.fam === 'dig' ? '🔍 Dig ' : '🔗 Chain ') + ch.n + ' · Step ' + (sess.i + 1) + ' of ' + sess.list.length
      : 'Question ' + (sess.i + 1) + ' of ' + sess.list.length + (ch ? ' · ' + (ch.fam === 'dig' ? '🔍 Dig ' : '🔗 Chain ') + ch.n + ' step ' + (ch.step === STORY ? 'story' : ch.step) : it.scene ? ' · 🎬 ' + it.scene.split('|')[1] : '')
    var setup = step1 && step1 !== it ? '<details class="setup"><summary>🧩 The scene so far (step 1)</summary><div class="q-body">' + md(parseOptions(step1.question).stem) + '</div></details>' : ''
    var opts = po.options.map(function (o) {
      var cls = 'opt' + (sess.picked === o.k ? ' picked' : '') + (sess.revealed && key === o.k ? ' right' : '') +
        (sess.revealed && sess.picked === o.k && key && key !== o.k ? ' wrong' : '')
      return '<button type="button" class="' + cls + '" data-opt="' + o.k + '"><b>' + o.k + ')</b> ' + inline(esc(o.text)) + '</button>'
    }).join('')
    var verdict = sess.revealed && sess.picked && key ? '<p class="verdict ' + (sess.picked === key ? 'ok' : 'no') + '">' +
      (sess.picked === key ? '✅ Your pick ' + sess.picked + ' matches the answer.' : '❌ You picked ' + sess.picked + ', the answer is ' + key + '.') + '</p>' : ''
    $('mq-session').innerHTML =
      '<div class="s-top"><span><b>' + where + '</b> · ' + esc(LESSONS[it.section] ? LESSONS[it.section].name : it.section) + ' · ' + esc(it.id) + '</span>' +
      '<button type="button" data-s="end">✕ End</button></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<article class="q s-card"><div class="q-head">' + (it.grade ? '<span class="grade">Last: ' + esc(it.grade) + '</span>' : '') +
      (it.redo ? '<span class="pill redo">🔁 redo</span>' : '') + (it.core ? '<span class="pill core">⭐ core</span>' : '') +
      '<span class="q-meta">' + esc([it.round, it.last].filter(Boolean).join(' · ')) + '</span></div>' +
      setup + '<div class="q-body">' + md(po.stem) + '</div>' + (opts ? '<div class="opts">' + opts + '</div>' : '') +
      (sess.revealed
        ? verdict + '<div class="a-body s-ans">' + (it.answer ? answerHtml(it.answer) : '<p class="none">No saved answer yet.</p>') + '</div>' + gradeRow(it.id, '', true)
        : '<div class="s-act"><button type="button" class="primary" data-s="reveal">👁 Reveal answer</button>' +
          (canSkip ? '<button type="button" data-s="skip">⏭ Skip for now</button>' : '') +
          '<span class="hint">' + (opts ? 'Pick A–' + po.options[po.options.length - 1].k + ', then ' : 'Say your answer out loud, then ') + 'press Space' +
          (canSkip ? ' · S skips' : '') + '</span></div>') +
      '</article>'
    paintCode($('mq-session'))
    $('mq-session').querySelector('.s-card').focus({ preventScroll: true })
    persist()
  }
  function renderSummary() {
    var r = sess.results, c = function (g) { return r.filter(function (x) { return x.g === g }).length }
    var miss = r.filter(function (x) { return x.g !== '✅' })
    var byId = {}; all.forEach(function (x) { byId[x.id] = x })
    $('mq-session').innerHTML = '<article class="q summary"><p class="big">🏁 ' + c('✅') + ' / ' + r.length + ' got it</p>' +
      '<p>✅ ' + c('✅') + ' · ⚠️ ' + c('⚠️') + ' · ❌ ' + c('❌') + '</p>' +
      (miss.length ? '<p class="h">🔁 Added to your redo pile</p><ul>' + miss.map(function (x) {
        var q = byId[x.id] ? parseOptions(byId[x.id].question).stem.replace(/[*#>`]/g, '').trim().split('\n').filter(Boolean)[0] || '' : ''
        return '<li><b>' + esc(x.id) + '</b> ' + esc(x.g) + ' ' + esc(q.slice(0, 110)) + '</li>'
      }).join('') + '</ul>' : '<p>Clean run. 🎉</p>') +
      '<div class="s-act">' + (sess.mode === 'chain'
        ? (miss.length ? '<button type="button" class="primary" data-s="again">🔁 Replay this chain</button>' : '') + '<button type="button" data-s="new">🔗 Next chain</button>'
        : (miss.length ? '<button type="button" class="primary" data-s="again">🔁 Practise the ' + miss.length + ' misses</button>' : '') + '<button type="button" data-s="new">▶ New set</button>') +
      '<button type="button" data-s="end">↩ Back</button></div></article>'
  }
  // mode 'chain': list is one whole chain, already in story order.
  function start(list, pool, mode) {
    if (!list.length) return
    mode = mode === 'chain' ? 'chain' : 'set'
    if (mode === 'set') list = ladder(list)
    var again = sess && view === 'summary'
    sess = { list: list, pool: again ? sess.pool : (pool || list), i: 0, picked: '', revealed: false, results: [], from: again ? sess.from : view, mode: mode }
    view = 'session'; show(); window.scrollTo(0, 0)
  }
  // The next chain with a step in pool, whole. not: the chain just done.
  function startChain(pool, not) { start(chainPick(pool, all, f.now, not), pool, 'chain') }
  function grade(id, g) {
    savePractice(LS, record(readPractice(LS), id, g, f.now))
    refresh()
    clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 15000)   // batch a few grades into one commit
  }
  // Repo write-back state, shown next to the stats: 'idle' | 'saving' | 'saved' | 'noperm' | 'auth' | 'error'.
  // saveCode: GitHub's status on the last 'error' (0 = no answer), so the message says what failed.
  var saveTimer = null, saveState = 'idle', saveCode = 0, saveWhy = ''
  function saveNow() {
    clearTimeout(saveTimer)
    if (saveState === 'saving') return
    saveState = 'saving'; showSave()
    saveGrades({ localStorage: LS, fetch: fetch.bind(window) }, repoItems).then(function (res) {
      saveState = res.state === 'ok' || res.state === 'none' ? 'saved' : res.state
      saveCode = res.status || 0; saveWhy = res.why || ''
      if (res.state === 'ok') {
        // The repo now holds these grades: fold them into the loaded cards so counts stay right.
        var p = readPractice(LS)
        repoItems = repoItems.map(function (it) {
          var r = p[it.id]
          if (!r || unsaved(r) || !r.last || (it.last && r.last < it.last)) return it
          var o = {}; for (var k in it) o[k] = it[k]
          o.grade = repoGrade(r.g); o.redo = r.g !== '✅'; if (it.kind === 'card') o.last = r.last
          return o
        })
      }
      refresh(); showSave()
    })
  }
  function showSave() {
    var wait = waiting(readPractice(LS), repoItems)
    var msg = saveState === 'saving' ? '⏳ Saving grades to your repo…'
      : saveState === 'noperm' ? '🔑 Grades are saved on this device only. To save them into your repo, give the GitHub App <b>Contents: Read and write</b>, then sign in again.'
      : saveState === 'auth' ? '🔑 Your GitHub sign-in expired, so grades are kept on this device. Sign out of the hub and sign in with GitHub again to save them.'
      : saveState === 'error' ? '⚠️ Could not save grades to your repo (' + (saveCode ? 'GitHub answered ' + saveCode : 'no answer from GitHub' + (saveWhy ? ': ' + esc(saveWhy) : '')) + '). They are kept here and will be retried.'
      : wait ? '⏳ ' + wait + ' grade' + (wait > 1 ? 's' : '') + ' waiting to save to your repo' : '☁️ All grades saved in your repo'
    $('mq-save').innerHTML = msg
  }
  function act(a) {
    if (a === 'reveal') { sess.revealed = true; renderQ() }
    else if (a === 'skip') { if (canSkipAt(sess, sess.i)) { sess.list = skipAt(sess.list, sess.i); sess.picked = ''; renderQ(); window.scrollTo(0, 0) } }
    else if (a === 'end') { view = sess && sess.from || 'topics'; sess = null; refresh(); show(); saveNow() }
    else if (a === 'again' && sess.mode === 'chain') start(sess.list.slice(), null, 'chain')   // a chain replays whole
    else if (a === 'new' && sess.mode === 'chain') startChain(sess.pool, chainOf(sess.list[0]).key)
    else if (a === 'again') { var ids = sess.results.filter(function (x) { return x.g !== '✅' }).map(function (x) { return x.id }); start(whole(all.filter(function (x) { return ids.indexOf(x.id) >= 0 }), all)) }
    else if (a === 'new') start(smartPick(sess.pool, size, f.now, null, all))
  }
  function chips(id, key, opts, onPick) {
    var box = $(id)
    box.innerHTML = opts.map(function (o) {
      return '<button type="button" data-v="' + esc(o[0]) + '" aria-pressed="' + (String(key ? f[key] : size) === String(o[0])) + '">' + esc(o[1]) + '</button>'
    }).join('')
    if (box.dataset.wired) return   // apply() redraws the chips; one listener is enough
    box.dataset.wired = '1'
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return
      if (key) f[key] = b.getAttribute('data-v'); else size = +b.getAttribute('data-v')
      // The two "how many" rows (topics, list) share one size, so both follow the press.
      var boxes = key ? [box] : [$('mq-size'), $('mq-tsize')]
      boxes.forEach(function (bx) { bx.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === b.getAttribute('data-v'))) }) })
      renderList()
    })
  }

  // The questions from the last load in this tab show at once, then the repo's copy replaces them
  // (it took a few seconds of GitHub calls on every visit, Adi 2026-12-05). sessionStorage, not
  // localStorage: the private text never outlives the tab and never competes with synced progress.
  var CACHE = 'sd-myq-files-v1'
  function cached() { try { var c = JSON.parse(sessionStorage.getItem(CACHE)); return c && creds(LS).login === OWNER && Array.isArray(c) ? c : null } catch (e) { return null } }
  var early = cached()
  if (early) { status(''); apply(early) } else status('Loading your questions from the private repo…')
  load({ localStorage: LS, fetch: fetch.bind(window) }).then(function (res) {
    if (res.state !== 'ok') { try { sessionStorage.removeItem(CACHE) } catch (e) {} }
    if (res.state !== 'ok' && early) return   // keep showing this tab's copy; nothing better to show
    if (res.state === 'locked') return status('🔒 This page is private. Sign in with GitHub as the owner to see it.')
    if (res.state === 'noaccess') {
      var head = '🔑 <b>No access to the private repo yet.</b> In your GitHub App settings, give it <b>Contents: Read-only</b>, install it on <code>' + esc(REPO) + '</code>, then sign out of the hub and sign in again.'
      status(head + '<p class="none">Checking why…</p>')
      return diagnose({ localStorage: LS, fetch: fetch.bind(window) }).then(function (lines) {
        status(head + '<ul class="diag">' + lines.map(function (l) { return '<li>' + l + '</li>' }).join('') + '</ul>')
      })
    }
    if (res.state === 'error') return status('⚠️ ' + esc(res.msg))
    status('')
    try { sessionStorage.setItem(CACHE, JSON.stringify(res.files)) } catch (e) { /* too big: just no head start */ }
    // Same files as the copy on screen: nothing to redraw (and a practice session keeps going).
    if (early && JSON.stringify(early) === JSON.stringify(res.files)) { migrateDrill100({ localStorage: LS, fetch: fetch.bind(window) }).then(function (n) { if (n) refresh(); saveNow() }); return }
    apply(res.files)
    migrateDrill100({ localStorage: LS, fetch: fetch.bind(window) }).then(function (n) { if (n) refresh(); saveNow() })   // grades left from an earlier visit go up now
  })
  function apply(files) {
    files = lessonOrder(files)
    repoItems = []; topics = []
    files.forEach(function (file) {
      repoItems = repoItems.concat(file.items)
      var tn = topicName(file.title, file.section)
      topics.push({ section: file.section, tag: tn.tag, name: tn.name, part: tn.part || '', sec: tn.sec || '' })
    })
    refresh()
    // First load in this tab: go back to where the last visit was (topic list, a filtered list, or a test).
    var back = restored ? null : restorePlace()
    restored = true
    chips('mq-sec', 'section', [['all', 'All sections']].concat(topics.map(function (x) { return [x.section, (x.tag ? x.tag + ' · ' : '') + x.name] })))
    chips('mq-pile', 'pile', [['all', 'All'], ['redo', '🔁 Redo'], ['core', '⭐ Core'], ['due', '📅 Due']])
    chips('mq-kind', 'type', [['all', 'All types']].concat(TYPES))
    chips('mq-grade', 'grade', [['all', 'Any grade'], ['✅', '✅'], ['⚠️', '⚠️'], ['🔧', '🔧'], ['❌', '❌'], ['⏭️', '⏭️']])
    chips('mq-size', '', [[5, '5'], [10, '10'], [20, '20'], [50, '50'], [100, '100']])
    $('mq-stats').hidden = false
    showSave()
    chips('mq-tsize', '', [[5, '5'], [10, '10'], [20, '20'], [50, '50'], [100, '100']])
    // A session in progress keeps its own copy of the questions; only the lists redraw under it.
    if (back || (view !== 'session' && view !== 'summary')) show()
    if (back && back.scroll) window.scrollTo(0, back.scroll)
  }
  var scrollTimer = null
  window.addEventListener('scroll', function () { clearTimeout(scrollTimer); scrollTimer = setTimeout(persist, 250) }, { passive: true })
  $('mq-search').addEventListener('input', function (e) { f.q = e.target.value.trim(); renderList() })
  $('mq-start').addEventListener('click', function () { var l = filtered(); start(smartPick(l, size, f.now, null, all), l) })
  $('mq-chain').addEventListener('click', function () { startChain(filtered()) })
  $('mq-nav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-view]'); if (!b) return
    view = b.getAttribute('data-view'); show()
  })
  $('mq-topic-grid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-t]'); if (!b) return
    var sec = b.closest('.topic').getAttribute('data-sec'), mode = b.getAttribute('data-t')
    var pool = all.filter(function (x) { return sec === 'all' || x.section === sec })
    if (mode === 'browse') {
      f.section = sec; view = 'browse'
      $('mq-sec').querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === sec)) })
      return show()
    }
    if (mode === 'chain') return startChain(pool)
    if (mode === 'redo') pool = pool.filter(function (x) { return x.redo })
    start(smartPick(pool, size, f.now, null, all), pool)
  })
  $('mq-shuffle').addEventListener('click', function () {
    shuffled = shuffled ? null : all.reduce(function (m, it) { m[it.id] = Math.random(); return m }, {})
    $('mq-shuffle').setAttribute('aria-pressed', String(!!shuffled)); renderList()
  })
  $('mq-reveal').addEventListener('click', function () {
    var ds = document.querySelectorAll('details.ans'), open = [].some.call(ds, function (d) { return !d.open })
    ds.forEach(function (d) { d.open = open })
  })
  // Grading in the list: mark the pressed button, keep the card where it is (no re-render).
  $('mq-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-grade]'); if (!b) return
    grade(b.closest('.grade-row').getAttribute('data-id'), b.getAttribute('data-grade'))
    b.parentNode.querySelectorAll('[data-grade]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)) })
  })
  $('mq-session').addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return
    if (t.hasAttribute('data-opt')) { if (!sess.revealed) { sess.picked = t.getAttribute('data-opt'); renderQ() } return }
    if (t.hasAttribute('data-grade')) {
      var g = t.getAttribute('data-grade'), id = sess.list[sess.i].id
      grade(id, g); sess.results.push({ id: id, g: g })
      sess.i++; sess.picked = ''; sess.revealed = false
      if (sess.i >= sess.list.length) { view = 'summary'; saveNow() }
      show(); window.scrollTo(0, 0); return
    }
    act(t.getAttribute('data-s'))
  })
  // Keys in a session: A–F pick, Space reveals, S skips, 1/2/3 grade, Esc ends.
  document.addEventListener('keydown', function (e) {
    if (view !== 'session' || e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey) return
    var k = e.key, it = sess.list[sess.i]
    if (k === 'Escape') return act('end')
    if (!sess.revealed && k === ' ') { e.preventDefault(); return act('reveal') }
    if (!sess.revealed && (k === 's' || k === 'S')) return act('skip')
    if (!sess.revealed && /^[a-f]$/i.test(k) && parseOptions(it.question).options.some(function (o) { return o.k === k.toUpperCase() })) { sess.picked = k.toUpperCase(); return renderQ() }
    if (sess.revealed && /^[123]$/.test(k)) { var b = $('mq-session').querySelector('[data-grade="' + GRADES[+k - 1][0] + '"]'); if (b) b.click() }
  })
  // Follow the hub's theme ('dsa-theme', same origin).
  try {
    var t = LS.getItem('dsa-theme') || 'dark'
    if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t
    window.addEventListener('storage', function (e) { if (e.key === 'dsa-theme' && e.newValue) document.documentElement.dataset.theme = e.newValue })
  } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis)
