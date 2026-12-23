// 🍅 Focus timer page. The rules are in focus-core.js; this file reads and writes localStorage,
// draws the page and plays the sounds. Every open copy (the hub's corner panel, this page in a tab)
// draws from the same stored state, so they always agree.
'use strict'
const C = FocusCore, K = C.KEYS
// Same light/dark as the hub ('dsa-theme', dark by default), and follow it when the hub's toggle flips.
function applyTheme() { let t = 'dark'; try { t = localStorage.getItem('dsa-theme') || 'dark' } catch (e) {} document.documentElement.dataset.theme = t === 'light' ? 'light' : 'dark' }
applyTheme()
window.addEventListener('storage', e => { if (e.key === 'dsa-theme') applyTheme() })
const $ = id => document.getElementById(id)
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v } catch (e) { return d } }
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const set = () => C.settings(load(K.settings, {}))
const st = () => C.state(load(K.state, {}), set(), Date.now())
const tasks = () => C.cleanTasks(load(K.tasks, []))
const log = () => C.cleanLog(load(K.log, []))
const MODE_TEXT = { focus: 'Focus block', short: 'Short break', long: 'Long break' }

if (window.top !== window.self) document.body.classList.add('embedded')

// ─── Sounds (Web Audio, nothing to download) ───────────────────────────────
let ctx = null
function audio() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)() } catch (e) { return null } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}
function tone(freq, at, len, type, vol) {
  const a = audio(); if (!a) return
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.05)
}
const SOUNDS = {
  bell: (at, v) => { tone(880, at, 1.4, 'sine', v); tone(1320, at, 1.0, 'sine', v * 0.5) },
  digital: (at, v) => { for (let i = 0; i < 4; i++) tone(1000, at + i * 0.18, 0.1, 'square', v * 0.35) },
  chime: (at, v) => { [523, 659, 784].forEach((f, i) => tone(f, at + i * 0.22, 0.9, 'sine', v)) },
  wood: (at, v) => { tone(320, at, 0.12, 'triangle', v); tone(320, at + 0.2, 0.12, 'triangle', v) },
}
function alarm(times) {
  const s = set(), play = SOUNDS[s.alarm]
  if (!play) return
  for (let i = 0; i < (times || s.repeat); i++) play(i * 1.6, s.volume / 100)
}
// Chrome keeps a page's sound off until you click in it. The copy that ends a block may be one you never
// clicked (the hub's corner panel, or this tab after Chrome reloaded it), so it stayed silent. It now asks
// the other open copies to ring, and one that can, does.
const bell = 'BroadcastChannel' in window ? new BroadcastChannel('focus-alarm') : null
const canPlay = () => !!ctx && ctx.state === 'running'
function ring() { if (canPlay()) alarm(); else if (bell) bell.postMessage('ring') }
if (bell) bell.onmessage = e => { if (e.data === 'ring' && canPlay()) alarm() }
// A brief, quiet electronic click for switching between timer modes.
function modeClick() {
  const v = set().volume / 100
  tone(1400, 0, 0.035, 'square', v * 0.18)
  tone(700, 0.008, 0.045, 'triangle', v * 0.12)
}
function tick() { tone(1800, 0, 0.03, 'square', set().volume / 100 * 0.15) }

