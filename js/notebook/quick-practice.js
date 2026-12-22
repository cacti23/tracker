// 📓 Notebook (index.html) · The dashboard Quick Practice.
// Plain scripts that share one global scope, loaded in this order by index.html (see CLAUDE.md).

// ─── QUICK PRACTICE (Dashboard) ───────────────────────────────────────────────

// Dispatcher: Graded renders grade-rows (✓/~/✗ + saved-solution link, right on the row);
// anything else (Worked-on-only pool, plain generated sets) renders solve-rows.
function _qpRowsHtml() {
  if (!_qpResults) return ''
  if (_qpRevised) return _qpResults.map((entry, i) => _buildReviseItem(entry, i, 'qp')).join('')
  // Fewer due than you asked for: say so, so the short list doesn't read as a bug. Your count stays.
  const short = _qpResults.length < _qpCount && _qpNextDueDay()
    ? '<p class="qp-short-note text-faint text-xxs mb-2">Only ' + _qpResults.length + ' due now. The rest are resting after a recent solve.</p>' : ''
  return short + _qpResults.map((entry, i) => _buildPracticeItem(entry, i, true)).join('')
}

// What a dashboard set can draw from right now, each question once (49 are cross-listed in 2+
// topics). Plain set: the picked topics, minus questions resting after a solve. Graded: questions
// you have graded (all topics when none is picked); a ✓ solid one only once its recall is due.
// _qpGenerate and the +/− buttons both use this, so + never adds what Generate would leave out.
// The topics a set draws from: the picked ones, or all of them for Graded or a 🪜 ladder rung.
function _qpPoolTopics() {
  if (_qpTopics.size) return Array.from(_qpTopics)
  return _qpRevised || _qpRung !== 'all' ? TOPICS.filter(t => TOPIC_MODULES[t.key]).map(t => t.key) : []
}
// A set can be generated once it has topics to draw from.
function _qpCanGenerate() { return _qpPoolTopics().length > 0 }
function _qpPool() {
  const poolTopics = _qpPoolTopics()
  const rung = _qpRung !== 'all' ? rungKeys(_qpRung) : null
  const seen = new Set()
  const pool = []
  poolTopics.forEach(key => {
    const mod = TOPIC_MODULES[key]
    if (!mod) return
    Object.entries(mod.questions).forEach(([k, q]) => {
      if (seen.has(k)) return
      seen.add(k)
      if (rung && !rung.has(k)) return                                  // 🪜 off the chosen ladder rung
      if (!_qpRevised && _onCooldown(k)) return                         // solved & resting: hidden until due again (Graded ignores it: your grade + the revise ladder decide, same as per-topic Graded)
      if (_qpRevised) {
        if (!getRevise(k)) return                                       // Graded: only problems you've graded
        if (_weaknessRank(k) === 2 && !isReviseDue(k)) return            // ✓ solid: wait for the ladder before resurfacing
      }
      pool.push([k, q, key])                                            // key: the topic it counts for in a plain set's topic shares
    })
  })
  return pool
}
// Order a pool for the set. Graded: every ✗/~ row first (never cut by the count), then ✓ rows up to
// count, weighted by interview frequency. Plain set: ✗ forgot and ~ shaky rows first, then the rest
// shared across the picked topics by how often Google asks each (_qpFairShare).
function _qpOrder(pool, count) {
  if (_qpRevised) return _weakThenSolid(pool, _weaknessRank, count)
  const weak = _orderByWeakness(_orderPracticePool(pool.filter(([k]) => _weaknessRank(k) < 2)))
  if (weak.length >= count) return weak.slice(0, count)
  const rest = pool.filter(([k]) => _weaknessRank(k) === 2)
  if (_qpRung === 'all') return [...weak, ..._qpFairShare(rest, count - weak.length)]
  // On a 🪜 ladder rung the set works toward climbing it: questions not yet ✓ come before ones that are.
  const head = [...weak, ..._qpFairShare(rest.filter(([k]) => rungMark(k) !== 'solid'), count - weak.length)]
  return [...head, ..._qpFairShare(rest.filter(([k]) => rungMark(k) === 'solid'), count - head.length)]
}
// Plain set, the rows after the weak ones. A purely random draw can give a picked topic nothing, so
// slots are shared out instead: every topic gets one before any gets two, then each next slot goes to
// the topic with the most Google weight per slot it already has (topicWeight in data.js). A topic with
// too few questions left passes its slots on. Fewer slots than topics: a weighted draw picks which
// topics get one, so heavier topics are likelier but none is shut out for good. Inside a topic,
// unsolved come first, then the rest with High-frequency questions favoured. Rows take turns by
// topic, heaviest first, so the top of the list already mixes topics.
function _qpFairShare(pool, slots) {
  const byTopic = new Map()
  pool.forEach(e => {
    const t = e[2] || ''
    if (!byTopic.has(t)) byTopic.set(t, [])
    byTopic.get(t).push(e)
  })
  const groups = Array.from(byTopic, ([key, entries]) => ({ key, entries, w: topicWeight(key), n: entries.length }))
  const alloc = _qpShareSlots(groups, slots)
  const lists = groups
    .filter(g => alloc.get(g.key))
    .sort((a, b) => b.w - a.w)
    .map(g => {
      const unsolved = g.entries.filter(([k]) => getStatus(k) !== 'Solved')
      const solved = g.entries.filter(([k]) => getStatus(k) === 'Solved')
      return [..._weightedShuffleByImpact(unsolved), ..._weightedShuffleByImpact(solved)].slice(0, alloc.get(g.key))
    })
  const out = []
  for (let i = 0; lists.some(l => i < l.length); i++) lists.forEach(l => { if (i < l.length) out.push(l[i]) })
  return out
}
// How many slots each topic gets: groups are { key, w, n }, the result maps key → slots.
function _qpShareSlots(groups, slots) {
  const alloc = new Map(groups.map(g => [g.key, 0]))
  const live = groups.filter(g => g.n > 0)
  if (slots <= 0 || !live.length) return alloc
  if (slots < live.length) {
    live.map(g => ({ g, r: Math.pow(Math.random(), 1 / g.w) }))
      .sort((a, b) => b.r - a.r)
      .slice(0, slots)
      .forEach(({ g }) => alloc.set(g.key, 1))
    return alloc
  }
  live.forEach(g => alloc.set(g.key, 1))
  for (let left = slots - live.length; left > 0; left--) {
    let best = null
    live.forEach(g => {
      const a = alloc.get(g.key)
      if (a >= g.n) return
      if (!best || g.w / (a + 1) > best.w / (alloc.get(best.key) + 1)) best = g
    })
    if (!best) break
    alloc.set(best.key, alloc.get(best.key) + 1)
  }
  return alloc
}
// How many rows a set could hold right now: what's on screen plus what the pool could still add.
function _qpAvailable() {
  const keys = new Set(_qpPool().map(([k]) => k))
  ;(_qpResults || []).forEach(([k]) => keys.add(k))
  return keys.size
}
// The one closing banner, once every row in the CURRENT list is graded (rows a − dropped don't count).
function _qpBannerIfDone(listEl) {
  if (!listEl || !_qpResults || !_qpResults.length) return
  const graded = _qpResults.filter(([k]) => _qpDoneThisSession.has(k)).length
  if (graded < _qpResults.length) return
  _doneBanner(listEl, (_qpRevised ? '🧠 Recall sweep complete' : '✅ Session complete') + ' · <span style="color:var(--green)">' + graded + ' graded</span>')
}
// The first day a resting question in the picked topics comes back ('YYYY-MM-DD'), or null.
function _qpNextDueDay() {
  let next = null
  const rung = _qpRung !== 'all' ? rungKeys(_qpRung) : null
  _uniqueQuestionKeys(_qpPoolTopics()).forEach(k => {
    if (rung && !rung.has(k)) return
    const last = getLastPracticed(k)
    if (!last || !_onCooldown(k)) return
    const day = LocalDate.key(LocalDate.addDays(new Date(last), getReviewInterval(k)))
    if (!next || day < next) next = day
  })
  return next
}
function _qpEmptyMsg() {
  if (_qpRevised) return "You haven't graded any problems yet — grade them with the 🧠 ✓/~/✗ chip on the question cards."
  const next = _qpNextDueDay()
  if (!next) return 'No questions found.'
  const tomorrow = LocalDate.key(LocalDate.addDays(new Date(), 1))
  const [y, m, d] = next.split('-').map(Number)
  const when = next === tomorrow ? 'tomorrow' : 'on ' + new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  return 'Every question in these topics is resting after a recent solve. The first one comes back ' + when + '.'
}


