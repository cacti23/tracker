// 🎯 YouTube focus mode, for youtube.com listed in the 🎯 focus tier. While a focus block runs, YouTube keeps only the search bar, search results and
// the video you open. Everything else is hidden by youtube.css, whose rules only apply while this script
// puts data-pomodoro-focus on the page, and a "🍅 Focus mode is on" label shows the time left.
// rules.js is loaded before this file (see manifest.json).
(function () {
  var saved = { sites: [], until: 0 }
  var label = null

  function clock(ms) {
    var s = Math.ceil(ms / 1000)
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
  }

  function draw() {
    var on = BlockerRules.youtubeFocus(saved, Date.now())
    var root = document.documentElement
    if (on) root.setAttribute('data-pomodoro-focus', '')
    else root.removeAttribute('data-pomodoro-focus')
    if (!document.body) return
    if (on && !label) {
      label = document.createElement('div')
      label.id = 'pomodoro-focus-label'
      label.setAttribute('role', 'status')
      document.body.append(label)
    }
    if (label) {
      label.hidden = !on
      if (on) label.textContent = '🍅 Focus mode is on · ' + clock(saved.until - Date.now()) + ' left'
    }
  }

  // Autoplay would open the next video when this one ends. Pausing a moment before the end stops it,
  // without touching your YouTube autoplay setting.
  document.addEventListener('timeupdate', function (e) {
    var v = e.target
    if (!(v instanceof HTMLVideoElement) || !BlockerRules.youtubeFocus(saved, Date.now())) return
    if (v.duration > 1 && v.duration - v.currentTime < 0.6 && !v.paused) v.pause()
  }, true)

  function load() { chrome.storage.local.get({ sites: [], until: 0, ytFocus: true }, function (s) { saved = s; draw() }) }
  chrome.storage.onChanged.addListener(load)
  setInterval(draw, 1000)
  document.addEventListener('DOMContentLoaded', draw)
  load()
})()