// ─── Notifications ──────────────────────────────────────────────────────────
// The pop-up stays on screen (requireInteraction) so a block's end isn't missed while you look away,
// but Adi didn't want to close it by hand every time (2026-12-23), so it closes itself after a minute.
const NOTIFY_CLOSE_MS = 60000
function notify(title, body) {
  if (!set().notify || !('Notification' in window) || Notification.permission !== 'granted') return
  try {
    const n = new Notification(title, { body, icon: '../icons/icon-192.png', tag: 'focus-timer', renotify: true, requireInteraction: true })
    setTimeout(() => n.close(), NOTIFY_CLOSE_MS)
  } catch (e) {}
}
// Start is a click, so Chrome lets it ask for pop-up permission once (the box is ticked by default, so ticking never asked).
function askNotify() {
  if (set().notify && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(notifyNote).catch(() => {})
}
function endText(next) {
  if (next.mode === 'focus') return next.stand ? ['🧍 Standing block', 'Stand at the desk for this one.'] : ['🍅 Focus block', 'Break is over.']
  if (next.walk) return ['🚶 Stand up and walk', 'You sat for a while. Walk for the whole break.']
  return next.mode === 'long' ? ['🛋 Long break', 'Nice cycle. Rest properly.'] : ['☕ Short break', 'Look away from the screen.']
}

// ─── Actions ────────────────────────────────────────────────────────────────
function write(s) { save(K.state, s); draw() }
// A soft click on Start and Pause: higher to start, lower to pause.
function click(starting) { if (set().clickSound) tone(starting ? 660 : 440, 0, 0.08, 'triangle', set().volume / 100 * 0.6) }
function toggle() {
  audio()
  const s = st(), now = Date.now(), starting = s.status !== 'running'
  // A focus block always counts toward a task: a deleted or finished pick gives way to the newest open one.
  if (starting && s.mode === 'focus') {
    const pick = C.pickTask(tasks(), load(K.active, null))
    if (pick && pick !== load(K.active, null)) { save(K.active, pick); drawTasks() }
  }
  click(starting)
  if (starting) askNotify()
  write(starting ? C.start(s, set(), now) : C.pause(s, set(), now))
}
function finish(complete) {
  const s = st(), now = Date.now()
  const out = C.advance(s, set(), now, complete)
  // Each focus row also keeps the active task's name, so the history says what the time went to.
  const active = tasks().find(t => t.id === load(K.active, null))
  out.rows.forEach(r => { if (r.type === 'focus' && active) r.task = active.title })
  if (out.rows.length) save(K.log, log().concat(out.rows))
  // The active task gets its block when a focus block really ran out, not when it was skipped.
  if (complete && s.mode === 'focus') {
    const id = load(K.active, null), list = tasks(), t = list.find(x => x.id === id)
    if (t) { t.act++; save(K.tasks, list) }
  }
  write(out.state)
  // The normal end-of-block alarm already marks automatic transitions. For a skipped block,
  // play one cue when the mode actually changes, using the user's selected sound and volume.
  if (complete) { ring(); const [title, body] = endText(out.state); notify(title, body) }
  else if (out.state.mode !== s.mode) modeClick()
  drawTasks()
}
// Two open copies must not both end the same block (that would log it twice): the Web Lock lets
// one in, and it re-reads the state inside, so the second sees the block already ended.
function finishIfDue() {
  const run = () => { const s = st(); if (s.status === 'running' && s.endAt <= Date.now()) finish(true) }
  if (navigator.locks) navigator.locks.request('focus-timer-end', run)
  else run()
}
function skip() {
  const s = st()
  if (s.status === 'running' && !confirm('End this block now?')) return
  finish(false)
}
function pickMode(mode) {
  const s = st()
  if (s.mode === mode) return
  write(C.setMode(s, mode, set(), Date.now()))
  modeClick()
}

// ─── Drawing ────────────────────────────────────────────────────────────────
const CYCLE_ICON = { sit: '🪑', stand: '🧍', walk: '🚶' }
// The tab icon shows the state at a glance, even when the alarm is muted: a red tomato while a focus
// block runs, green (teal for long) in a break, grey when paused or idle.
const ICON_FILL = { focus: '#e5484d', short: '#30a46c', long: '#12a594', off: '#8b8d98' }
let iconKey = ''
function drawIcon(s) {
  const key = s.status === 'running' ? s.mode : 'off'
  if (key === iconKey || document.body.classList.contains('embedded')) return
  iconKey = key
  const fill = ICON_FILL[key], leaf = key === 'off' ? '#6f7180' : key === 'focus' ? '#30a46c' : '#18794e'
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="36" r="25" fill="' + fill + '"/>' +
    '<ellipse cx="22" cy="28" rx="6" ry="4" fill="#fff" fill-opacity=".3" transform="rotate(-35 22 28)"/>' +
    '<path d="M32 18 L24 9 L30 14 L32 5 L34 14 L40 9 Z M32 18 L18 16 L28 13 Z M32 18 L46 16 L36 13 Z" fill="' + leaf + '" stroke="' + leaf + '" stroke-width="3" stroke-linejoin="round"/></svg>'
  document.querySelector('link[rel=icon]').href = 'data:image/svg+xml,' + encodeURIComponent(svg)
}
function draw() {
  const s = st(), cfg = set(), now = Date.now(), left = C.left(s, cfg, now)
  const running = s.status === 'running'
  drawIcon(s)
  document.body.className = 'mode-' + s.mode + (running && cfg.darkRunning ? ' dark-run' : '') + (document.body.classList.contains('embedded') ? ' embedded' : '')
  $('time').textContent = C.clock(left)
  $('bar-fill').style.width = (100 - left / C.dur(s.mode, cfg) * 100) + '%'
  $('btn-start').textContent = running ? 'Pause' : 'Start'
  $('btn-start').classList.toggle('on', running)
  $('btn-skip').classList.toggle('show', s.status !== 'idle' || s.mode !== 'focus')
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === s.mode)))
  // With long breaks off, the tab goes too, unless a long break is already running.
  document.querySelector('.tabs [data-mode=long]').hidden = !cfg.longBreak && s.mode !== 'long'

  const rows = log(), today = C.day(rows, LocalDate.key())
  $('msg-count').textContent = '#' + (today.sessions + (s.mode === 'focus' ? 1 : 0))
  let text = MODE_TEXT[s.mode]
  if (s.mode === 'focus' && s.stand) text = '🧍 Standing block'
  if (s.walk) text = '🚶 Stand up and walk!'
  $('msg-text').textContent = text
  const banner = $('walk-banner')
  banner.hidden = !s.walk
  if (s.walk) banner.textContent = '🚶 You sat for ' + cfg.walkEvery + ' focus blocks. A good break to walk' + (cfg.standAfterWalk ? ', then stand for the next one' : '') + '. Just a reminder: the break runs like any other.'

  // Where we are in the cycle: done, now, still to come.
  const pos = s.mode === 'focus' ? s.round + 1 : s.round
  $('cycle').innerHTML = C.cycle(cfg).map(c => {
    if (c.kind === 'walk') {
      // The walk is a reminder (Adi, 2026-12-23): it rings while its break is on and gets its ✓ when
      // you start the standing block after it, not before (it used to tick as soon as the break ended,
      // with the next block still idle). It only draws: no log row, no effect on the timer.
      const begun = s.mode === 'focus' && s.status !== 'idle'
      const cls = s.walk && s.round === c.after ? 'now' : s.round > c.after || (s.round === c.after && begun) ? 'done' : ''
      return '<span class="' + cls + '" title="Walk reminder">' + CYCLE_ICON.walk + '</span>'
    }
    const cls = c.n < pos || (c.n === pos && s.mode !== 'focus') ? 'done' : c.n === pos ? 'now' : ''
    return '<span class="' + cls + '" title="Focus block ' + c.n + (c.kind === 'stand' ? ', standing' : ', sitting') + '">' + CYCLE_ICON[c.kind] + '</span>'
  }).join('')

  drawStats(rows)
  if (document.body.classList.contains('embedded')) document.title = 'Focus timer'
  else document.title = C.clock(left) + ' · ' + (s.mode === 'focus' ? 'Focus' : 'Break')
  drawFinish()
}