function _renderQuickPractice() {
  const el = document.getElementById('quick-practice-panel')
  if (!el) return
  const validTopics = TOPICS.filter(t => TOPIC_MODULES[t.key])

  // "max N" is what a set can hold right now: resting questions (solved recently) can't come up yet.
  const maxQ   = _qpAvailable()
  const hasSet = !!(_qpResults && _qpResults.length)
  const count  = hasSet ? _qpResults.length : maxQ ? Math.max(1, Math.min(_qpCount, maxQ)) : _qpCount

  let html = '<div class="card mt-4"><div class="card-body">'
  html += '<div class="d-flex align-items-center gap-2 mb-3">'
  html += '<span class="icon-xl">🎲</span>'
  html += '<h6 class="mb-0 fw-semibold">Quick Practice</h6>'
  html += '<span class="text-secondary text-xs mt-1">— pick topics, get a set shared by how often Google asks each</span>'
  html += '</div>'

  // Topic chips
  html += '<div class="d-flex flex-wrap gap-2 mb-3">'
  validTopics.forEach(t => {
    const isActive = _qpTopics.has(t.key)
    html += '<button type="button" class="qp-chip' + (isActive ? ' active' : '') + '" data-click="_qpToggleTopic" data-args="' + Actions.attrArgs([t.key]) + '">' +
      t.icon + ' ' + escHtml(t.label) + '</button>'
  })
  const allSelected = validTopics.every(t => _qpTopics.has(t.key))
  html += '<button type="button" class="qp-chip' + (allSelected ? ' active' : '') + '" data-click="_qpSelectAll">' +
    (allSelected ? '✓ All' : '+ All') + '</button>'
  html += '</div>'

  // Count + generate row
  // 🪜 Ladder rung chips: limit the set to one core list. With no topic picked, a rung spans them all.
  html += '<div class="d-flex flex-wrap align-items-center gap-2 mb-3"><span class="text-secondary text-xs">🪜 Ladder</span>'
  RUNGS.forEach(r => {
    const label = r.key === 'all' ? 'Any question' : r.icon + ' ' + escHtml(r.label)
    html += '<button type="button" class="qp-chip' + (_qpRung === r.key ? ' active' : '') + '" aria-pressed="' + (_qpRung === r.key) + '" data-click="_qpSetRung" data-args="' + Actions.attrArgs([r.key]) + '">' + label + '</button>'
  })
  html += '</div>'

  const disabled = !_qpCanGenerate()
  const genLabel = _qpRevised ? '🕒 Generate Graded' : '🎲 Generate Set'
  html += '<div class="d-flex align-items-center gap-2 flex-wrap">'
  html += '<button type="button" class="ps-count-btn" id="qp-btn-dec" aria-label="Fewer questions" data-click="_qpAdjCount" data-args="' + Actions.attrArgs([-1]) + '">−</button>'
  html += '<span class="ps-count-val" id="qp-count-val">' + count + '</span>'
  html += '<button type="button" class="ps-count-btn" id="qp-btn-inc" aria-label="More questions" data-click="_qpAdjCount" data-args="' + Actions.attrArgs([1]) + '">+</button>'
  html += '<span class="text-secondary text-xs">questions</span>'
  if (maxQ && !_qpRevised) html += '<span class="text-faint text-xxs">(max&nbsp;' + maxQ + ' due now)</span>'
  html += '<button type="button" class="ps-shuffle-btn ms-2"' + (disabled ? ' disabled' : '') + ' data-click="_qpGenerate">' + genLabel + '</button>'
  html += '<button type="button" class="qp-chip ms-1" id="qp-btn-clear"' + (_qpResults && _qpResults.length ? '' : ' disabled') + ' data-click="_qpClear" title="Remove every question from the list and start from an empty state (your grades and progress are kept)">🗑 Clear</button>'
  html += '<button type="button" class="qp-chip' + (_qpRevised ? ' active' : '') + ' ms-1" data-click="_qpToggleRevised" title="Graded — solve the questions you have graded on the cards; ranked ✗ forgot → ~ shaky → ✓ confident">🕒 Graded</button>'
  html += '</div>'

  if (_qpRevised) {
    html += '<div class="qp-mock-note mt-2">🕒 <strong>Graded:</strong> the questions you’ve graded on the cards, ranked ✗ forgot → ~ shaky → ✓ confident. Solve them — click a row when done. Leave topics empty to span all.</div>'
  }

  if (_qpRung !== 'all') {
    const r = rungByKey(_qpRung)
    html += '<div class="qp-mock-note mt-2">🪜 <strong>' + r.icon + ' ' + escHtml(r.label) + ':</strong> only this list' +
      (_qpTopics.size ? ' in the picked topics' : ', across every topic') +
      (_qpRevised ? '.' : '. ✗ and ~ come first, then the ones not yet graded ✓.') + '</div>'
  }

  // Timer bar (mirrors per-topic timer)
  html += _timerBarHtml(qpTimer, [5, 10, 20, 30], ' mt-2')

  // Results
  html += '<div id="qp-results" class="mt-3"></div>'
  html += '</div></div>'
  el.innerHTML = html

  // Restore previous results if available (preserves solved styling via _qpDoneThisSession)
  if (_qpResults && _qpResults.length > 0) {
    document.getElementById('qp-results').innerHTML =
      _qpRowsHtml()
    // Restore session-complete banner if the full set was already finished
    _qpBannerIfDone(document.getElementById('qp-results'))
  } else {
    // Nothing generated yet — selecting a topic or toggling Graded/Mock only sets up what
    // WILL be generated; without this, the results area just looks blank/broken.
    const resultsEl = document.getElementById('qp-results')
    if (resultsEl) {
      resultsEl.innerHTML = '<p class="text-secondary text-xs mb-0">' + (disabled
        ? 'Pick at least one topic above, then generate your set.'
        : 'Click “' + genLabel + '” above to generate your set.') + '</p>'
    }
  }
  // Re-apply +/- lock if timer was running when we navigated away
  if (qpTimer.run) qpTimer.lock(true)
}

