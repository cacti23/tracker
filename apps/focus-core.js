// 🍅 The focus timer's rules, with no page code, so the tests can run them as they are.
// A block is described by one status (idle | running | paused) plus its end time, never a ticking
// counter: a reload, a closed tab or a sleeping laptop still knows exactly how much time is left.
// `var` so it is a plain global on the page and in the tests' vm sandboxes.
var FocusCore = (function () {
  // The Pomodoro site blocker (extension/) reads KEYS.state and its mode / status / endAt to know when a
  // focus block runs. Renaming them breaks it; test/site-blocker.test.js will say so.
  var KEYS = { state: 'focus-state-v1', log: 'focus-log-v1', tasks: 'focus-tasks-v1', active: 'focus-active-task-v1', settings: 'focus-settings-v1' }
  // pomofocus's defaults, plus Adi's standing-desk cycle: sit for 3, walk, stand for the 4th. Adi never
  // takes the long break (2026-11-30), so it is off by default: the cycle then ends on a short break.
  var DEFAULTS = {
    focus: 25, short: 5, long: 15, longEvery: 4, longBreak: false, autoBreaks: false, autoFocus: false,
    walkEvery: 3, standAfterWalk: true,
    alarm: 'bell', repeat: 1, volume: 60, tick: 'none', clickSound: true,
    h24: false, darkRunning: false, remindBefore: 0, notify: true,
  }
  var IDLE = { mode: 'focus', status: 'idle', endAt: 0, leftMs: 0, startedAt: 0, round: 0, walk: false, stand: false, reminded: false, day: '', held: {} }

  function assign() { return Object.assign.apply(null, [{}].concat([].slice.call(arguments))) }
  function bounded(value, min, max, fallback) {
    if (value == null || (typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return fallback
    var n = Number(value)
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback
  }
  function settings(saved) {
    saved = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
    var s = assign(DEFAULTS, saved)
    s.focus = bounded(saved.focus, 1, 180, DEFAULTS.focus)
    s.short = bounded(saved.short, 1, 60, DEFAULTS.short)
    s.long = bounded(saved.long, 1, 90, DEFAULTS.long)
    s.longEvery = bounded(saved.longEvery, 1, 12, DEFAULTS.longEvery)
    s.walkEvery = saved.walkEvery != null && [0, 2, 3].indexOf(Number(saved.walkEvery)) >= 0 ? Number(saved.walkEvery) : DEFAULTS.walkEvery
    s.repeat = bounded(saved.repeat, 1, 10, DEFAULTS.repeat)
    s.volume = bounded(saved.volume, 0, 100, DEFAULTS.volume)
    s.remindBefore = bounded(saved.remindBefore, 0, 30, DEFAULTS.remindBefore)
    if (['bell', 'digital', 'chime', 'wood', 'none'].indexOf(s.alarm) < 0) s.alarm = DEFAULTS.alarm
    if (['none', 'fast', 'slow'].indexOf(s.tick) < 0) s.tick = DEFAULTS.tick
    ;['longBreak', 'autoBreaks', 'autoFocus', 'standAfterWalk', 'clickSound', 'h24', 'darkRunning', 'notify'].forEach(function (k) {
      if (typeof saved[k] !== 'boolean') s[k] = DEFAULTS[k]
    })
    return s
  }
  // round = focus blocks done in this cycle. Clicking the Focus tab in the break after a full cycle
  // skipped the reset, so the count ran on past the cycle (5, 6, ... all shown done); any such
  // count folds back into one cycle here. The break that ends a cycle keeps it full.
  // A new day starts a fresh cycle (sitting, block 1), unless a block is still running past midnight.
  function state(saved, set, now) {
    var s = saved && typeof saved === 'object' && !Array.isArray(saved) ? assign(IDLE, saved) : assign(IDLE)
    var n = Math.max(1, Number((set || DEFAULTS).longEvery) || 4)
    if (['focus', 'short', 'long'].indexOf(s.mode) < 0 || ['idle', 'running', 'paused'].indexOf(s.status) < 0) return assign(IDLE)
    var round = Number(s.round)
    s.round = Number.isFinite(round) && round >= 0 ? Math.floor(round) : 0
    if (s.status === 'running') {
      if (s.endAt == null || s.startedAt == null || !Number.isFinite(Number(s.endAt)) || Number(s.endAt) <= 0 || !Number.isFinite(Number(s.startedAt)) || Number(s.startedAt) < 0) return assign(IDLE)
      s.endAt = Number(s.endAt); s.startedAt = Number(s.startedAt)
    } else if (s.status === 'paused') {
      if (s.leftMs == null || s.startedAt == null || !Number.isFinite(Number(s.leftMs)) || Number(s.leftMs) < 0 || !Number.isFinite(Number(s.startedAt)) || Number(s.startedAt) < 0) return assign(IDLE)
      s.leftMs = Number(s.leftMs); s.startedAt = Number(s.startedAt)
    } else {
      s.endAt = 0; s.leftMs = 0; s.startedAt = 0
    }
    s.walk = s.walk === true; s.stand = s.stand === true; s.reminded = s.reminded === true
    s.day = typeof s.day === 'string' ? s.day : ''
    s.held = cleanHeld(s.held, s.mode)
    if (now && s.day && s.status !== 'running' && s.day !== LocalDate.key(new Date(now))) return assign(IDLE)
    if (s.round >= n && !(s.mode !== 'focus' && s.round === n)) s.round = s.mode === 'focus' ? s.round % n : (s.round - 1) % n + 1
    return s
  }
  // held = blocks left half-done for another tab, by mode, each paused with its time left.
  function cleanHeld(value, current) {
    var out = {}
    if (!value || typeof value !== 'object' || Array.isArray(value)) return out
    ;['focus', 'short', 'long'].forEach(function (m) {
      var b = value[m]
      if (m === current || !b || typeof b !== 'object' || !Number.isFinite(b.leftMs) || b.leftMs <= 0 || !Number.isFinite(b.startedAt) || b.startedAt < 0) return
      out[m] = { leftMs: b.leftMs, startedAt: b.startedAt, walk: b.walk === true, stand: b.stand === true }
    })
    return out
  }
  // Ignore malformed records before they reach the UI or the timer calculations. These keys
  // are local JSON, so a partial write or hand-edited backup must not crash the whole page.
  function cleanLog(value) {
    if (!Array.isArray(value)) return []
    return value.filter(function (r) {
      if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.id !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.d)) return false
      return r.type === 'focus' ? Number.isFinite(r.min) && r.min >= 0 : r.type === 'walk'
    }).map(function (r) {
      return r.type === 'focus' ? assign(r, { done: !!r.done, stand: !!r.stand }) : assign(r, { done: !!r.done })
    })
  }
  function cleanTasks(value) {
    if (!Array.isArray(value)) return []
    return value.filter(function (t) {
      return t && typeof t === 'object' && !Array.isArray(t) && typeof t.id === 'string' && typeof t.title === 'string'
    }).map(function (t) {
      return assign(t, {
        est: bounded(t.est, 1, 99, 1),
        act: bounded(t.act, 0, 99, 0),
        done: !!t.done,
        note: typeof t.note === 'string' ? t.note : '',
      })
    })
  }

  function dur(mode, set) { return Math.max(1, Number(set[mode]) || DEFAULTS[mode]) * 60000 }
  function left(s, set, now) {
    if (s.status === 'running') return Math.max(0, s.endAt - now)
    if (s.status === 'paused') return s.leftMs
    return dur(s.mode, set)
  }
  function start(s, set, now) {
    return assign(s, { status: 'running', endAt: now + left(s, set, now), startedAt: s.status === 'idle' ? now : s.startedAt, day: LocalDate.key(new Date(now)) })
  }
  function pause(s, set, now) { return assign(s, { status: 'paused', leftMs: left(s, set, now) }) }
  // A tab click pauses a begun block and keeps its time left, so Focus → Break → Focus resumes it
  // (it used to start over at 25:00). A mode with no kept block starts fresh; the cycle position stays.
  function setMode(s, mode, set, now) {
    var held = assign(s.held)
    if (s.status !== 'idle') held[s.mode] = { leftMs: left(s, set || DEFAULTS, now || Date.now()), startedAt: s.startedAt, walk: !!s.walk, stand: !!s.stand }
    return resume(assign(IDLE, { mode: mode, round: s.round, day: s.day, held: held }))
  }
  function resume(s) {
    var b = s.held && s.held[s.mode]
    var held = assign(s.held); delete held[s.mode]
    return b ? assign(s, b, { status: 'paused', held: held }) : assign(s, { held: held })
  }
  function hhmm(t) { var d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') }

  // Ends the current block: complete = the clock ran out, else it was skipped. Returns the next block
  // and the log rows to append, so the page never has to type a log entry.
  function advance(s, set, now, complete) {
    var rows = []
    var began = s.status !== 'idle'
    var t = began ? s.startedAt : now
    var next
    if (s.mode === 'focus') {
      var min = complete ? Number(set.focus) : Math.floor((dur('focus', set) - left(s, set, now)) / 60000)
      // A session belongs to the day it started, even when it ends after midnight.
      // Each row has its own id, so two sessions alike in every field never merge into one when devices sync.
      if (began && min >= 1) rows.push({ id: 'f' + t, type: 'focus', d: LocalDate.key(new Date(t)), at: hhmm(t), min: min, stand: !!s.stand, done: !!complete })
      var round = began ? s.round + 1 : s.round
      var walkEvery = Number(set.walkEvery) || 0
      var cycleEnd = round > 0 && round % set.longEvery === 0
      var mode = cycleEnd && set.longBreak ? 'long' : 'short'
      // The break that ends a cycle is never a walk: the next pomodoro starts a fresh cycle sitting.
      next = { mode: mode, round: round, walk: !cycleEnd && began && walkEvery > 0 && round % walkEvery === 0 }
    } else {
      // The walk is a reminder, not something the timer tracks (Adi, 2026-12-23): a walk break writes
      // no log row. Walk rows saved before this stay in the log as they are.
      var ended = s.mode === 'long' || (s.round > 0 && s.round % set.longEvery === 0)
      next = { mode: 'focus', round: ended ? 0 : s.round, stand: !!(s.walk && set.standAfterWalk) }
    }
    var held = assign(s.held); delete held[s.mode]
    // A break after a focus block is always a fresh one: a break parked by a tab click earlier came back
    // with its old time (4:59) and walk flag. Only a parked focus block resumes after its break.
    if (s.mode === 'focus') { delete held.short; delete held.long }
    var fresh = resume(assign(IDLE, next, { day: LocalDate.key(new Date(now)), held: held }))
    var auto = next.mode === 'focus' ? set.autoFocus : set.autoBreaks
    return { state: auto ? start(fresh, set, now) : fresh, rows: rows }
  }

  // The sit / walk / stand plan for one cycle, for the row of icons under the timer.
  function cycle(set) {
    var out = [], n = Math.max(1, Number(set.longEvery) || 4), w = Number(set.walkEvery) || 0
    for (var i = 1; i <= n; i++) {
      var stand = set.standAfterWalk && w > 0 && i > 1 && (i - 1) % w === 0
      out.push({ kind: stand ? 'stand' : 'sit', n: i })
      if (w > 0 && i % w === 0 && i < n) out.push({ kind: 'walk', after: i })
    }
    return out
  }

  // "Done by": focus blocks still estimated on open tasks, with the breaks between them.
  function finishAt(tasks, set, s, now) {
    var act = 0, est = 0, todo = 0
    tasks.forEach(function (t) { act += t.act; est += t.est; if (!t.done) todo += Math.max(0, t.est - t.act) })
    if (!tasks.length) return null
    var ms = 0
    for (var k = 1; k <= todo; k++) {
      ms += dur('focus', set)
      if (k < todo) ms += dur(set.longBreak && (s.round + k) % set.longEvery === 0 ? 'long' : 'short', set)
    }
    return { act: act, est: est, todo: todo, at: now + ms, hours: ms / 3600000 }
  }

  // Only a finished pomodoro counts (Adi, 2026-12-22): a block stopped early, and the walk-break rows,
  // stay in the saved log but no longer show up or add to the day. Sitting or standing, it is one 🍅.
  function completed(r) { return r.type === 'focus' && r.done }
  function day(log, key) {
    var out = { focusMin: 0, sessions: 0, standMin: 0, walks: 0, walksSkipped: 0 }
    log.forEach(function (r) {
      if (r.d !== key) return
      if (r.type === 'focus') { if (completed(r)) { out.focusMin += r.min; out.sessions++; if (r.stand) out.standMin += r.min } }
      else if (r.type === 'walk') r.done ? out.walks++ : out.walksSkipped++
    })
    return out
  }

  // Everything the history needs, from the log alone: each day newest first, the streak (days in a row
  // with at least one pomodoro, counted from today, or from yesterday while today is still empty),
  // and totals for today, the last 7 days and all time.
  function report(log, now) {
    var byDay = {}
    log.forEach(function (r) { if (completed(r)) (byDay[r.d] = byDay[r.d] || []).push(r) })
    var days = Object.keys(byDay).sort().reverse().map(function (d) {
      return assign(day(log, d), { d: d, rows: byDay[d].slice().sort(function (a, b) { return a.at < b.at ? -1 : 1 }) })
    })
    var today = LocalDate.key(new Date(now))
    var has = function (d) { return !!byDay[d] && day(log, d).sessions > 0 }
    var streak = 0, cur = new Date(now)
    if (!has(today)) cur = LocalDate.addDays(cur, -1)
    while (has(LocalDate.key(cur))) { streak++; cur = LocalDate.addDays(cur, -1) }
    var weekMin = 0
    for (var i = 0; i < 7; i++) weekMin += day(log, LocalDate.key(LocalDate.addDays(new Date(now), -i))).focusMin
    var totalMin = 0
    log.forEach(function (r) { if (completed(r)) totalMin += r.min })
    return { today: day(log, today), streak: streak, weekMin: weekMin, totalMin: totalMin, days: days }
  }

  function clock(ms) {
    var s = Math.ceil(ms / 1000)
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
  }
  function hm(min) { return min >= 60 ? Math.floor(min / 60) + 'h ' + (min % 60) + 'm' : min + 'm' }

  // Puts the tasks in the order of ids (the list as it stands after a drag). A task not in ids, such as
  // one another device added meanwhile, keeps its place at the end, so a drag never drops a task.
  function reorder(tasks, ids) {
    var at = {}
    ids.forEach(function (id, i) { at[id] = i })
    return tasks.map(function (t, i) { return { t: t, k: has(at, t.id) ? at[t.id] : ids.length + i } })
      .sort(function (a, b) { return a.k - b.k }).map(function (x) { return x.t })
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k) }

  // The task a focus block counts toward: the picked one while it exists and is open, else the
  // newest open task. A deleted pick used to linger, so blocks went to no task at all.
  function pickTask(tasks, activeId) {
    var open = tasks.filter(function (t) { return !t.done })
    if (open.some(function (t) { return t.id === activeId })) return activeId
    return open.length ? open[open.length - 1].id : null
  }

  // One-off repair: credits a day's finished focus blocks that were logged with no task to the task
  // with this title. The mark on the task (merged with it by sync) stops it from counting twice.
  // Returns the new task list, or null when there is nothing to do.
  function creditUntagged(tasks, log, d, title, mark) {
    var hits = tasks.filter(function (t) { return t.title === title })
    if (hits.length !== 1 || hits[0][mark]) return null
    var n = log.filter(function (r) { return r.type === 'focus' && r.d === d && r.done && !r.task }).length
    if (!n) return null
    return tasks.map(function (t) { return t === hits[0] ? assign(t, { act: (t.act || 0) + n }, (function (o) { o[mark] = true; return o })({})) : t })
  }

  // Adds one lost session once: the row id is the mark, so a synced copy on another device never adds it again.
  // A row already added with other minutes is corrected in place, and the task is not counted twice.
  function addLost(tasks, log, row, title) {
    var have = log.filter(function (r) { return r.id === row.id })[0]
    if (have) return have.min === row.min ? null : { tasks: tasks, log: log.map(function (r) { return r === have ? assign(r, { min: row.min }) : r }) }
    var hits = tasks.filter(function (t) { return t.title === title })
    if (hits.length !== 1) return null
    return {
      log: log.concat([assign(row, { task: title })]),
      tasks: tasks.map(function (t) { return t === hits[0] ? assign(t, { act: (t.act || 0) + 1 }) : t }),
    }
  }

  return { KEYS: KEYS, reorder: reorder, pickTask: pickTask, creditUntagged: creditUntagged, addLost: addLost, DEFAULTS: DEFAULTS, settings: settings, state: state, cleanLog: cleanLog, cleanTasks: cleanTasks, dur: dur, left: left, start: start, pause: pause,
    setMode: setMode, advance: advance, cycle: cycle, finishAt: finishAt, day: day, report: report, clock: clock, hm: hm }
})()