let statsKey = ''
function drawStats(log) {
  const r = C.report(log, Date.now())
  const key = JSON.stringify([r.streak, r.today.focusMin, r.weekMin, r.totalMin])
  if (key === statsKey) return
  statsKey = key
  const tile = (v, label) => '<div class="stat"><b>' + v + '</b><span>' + label + '</span></div>'
  $('stats').innerHTML = tile('🔥 ' + r.streak, r.streak === 1 ? 'day streak' : 'days streak') + tile(C.hm(r.today.focusMin), 'today · ' + r.today.sessions + ' 🍅') +
    tile(C.hm(r.weekMin), 'last 7 days') + tile(C.hm(r.totalMin), 'all time')
  drawHistory(r)
}
let histAll = false
function dayName(d) {
  const today = LocalDate.key(), yest = LocalDate.key(LocalDate.addDays(new Date(), -1))
  if (d === today) return 'Today'
  if (d === yest) return 'Yesterday'
  const [y, m, n] = d.split('-').map(Number)
  return new Date(y, m - 1, n).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}
function drawHistory(r) {
  const box = $('history')
  if (!r.days.length) { box.innerHTML = '<p class="hist-empty">Nothing yet. Each focus block adds itself here when it ends.</p>'; return }
  const open = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.d))
  const max = Math.max(...r.days.map(d => d.focusMin), 1)
  const shown = histAll ? r.days : r.days.slice(0, 14)
  box.innerHTML = shown.map(d =>
    '<details class="day" data-d="' + esc(d.d) + '"' + (open.has(d.d) ? ' open' : '') + '><summary>' +
    '<span class="d-name">' + esc(dayName(d.d)) + '</span><span class="d-bar"><i style="width:' + Math.round(d.focusMin / max * 100) + '%"></i></span>' +
    '<span class="d-sum">' + C.hm(d.focusMin) + ' · ' + d.sessions + ' 🍅</span></summary><ul>' +
    // report() lists finished pomodoros only, so every row is one 🍅 (standing ones too).
    d.rows.map(x => '<li><span class="at">' + (x.manual ? '✍' : esc(x.at)) + '</span>🍅 ' + x.min + 'm' + (x.task ? ' · ' + esc(x.task) : '') + (x.manual ? ' (added by hand)<button type="button" class="del" data-del="' + esc(x.id) + '" aria-label="Remove this pomodoro">✕</button>' : '') + '</li>').join('') +
    '</ul></details>').join('') +
    (r.days.length > 14 ? '<button type="button" class="hist-more" id="hist-more">' + (histAll ? 'Show fewer' : 'Show all ' + r.days.length + ' days') + '</button>' : '')
}
$('history').addEventListener('click', e => {
  if (e.target.id === 'hist-more') { histAll = !histAll; statsKey = ''; draw() }
  const del = e.target.closest('[data-del]')
  if (del) { e.preventDefault(); save(K.log, log().filter(r => r.id !== del.dataset.del)); statsKey = ''; draw() }
})