// Keep 🗑 Clear enabled only while there is a list to clear.
function _qpSyncClearBtn() {
  const b = document.getElementById('qp-btn-clear')
  if (b) b.disabled = !(_qpResults && _qpResults.length)
}
// 🗑 Clear: drop the generated set and return the dashboard to its empty state. Topic chips, the
// count and the Graded toggle stay so one click regenerates; grades/statuses/solve counts are
// untouched (they're stored per question, not per set).
function _qpClear() {
  if (!_qpResults || !_qpResults.length) return
  if (!_confirmClear(_qpResults, _qpDoneThisSession)) return
  qpTimer.stop()
  qpTimer.rem = qpTimer.total
  _qpResults = null
  _qpDoneThisSession.clear()
  _saveQpState()
  _renderQuickPractice()
}

function _qpToggleTopic(key) {
  if (qpTimer.run) return  // don't change topic selection mid-session
  if (_qpTopics.has(key)) _qpTopics.delete(key); else _qpTopics.add(key)
  _qpResults = null  // clear stale results when topic selection changes
  _saveQpState()
  _renderQuickPractice()
}

function _qpSelectAll() {
  if (qpTimer.run) return  // don't change topic selection mid-session
  const validTopics = TOPICS.filter(t => TOPIC_MODULES[t.key])
  const allSelected = validTopics.every(t => _qpTopics.has(t.key))
  if (allSelected) {
    _qpTopics.clear()
  } else {
    validTopics.forEach(t => _qpTopics.add(t.key))
  }
  _qpResults = null
  _saveQpState()
  _renderQuickPractice()
}

