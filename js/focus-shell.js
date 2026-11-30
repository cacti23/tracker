// 🍅 The hub's side of the focus timer: the countdown and streak on the 🧰 Study tools corner button,
// and the panel that holds apps/focus.html. The timer itself lives in that page and in localStorage (focus-state-v1);
// this file only reads the state, so the corner and the tab title show the same time as the timer.
(function () {
  'use strict'
  var fab = document.getElementById('study-tools-toggle'), panel = document.getElementById('focus-panel')
  var frame = document.getElementById('focus-frame'), time = document.getElementById('focus-fab-time')
  if (!fab || !panel || !frame) return
  var ICON = { focus: '🍅', short: '☕', long: '🛋' }
  var PREFIX = /^(🍅|☕|🛋|🚶|🧍) \d+:\d\d · /u

  function read(k) { try { return JSON.parse(localStorage.getItem(k)) || {} } catch (e) { return {} } }
  // The page holds the alarm and the log, so it must be loaded whenever a block runs, even with the panel shut.
  function ensureFrame() { if (!frame.getAttribute('src')) frame.setAttribute('src', 'apps/focus.html') }
  function show(open) {
    panel.hidden = !open
    if (open) ensureFrame()
  }

  function paint() {
    var s = read('focus-state-v1'), set = Object.assign({ focus: 25, short: 5, long: 15 }, read('focus-settings-v1'))
    var mode = s.mode || 'focus', on = s.status === 'running' || s.status === 'paused'
    var left = s.status === 'running' ? Math.max(0, s.endAt - Date.now()) : s.status === 'paused' ? s.leftMs : 0
    var sec = Math.ceil(left / 1000), clock = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
    var icon = s.walk ? '🚶' : mode === 'focus' && s.stand ? '🧍' : ICON[mode] || '🍅'
    if (on) { fab.dataset.mode = mode; fab.dataset.status = s.status } else { delete fab.dataset.mode; delete fab.dataset.status }
    fab.querySelector('.ff-icon').textContent = on ? icon : '🧰'
    time.textContent = on ? (s.status === 'paused' ? '⏸ ' : '') + clock : ''
    fab.title = on ? 'Study tools (T) · focus timer: ' + clock + ' left' : 'Study tools (T)'
    var live = document.getElementById('st-focus-live')
    if (live) live.textContent = on ? clock : ''
    stats()
    var base = document.title.replace(PREFIX, '')
    document.title = s.status === 'running' ? icon + ' ' + clock + ' · ' + base : base
    if (s.status === 'running') ensureFrame()
  }

  // The streak and today's hours, on top of the Study tools list, so they show from every notebook.
  var statsKey = ''
  function stats() {
    var box = document.getElementById('st-focus-stats'), log
    try { log = JSON.parse(localStorage.getItem('focus-log-v1')) || [] } catch (e) { log = [] }
    if (!box || typeof FocusCore === 'undefined') return
    var key = log.length + LocalDate.key()
    if (key === statsKey) return
    statsKey = key
    var r = FocusCore.report(log, Date.now())
    box.textContent = r.today.sessions || r.streak ? '🔥 ' + r.streak + ' · ' + FocusCore.hm(r.today.focusMin) + ' today' : ''
  }
  var nav = document.getElementById('nav-focus')
  if (nav) nav.addEventListener('click', function () { show(true) })
  document.getElementById('focus-panel-close').addEventListener('click', function () { show(false) })
  document.getElementById('focus-panel-settings').addEventListener('click', function () {
    var first = !frame.getAttribute('src')
    show(true)
    if (first) frame.setAttribute('src', 'apps/focus.html#settings')
    else frame.contentWindow.postMessage('focus-settings', location.origin)
  })
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) show(false) })
  window.addEventListener('storage', function (e) { if (e.key && e.key.indexOf('focus-') === 0) paint() })
  // One-off (Adi, 2026-11-30): the 4 pomodoros he did that morning before this timer existed. Only on
  // his signed-in account, with fixed ids, so a second device or a sync never adds them twice.
  function seedOnce() {
    if (document.body.dataset.signedInAs !== 'cacti23' || localStorage.getItem('focus-seed-2026-11-30')) return
    var log
    try { log = JSON.parse(localStorage.getItem('focus-log-v1')) || [] } catch (e) { return }
    if (!log.some(function (r) { return String(r.id).indexOf('seed-2026-11-30-') === 0 })) {
      for (var i = 0; i < 4; i++) log.push({ id: 'seed-2026-11-30-' + i, type: 'focus', d: '2026-11-30', at: '', min: 25, stand: false, done: true, manual: true, task: '30th November' })
      localStorage.setItem('focus-log-v1', JSON.stringify(log))
    }
    // ...and his task for the day as he set it on pomofocus: "30th November", 4 of 20 done.
    var tasks
    try { tasks = JSON.parse(localStorage.getItem('focus-tasks-v1')) || [] } catch (e) { tasks = [] }
    if (!tasks.some(function (t) { return t.id === 'seed-task-2026-11-30' })) {
      tasks.unshift({ id: 'seed-task-2026-11-30', title: '30th November', est: 20, act: 4, done: false, note: '' })
      localStorage.setItem('focus-tasks-v1', JSON.stringify(tasks))
      localStorage.setItem('focus-active-task-v1', JSON.stringify('seed-task-2026-11-30'))
    }
    localStorage.setItem('focus-seed-2026-11-30', '1')
  }
  setInterval(function () { seedOnce(); paint() }, 1000)
  paint()
})()