function drawFinish() {
  const f = C.finishAt(tasks(), set(), st(), Date.now()), box = $('finish')
  box.hidden = !f
  if (!f) return
  const at = new Date(f.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !set().h24 })
  box.innerHTML = 'Blocks: <b>' + f.act + '/' + f.est + '</b> · Done by <b>' + esc(at) + '</b> (' + f.hours.toFixed(1) + 'h)'
}

let editing = null   // task id being edited, 'new' for the add form, null for none
function drawTasks() {
  const list = tasks(), active = load(K.active, null)
  $('task-list').innerHTML = list.map(t => editing === t.id ? editor(t) :
    '<li class="task' + (t.id === active ? ' active' : '') + (t.done ? ' done' : '') + '" data-id="' + esc(t.id) + '">' +
    '<span class="t-grip" aria-hidden="true" title="Drag to move">⠿</span>' +
    '<button type="button" class="tick" data-act="done" aria-label="Mark done">✓</button>' +
    '<span class="t-title">' + esc(t.title) + (t.note ? '<span class="t-note">' + esc(t.note) + '</span>' : '') + '</span>' +
    '<span class="t-count"><b>' + t.act + '</b>/' + t.est + '</span>' +
    '<button type="button" class="t-edit" data-act="edit" aria-label="Edit task">⋮</button></li>').join('') +
    (editing === 'new' ? editor({ id: 'new', title: '', est: 1, note: '' }) : '')
  $('btn-add-task').hidden = editing === 'new'
  const box = document.querySelector('.editor input[type=text]')
  if (box) box.focus({ preventScroll: true })
  drawFinish()
}
function editor(t) {
  return '<li class="editor" data-id="' + esc(t.id) + '"><div class="e-body">' +
    '<input type="text" maxlength="120" placeholder="What are you working on?" value="' + esc(t.title) + '">' +
    '<span class="e-label">Blocks needed</span>' +
    '<div class="est"><input type="number" min="1" max="99" value="' + (t.est || 1) + '"><button type="button" data-act="up" aria-label="More">▲</button><button type="button" data-act="down" aria-label="Fewer">▼</button></div>' +
    (t.note ? '<textarea placeholder="Some notes...">' + esc(t.note) + '</textarea>' : '<button type="button" class="e-note-btn" data-act="note">+ Add Note</button>') +
    '</div><div class="e-foot">' + (t.id === 'new' ? '' : '<button type="button" class="del" data-act="delete">Delete</button>') +
    '<button type="button" class="cancel" data-act="cancel">Cancel</button><button type="button" class="save" data-act="save">Save</button></div></li>'
}
function saveEditor(li) {
  const title = li.querySelector('input[type=text]').value.trim()
  if (!title) return
  const est = Math.max(1, Math.min(99, parseInt(li.querySelector('.est input').value, 10) || 1))
  const note = (li.querySelector('textarea') || { value: '' }).value.trim()
  const list = tasks()
  if (li.dataset.id === 'new') {
    const id = 't' + Date.now().toString(36)
    list.push({ id, title, est, act: 0, done: false, note })
    save(K.active, id) // a new task is today's task, so it is the one picked
  } else Object.assign(list.find(x => x.id === li.dataset.id) || {}, { title, est, note })
  save(K.tasks, list)
  editing = null
  drawTasks()
}