function _qpAdjCount(delta) {
  if (qpTimer.run) return  // locked while timer is running
  const hasSet = !!(_qpResults && _qpResults.length)
  // With a set on screen, step from the list you see (not a count Generate couldn't fill).
  const base = hasSet ? _qpResults.length : _qpCount
  _qpCount = Math.max(1, Math.min(_qpAvailable() || 99, base + delta))
  const el = document.getElementById('qp-count-val')
  if (el) el.textContent = _qpCount
  if (!hasSet) return

  // Add or remove rows in place: rows you've graded keep their marks, in Graded as well.
  if (_qpCount > _qpResults.length) {
    const have = new Set(_qpResults.map(([k]) => k))
    const need = _qpCount - _qpResults.length
    const rest = _qpPool().filter(([k]) => !have.has(k))
    // Plain: share just the new slots across topics. Graded keeps its own rule (✗/~ rows are never cut).
    const toAdd = _qpOrder(rest, _qpRevised ? _qpCount : need).slice(0, need)
    _qpResults = [..._qpResults, ...toAdd]
  } else if (_qpCount < _qpResults.length) {
    _qpResults = _qpRevised ? _qpTrimGraded(_qpResults, _qpCount, _qpDoneThisSession) : _trimKeepDone(_qpResults, _qpCount, _qpDoneThisSession)
  }
  _qpCount = _qpResults.length   // − in Graded can't go below the ✗/~ rows; + can't add what isn't due

  if (el) el.textContent = _qpResults.length
  _saveQpState()
  const resultsEl = document.getElementById('qp-results')
  if (resultsEl) {
    resultsEl.innerHTML = _qpRowsHtml()
    _qpBannerIfDone(resultsEl)
  }
}
// − in Graded: drop ungraded ✓ rows from the end. ✗ forgot / ~ shaky rows are never cut by the
// count (same rule Generate follows), and a row you've graded this session stays.
function _qpTrimGraded(items, n, done) {
  const out = [...items]
  for (let i = out.length - 1; i >= 0 && out.length > n; i--) {
    if (!done.has(out[i][0]) && _weaknessRank(out[i][0]) === 2) out.splice(i, 1)
  }
  return out
}

