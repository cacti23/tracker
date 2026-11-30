// 🍅 The hub's side of the focus timer: the corner button with the live countdown, and the panel that
// holds apps/focus.html. The timer itself lives in that page and in localStorage (focus-state-v1);
// this file only reads the state, so the corner and the tab title show the same time as the timer.
(function () {
  'use strict'
  var fab = document.getElementById('focus-fab'), panel = document.getElementById('focus-panel')
  var frame = document.getElementById('focus-frame'), time = document.getElementById('focus-fab-time')
  if (!fab || !panel || !frame) return
  var ICON = { focus: '🍅', short: '☕', long: '🛋' }
  var PREFIX = /^(🍅|☕|🛋|🚶|🧍) \d+:\d\d · /u

  function read(k) { try { return JSON.parse(localStorage.getItem(k)) || {} } catch (e) { return {} } }
  // The page holds the alarm and the log, so it must be loaded whenever a block runs, even with the panel shut.
  function ensureFrame() { if (!frame.getAttribute('src')) frame.setAttribute('src', 'apps/focus.html') }
  function show(open) {
    panel.hidden = !open
    fab.setAttribute('aria-expanded', String(open))
    if (open) ensureFrame()
  }

  function paint() {
    var s = read('focus-state-v1'), set = Object.assign({ focus: 25, short: 5, long: 15 }, read('focus-settings-v1'))
    var mode = s.mode || 'focus', on = s.status === 'running' || s.status === 'paused'
    var left = s.status === 'running' ? Math.max(0, s.endAt - Date.now()) : s.status === 'paused' ? s.leftMs : 0
    var sec = Math.ceil(left / 1000), clock = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
    var icon = s.walk ? '🚶' : mode === 'focus' && s.stand ? '🧍' : ICON[mode] || '🍅'
    fab.dataset.mode = on ? mode : ''
    fab.dataset.status = s.status || 'idle'
    fab.querySelector('.ff-icon').textContent = on ? icon : '🍅'
    time.textContent = on ? (s.status === 'paused' ? '⏸ ' : '') + clock : ''
    fab.title = on ? 'Focus timer: ' + clock + ' left' : 'Focus timer'
    var base = document.title.replace(PREFIX, '')
    document.title = s.status === 'running' ? icon + ' ' + clock + ' · ' + base : base
    if (s.status === 'running') ensureFrame()
  }

  fab.addEventListener('click', function () { show(panel.hidden) })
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
  setInterval(paint, 1000)
  paint()
})()