$('task-list').addEventListener('click', e => {
  const li = e.target.closest('li'); if (!li || e.target.closest('.t-grip')) return // a drag is not a pick
  const act = (e.target.closest('[data-act]') || {}).dataset?.act, id = li.dataset.id
  if (li.classList.contains('editor')) {
    const est = li.querySelector('.est input')
    if (act === 'up') est.value = Math.min(99, (+est.value || 0) + 1)
    else if (act === 'down') est.value = Math.max(1, (+est.value || 2) - 1)
    else if (act === 'note') e.target.outerHTML = '<textarea placeholder="Some notes..."></textarea>'
    else if (act === 'cancel') { editing = null; drawTasks() }
    else if (act === 'save') saveEditor(li)
    else if (act === 'delete') {
      const rest = tasks().filter(t => t.id !== id)
      save(K.tasks, rest)
      if (load(K.active, null) === id) save(K.active, C.pickTask(rest, null))
      editing = null; drawTasks()
    }
    return
  }
  const list = tasks(), t = list.find(x => x.id === id); if (!t) return
  if (act === 'done') { t.done = !t.done; save(K.tasks, list) }
  else if (act === 'edit') editing = id
  else save(K.active, id)
  drawTasks()
})
// Drag a task by its ⠿ grip to move it up or down. Pointer events, not HTML drag and drop, so it works
// with a finger on the tablet and phone as well as the mouse. The list is saved once, on drop.
let drag = null
$('task-list').addEventListener('pointerdown', e => {
  const grip = e.target.closest('.t-grip'); if (!grip || editing) return
  e.preventDefault()
  const li = grip.closest('li')
  drag = { li, id: e.pointerId }
  li.classList.add('dragging')
  grip.setPointerCapture(e.pointerId)
})
$('task-list').addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return
  const list = $('task-list'), li = drag.li
  // The task under the finger: move ours before it when above its middle, else after it.
  const over = [...list.querySelectorAll('li.task')].find(x => x !== li && (r => e.clientY >= r.top && e.clientY <= r.bottom)(x.getBoundingClientRect()))
  if (!over) return
  const r = over.getBoundingClientRect()
  list.insertBefore(li, e.clientY < r.top + r.height / 2 ? over : over.nextSibling)
})
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return
  drag.li.classList.remove('dragging')
  drag = null
  const ids = [...$('task-list').querySelectorAll('li.task')].map(x => x.dataset.id), list = tasks()
  if (ids.join() !== list.map(t => t.id).join()) save(K.tasks, C.reorder(list, ids))
  drawTasks()
}
$('task-list').addEventListener('pointerup', endDrag)
$('task-list').addEventListener('pointercancel', endDrag)
$('task-list').addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('.editor input')) saveEditor(e.target.closest('li'))
  if (e.key === 'Escape' && e.target.closest('.editor')) { editing = null; drawTasks() }
})
$('btn-add-task').addEventListener('click', () => { editing = 'new'; drawTasks() })
$('btn-tasks-menu').addEventListener('click', e => {
  e.stopPropagation()
  const m = $('tasks-menu'); m.hidden = !m.hidden
  e.currentTarget.setAttribute('aria-expanded', String(!m.hidden))
})
document.addEventListener('click', () => { $('tasks-menu').hidden = true })
$('tasks-menu').addEventListener('click', e => {
  const what = (e.target.closest('[data-tasks]') || {}).dataset?.tasks
  let list = tasks()
  if (what === 'clear-done') list = list.filter(t => !t.done)
  else if (what === 'clear-act') list.forEach(t => { t.act = 0 })
  else if (what === 'clear-all') { if (!confirm('Delete every task?')) return; list = [] }
  save(K.tasks, list)
  drawTasks()
})