function _qpGenerate() {
  // A plain set needs a topic selected; Graded and a 🪜 ladder rung can sweep all topics on their own.
  if (!_qpCanGenerate()) return
  if (qpTimer.run) return  // don't reset session while timer is running

  const pool = _qpPool()
  if (pool.length === 0) {
    const el = document.getElementById('qp-results')
    if (el) el.innerHTML = '<p class="text-secondary text-xs mt-2 mb-0">' + escHtml(_qpEmptyMsg()) + '</p>'
    _qpResults = []
    _qpSyncClearBtn()
    return
  }
  const count = Math.max(1, Math.min(_qpCount, pool.length))

  // Snapshot done-this-session BEFORE clearing, so previously solved questions
  // land at the bottom of the new set instead of back at the top.
  const prevDone = new Set(_qpDoneThisSession)
  _qpDoneThisSession.clear()

  const generated = _qpOrder(pool, count)
  const fresh = generated.filter(([k]) => !prevDone.has(k))
  const done  = generated.filter(([k]) =>  prevDone.has(k))
  _qpResults = [...fresh, ...done]
  _saveQpState()

  // Lock +/- while timer is running
  if (qpTimer.run) qpTimer.lock(true)

  const el = document.getElementById('qp-results')
  if (el) el.innerHTML = _qpRowsHtml()
  // Show how many came back, but keep the count you asked for: if only 2 are due today, tomorrow's
  // Generate still asks for your 10 (the old code overwrote _qpCount and stayed stuck at 2).
  const countEl = document.getElementById('qp-count-val')
  if (countEl) countEl.textContent = _qpResults.length
  _qpSyncClearBtn()
}

// 🪜 Pick the ladder rung a set draws from. Like a topic change, it drops the set on screen.
function _qpSetRung(key) {
  if (qpTimer.run || !rungByKey(key) || key === _qpRung) return
  _qpRung = key
  _qpResults = null
  _qpDoneThisSession.clear()
  _saveQpState()
  _renderQuickPractice()
}

function _qpToggleRevised() {
  if (qpTimer.run) return
  _qpRevised = !_qpRevised
  _qpResults = null
  _qpDoneThisSession.clear()
  _saveQpState()
  _renderQuickPractice()
}

// renderInterviewTips removed — now rendered inside renderTopicAlwaysVisible