$('btn-start').addEventListener('click', toggle)
$('btn-skip').addEventListener('click', skip)
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => pickMode(b.dataset.mode)))
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.target.closest('input, textarea, select, button, dialog')) return
  e.preventDefault(); toggle()
})

// ─── Settings ───────────────────────────────────────────────────────────────
const form = $('settings-form')
function fillSettings() {
  const s = set()
  for (const el of form.elements) {
    if (!el.name || !(el.name in s)) continue
    if (el.type === 'checkbox') el.checked = !!s[el.name]
    else el.value = String(s[el.name])
  }
  notifyNote()
}
function notifyNote() {
  const p = 'Notification' in window ? Notification.permission : 'unsupported'
  $('notify-note').textContent = p === 'granted' ? 'On: you get a pop-up when a block ends, even in another tab.'
    : p === 'denied' ? 'Blocked in this browser. Allow notifications for this site to get pop-ups.'
    : p === 'unsupported' ? 'This browser has no notifications.' : 'Tick the box to allow pop-ups when a block ends.'
}
form.addEventListener('change', e => {
  const el = e.target, s = load(K.settings, {})
  if (!el.name) return // controls with no name (the site blocker row) save themselves
  if (el.type === 'checkbox') s[el.name] = el.checked
  else if (el.type === 'number' || el.type === 'range' || el.name === 'walkEvery') s[el.name] = Math.max(Number(el.min) || 0, Number(el.value) || 0)
  else if (el.name === 'h24') s.h24 = el.value === 'true'
  else s[el.name] = el.value
  save(K.settings, s)
  if (el.name === 'notify' && el.checked && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(notifyNote)
  draw()
})
$('btn-settings').addEventListener('click', () => { fillSettings(); $('settings').showModal() })

// ─── Site blocker banner ────────────────────────────────────────────────────
// Its own key, not a setting: the extension is installed per browser, so hiding the banner is per device
// too (focus-settings-v1 syncs to every device, this key doesn't).
const BLOCKER_HIDDEN = 'focus-blocker-hidden-v1'
function drawBlocker() {
  const hidden = load(BLOCKER_HIDDEN, false) === true
  $('blocker-banner').hidden = hidden
  $('btn-blocker-mini').hidden = !hidden
  $('blocker-show').checked = !hidden
}
function showBlocker(show) { save(BLOCKER_HIDDEN, !show); drawBlocker() }
$('btn-blocker-hide').addEventListener('click', () => showBlocker(false))
$('btn-blocker-mini').addEventListener('click', () => showBlocker(true))
$('blocker-show').addEventListener('change', e => showBlocker(e.target.checked))
$('btn-blocker-setup').addEventListener('click', () => $('blocker-dialog').showModal())
$('btn-blocker-steps').addEventListener('click', () => { $('settings').close(); $('blocker-dialog').showModal() })
drawBlocker()
// 🩺 The extension's content script marks this page data-site-blocker="missing" when Chrome can no longer
// read its 🍅 page (its folder was deleted or moved). Chrome keeps blocking anyway, so say it here.
function drawBlockerHealth() { $('blocker-broken').hidden = document.documentElement.dataset.siteBlocker !== 'missing' }
new MutationObserver(drawBlockerHealth).observe(document.documentElement, { attributes: true, attributeFilter: ['data-site-blocker'] })
$('btn-blocker-fix').addEventListener('click', () => $('blocker-dialog').showModal())
drawBlockerHealth()
$('btn-test-sound').addEventListener('click', () => { alarm(1); askNotify(); notify('🔔 Test', 'Pop-ups work.') })
// The hub's corner panel opens settings through the URL hash.
if (location.hash === '#settings') { fillSettings(); $('settings').showModal() }
window.addEventListener('message', e => { if (e.origin === location.origin && e.data === 'focus-settings' && !$('settings').open) { fillSettings(); $('settings').showModal() } })

// ─── Clock ──────────────────────────────────────────────────────────────────
// A worker's timer keeps firing every second in a background tab, where the page's own timers are
// slowed to once a minute; so the alarm rings on time while you are reading in another tab.
let seconds = 0, beats = null
function onTick() {
  const s = st(), cfg = set()
  if (beats) beats.postMessage(s.status === 'running' ? s.endAt : 0)
  if (s.status === 'running') {
    const left = s.endAt - Date.now()
    if (left <= 0) return finishIfDue()
    if (cfg.remindBefore > 0 && !s.reminded && left <= cfg.remindBefore * 60000) {
      save(K.state, Object.assign(s, { reminded: true }))
      alarm(1); notify('⏳ ' + cfg.remindBefore + ' min left', s.mode === 'focus' ? 'Wrap up this block.' : 'Break ends soon.')
    }
    seconds++
    if (s.mode === 'focus' && (cfg.tick === 'fast' || (cfg.tick === 'slow' && seconds % 2 === 0))) tick()
  }
  draw()
}
try { beats = new Worker('focus-tick.js'); beats.onmessage = onTick } catch (e) { setInterval(onTick, 1000) }
window.addEventListener('storage', e => { if (e.key && e.key.startsWith('focus-')) { draw(); if (e.key !== K.state) drawTasks(); if (e.key === BLOCKER_HIDDEN) drawBlocker() } })
document.addEventListener('pointerdown', () => audio())
document.addEventListener('keydown', () => audio())
draw()
drawTasks()
// One-off (Adi, 2026-12-03): that day's first blocks ran with no task picked, so "3 Dec" showed 0.
// Credits them once (the task keeps a mark). Safe to delete after December 2026.
function repairDec3() {
  const fixed = C.creditUntagged(tasks(), log(), '2026-12-03', '3 Dec', 'fix-3dec')
  if (fixed) { save(K.tasks, fixed); drawTasks() }
}
if (navigator.locks) navigator.locks.request('focus-timer-end', repairDec3); else repairDec3()
// One-off (Adi, 2026-12-07): a focus block with 2:00 left was reset to 25:00 by a tab switch (fixed in v724),
// so it was never logged. Adds it to "7 Dec" once, as a full 25 minutes (Adi's call). Safe to delete after December 2026.
function repairDec7() {
  // Adi asked for a second 25-minute slot on 7 Dec too (fix-7dec-2).
  ;[{ id: 'fix-7dec', at: '18:05' }, { id: 'fix-7dec-2', at: '19:10' }].forEach(r => {
    const fixed = C.addLost(tasks(), log(), Object.assign({ type: 'focus', d: '2026-12-07', min: 25, stand: false, done: true }, r), '7 Dec')
    if (fixed) { save(K.log, fixed.log); save(K.tasks, fixed.tasks) }
  })
  drawTasks(); draw()
}
if (navigator.locks) navigator.locks.request('focus-timer-end', repairDec7); else repairDec7()
