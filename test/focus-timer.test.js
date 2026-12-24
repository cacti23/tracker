'use strict'
// 🍅 Focus timer (Adi, 2026-11-30): the pomofocus timer, a log that writes itself, and his
// standing-desk cycle (sit for 3 pomodoros, walk, stand for the 4th, long break).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')

const ROOT = path.join(__dirname, '..')
function core() {
  const sb = {}
  vm.createContext(sb)
  for (const f of ['js/dates.js', 'apps/focus-core.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb)
  return vm.runInContext('FocusCore', sb)
}
const C = core()
// Values made in the vm sandbox have its prototypes, so compare them as plain data.
const plain = v => JSON.parse(JSON.stringify(v))
const MIN = 60000

// Runs one focus block to its end and returns the next state and the rows it logged.
function runFocus(s, set, now) {
  s = C.start(s, set, now)
  return C.advance(s, set, now + set.focus * MIN, true)
}


test('malformed saved settings fall back to valid timer limits and enums', () => {
  const s = C.settings({
    focus: 0, short: 999, long: 999, longEvery: 0, walkEvery: 1,
    repeat: -1, volume: 500, remindBefore: 99, alarm: 'custom', tick: 'rapid', notify: 'yes',
  })
  assert.deepEqual(
    [s.focus, s.short, s.long, s.longEvery, s.walkEvery, s.repeat, s.volume, s.remindBefore, s.alarm, s.tick, s.notify],
    [1, 60, 90, 1, 3, 1, 100, 30, 'bell', 'none', true],
  )
})

test('invalid persisted timer states reset to idle instead of producing NaN or phantom sessions', () => {
  const now = Date.now(), set = C.settings()
  for (const saved of [
    { mode: 'unknown', status: 'running', endAt: now + MIN, startedAt: now },
    { mode: 'focus', status: 'running', endAt: 'not-a-time', startedAt: 'not-a-time' },
    { mode: 'focus', status: 'paused', leftMs: 'not-a-duration', startedAt: now },
    { mode: 'focus', status: 'unknown', endAt: now + MIN, startedAt: now },
  ]) {
    const s = C.state(saved, set, now)
    assert.deepEqual(plain(s), plain(C.state()))
    assert.ok(Number.isFinite(C.left(s, set, now)))
  }
})


test('malformed focus history and task records are filtered before calculations', () => {
  const cleanLog = C.cleanLog([
    { id: 'f1', type: 'focus', d: '2026-11-30', at: '09:00', min: 25, done: true },
    null,
    { id: 'bad-date', type: 'focus', d: 'yesterday', min: 25 },
    { id: 'bad-min', type: 'focus', d: '2026-11-30', min: '25' },
    { id: 'w1', type: 'walk', d: '2026-11-30', done: true },
  ])
  assert.deepEqual(plain(cleanLog), [
    { id: 'f1', type: 'focus', d: '2026-11-30', at: '09:00', min: 25, done: true, stand: false },
    { id: 'w1', type: 'walk', d: '2026-11-30', done: true },
  ])
  assert.deepEqual(plain(C.cleanLog({})), [])

  const cleanTasks = C.cleanTasks([
    { id: 't1', title: 'Build API', est: 0, act: -2, done: 0, note: 4 },
    null,
    { id: 'bad', title: 7, est: 3, act: 1 },
  ])
  assert.deepEqual(plain(cleanTasks), [
    { id: 't1', title: 'Build API', est: 1, act: 0, done: false, note: '' },
  ])
  assert.deepEqual(plain(C.cleanTasks(null)), [])
})

test('defaults match pomofocus: 25 / 5 / 15, cycle of 4, long break off', () => {
  const set = C.settings()
  assert.deepEqual([set.focus, set.short, set.long, set.longEvery, set.longBreak], [25, 5, 15, 4, false])
})

function runCycle(set) {
  let s = C.state(), now = new Date(2026, 10, 30, 9, 0).getTime()
  const seen = []
  for (let i = 0; i < 4; i++) {
    seen.push(s.stand ? 'stand' : 'sit')
    s = runFocus(s, set, now).state; now += set.focus * MIN
    seen.push(s.mode + (s.walk ? '+walk' : ''))
    s = C.advance(C.start(s, set, now), set, now + C.dur(s.mode, set), true).state
    now += C.dur(s.mode, set)
  }
  return { seen, s }
}

// Adi, 2026-11-30: he never takes the long break, so it is off unless he turns it on.
test('long breaks are off by default: the cycle ends on a short break and starts again sitting', () => {
  const { seen, s } = runCycle(C.settings())
  assert.deepEqual(seen, ['sit', 'short', 'sit', 'short', 'sit', 'short+walk', 'stand', 'short'])
  assert.deepEqual([s.round, s.stand], [0, false])
  assert.equal(C.finishAt([{ est: 5, act: 0, done: false }], C.settings(), C.state(), 0).at, (5 * 25 + 4 * 5) * MIN, 'no 15-minute break in Finish At')
})

test('the cycle is sit, sit, sit, walk break, stand, then a long break (when turned on)', () => {
  const set = C.settings({ longBreak: true })
  assert.deepEqual(plain(C.cycle(set).map(c => c.kind)), ['sit', 'sit', 'sit', 'walk', 'stand'])
  let s = C.state(), now = new Date(2026, 10, 30, 9, 0).getTime()
  const seen = []
  for (let i = 0; i < 4; i++) {
    seen.push(s.stand ? 'stand' : 'sit')
    const out = runFocus(s, set, now); now += set.focus * MIN
    s = out.state
    seen.push(s.mode + (s.walk ? '+walk' : ''))
    s = C.advance(C.start(s, set, now), set, now + C.dur(s.mode, set), true).state
    now += C.dur(s.mode, set)
  }
  assert.deepEqual(seen, ['sit', 'short', 'sit', 'short', 'sit', 'short+walk', 'stand', 'long'])
  assert.equal(s.round, 0, 'a long break starts a fresh cycle')
  assert.equal(s.stand, false)
})

test('every finished pomodoro logs itself on the day it started, even past midnight', () => {
  const set = C.settings()
  const start = new Date(2026, 10, 30, 23, 50).getTime()
  const out = runFocus(C.state(), set, start)
  assert.equal(out.rows.length, 1)
  assert.deepEqual(plain(out.rows[0]), { id: 'f' + start, type: 'focus', d: '2026-11-30', at: '23:50', min: 25, stand: false, done: true })
})

test('a skipped pomodoro logs the whole minutes it ran; one never started logs nothing', () => {
  const set = C.settings(), now = Date.now()
  const s = C.start(C.state(), set, now)
  const out = C.advance(s, set, now + 10 * MIN + 30000, false)
  assert.equal(out.rows[0].min, 10)
  assert.equal(out.rows[0].done, false)
  assert.equal(C.advance(C.state(), set, now, false).rows.length, 0)
})

test('a walk break is a reminder only: it writes nothing to the log, finished or skipped', () => {
  const set = C.settings(), now = Date.now()
  const walk = C.state({ mode: 'short', walk: true, round: 3 })
  const done = C.advance(C.start(walk, set, now), set, now + 5 * MIN, true)
  assert.deepEqual(plain(done.rows), [])
  assert.deepEqual(plain(C.advance(walk, set, now, false).rows), [])
  assert.deepEqual([done.state.mode, done.state.status], ['focus', 'idle'], 'the timer ends the break like any other, nothing starts by itself')
  // Walk rows saved before this still read as they did.
  const day = C.day([{ type: 'focus', d: 'x', min: 25, stand: true, done: true }, { type: 'walk', d: 'x', done: true }, { type: 'focus', d: 'y', min: 25, done: true }], 'x')
  assert.deepEqual(plain(day), { focusMin: 25, sessions: 1, standMin: 25, walks: 1, walksSkipped: 0 })
})

test('logged days list only finished pomodoros: no walk rows, no blocks stopped early, and the log keeps them all', () => {
  const now = new Date(2026, 11, 22, 12, 0).getTime()
  const log = [
    { id: 'f1', type: 'focus', d: '2026-12-22', at: '09:00', min: 25, stand: false, done: true },
    { id: 'f2', type: 'focus', d: '2026-12-22', at: '09:30', min: 25, stand: true, done: true },
    { id: 'f3', type: 'focus', d: '2026-12-22', at: '10:00', min: 12, stand: false, done: false },
    { id: 'w1', type: 'walk', d: '2026-12-22', at: '10:20', done: true },
    { id: 'w2', type: 'walk', d: '2026-12-21', at: '10:20', done: false },
    { id: 'f4', type: 'focus', d: '2026-12-20', at: '09:00', min: 8, stand: false, done: false },
  ]
  const copy = JSON.stringify(log)
  const r = C.report(log, now)
  assert.deepEqual(plain(r.days.map(d => d.d)), ['2026-12-22'], 'a day with no finished pomodoro is not listed')
  assert.deepEqual(plain(r.days[0].rows.map(x => x.id)), ['f1', 'f2'], 'standing blocks are pomodoros too')
  assert.equal(r.today.sessions, 2)
  assert.equal(r.today.focusMin, 50, 'the 12 minutes stopped early do not count')
  assert.equal(r.totalMin, 50)
  assert.equal(JSON.stringify(log), copy, 'nothing is removed from the saved log')
  const page = fs.readFileSync(path.join(ROOT, 'apps', 'focus.js'), 'utf8')
  const hist = page.slice(page.indexOf('function drawHistory'), page.indexOf("$('history').addEventListener"))
  assert.doesNotMatch(hist, /🚶|🧍|stopped early/, 'every logged row is one tomato')
})

test('tasks reorder by drag: the new order is saved and no task is lost', () => {
  const t = id => ({ id, title: id, est: 1, act: 0, done: false, note: '' })
  const list = [t('a'), t('b'), t('c'), t('d')]
  assert.deepEqual(plain(C.reorder(list, ['b', 'a', 'c', 'd']).map(x => x.id)), ['b', 'a', 'c', 'd'], 'one step up')
  assert.deepEqual(plain(C.reorder(list, ['a', 'c', 'd', 'b']).map(x => x.id)), ['a', 'c', 'd', 'b'], 'to the bottom')
  assert.deepEqual(plain(C.reorder(list, ['c', 'a']).map(x => x.id)), ['c', 'a', 'b', 'd'], 'tasks the drag did not see stay, at the end')
  assert.deepEqual(plain(C.reorder(list, ['a', 'zz', 'b', 'c', 'd']).map(x => x.id)), ['a', 'b', 'c', 'd'], 'an id with no task adds nothing')
  const page = fs.readFileSync(path.join(ROOT, 'apps', 'focus.js'), 'utf8')
  assert.match(page, /class="t-grip"/, 'each task has a drag grip')
  assert.match(page, /addEventListener\('pointermove'/, 'pointer events, so a finger can drag on the tablet')
  assert.match(fs.readFileSync(path.join(ROOT, 'apps', 'focus.css'), 'utf8'), /\.t-grip \{[^}]*touch-action: none/, 'dragging the grip must not scroll the page')
})

test('the timer keeps its end time, so a reload or pause knows exactly what is left', () => {
  const set = C.settings(), now = Date.now()
  const s = C.start(C.state(), set, now)
  assert.equal(C.left(s, set, now + 7 * MIN), 18 * MIN)
  const p = C.pause(s, set, now + 7 * MIN)
  assert.equal(C.left(p, set, now + 60 * MIN), 18 * MIN, 'a paused block does not run down')
  assert.equal(C.start(p, set, now + 60 * MIN).endAt, now + 78 * MIN)
})

test('auto start settings start the next block by themselves', () => {
  const set = C.settings({ autoBreaks: true }), now = Date.now()
  const out = runFocus(C.state(), set, now)
  assert.equal(out.state.status, 'running')
  assert.equal(C.settings().autoBreaks, false)
})

test('Finish At counts the pomodoros left on open tasks plus the breaks between them', () => {
  const set = C.settings(), now = 0
  const f = C.finishAt([{ est: 3, act: 1, done: false }, { est: 1, act: 1, done: true }], set, C.state(), now)
  assert.deepEqual([f.act, f.est, f.todo], [2, 4, 2])
  assert.equal(f.at, (25 + 5 + 25) * MIN)
})

test('the hub has the corner timer and keeps it outside the notebooks', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  assert.match(html, /id="focus-fab-time"/, 'the running mark shows on the Study tools corner button')
  assert.match(html, /<iframe id="focus-frame"/)
  assert.match(html, /<script src="js\/focus-shell\.js"><\/script>/)
  assert.match(html, /id="nav-focus"(?![^>]*data-hub)/, 'a common tool: no data-hub, so both notebooks show it')
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8')
  for (const f of ['js/focus-shell.js', 'apps/focus.html', 'apps/focus-core.js', 'apps/focus.js', 'apps/focus-tick.js', 'apps/focus.css']) assert.ok(sw.includes("'" + f + "'"), f + ' is cached for offline')
})

test('the focus log, tasks and settings sync to GitHub; the running timer stays per device', () => {
  const main = fs.readFileSync(path.join(ROOT, 'js', 'notebook', 'main.js'), 'utf8')
  const keys = main.slice(main.indexOf('const BACKUP_KEYS'), main.indexOf(']', main.indexOf('const BACKUP_KEYS')))
  for (const k of ['focus-log-v1', 'focus-tasks-v1', 'focus-active-task-v1', 'focus-settings-v1']) assert.ok(keys.includes("'" + k + "'"), k)
  assert.ok(!keys.includes("'focus-state-v1'"))
  assert.match(main, /deepKeys: \{ 'focus-tasks-v1': 'id'[,}]/)
})

// Adi, 2026-11-30: History fills itself; no form to add pomodoros by hand.
test('no add-by-hand form: History is filled by the timer only', () => {
  const html = fs.readFileSync(path.join(ROOT, 'apps', 'focus.html'), 'utf8')
  assert.doesNotMatch(html, /add-past|Add pomodoros/)
})

test('history: streak counts days in a row, and today still empty does not break it', () => {
  const now = new Date(2026, 10, 30, 8, 0).getTime()
  const row = (d, min) => ({ type: 'focus', d, at: '09:00', min, stand: false, done: true })
  const log = [row('2026-11-27', 25), row('2026-11-28', 25), row('2026-11-29', 50), row('2026-11-25', 25)]
  let r = C.report(log, now)
  assert.equal(r.streak, 3, '27, 28, 29 in a row; 30 not started yet')
  assert.equal(r.weekMin, 125)
  assert.equal(r.totalMin, 125)
  assert.deepEqual(plain(r.days.map(d => d.d)), ['2026-11-29', '2026-11-28', '2026-11-27', '2026-11-25'], 'newest first')
  r = C.report(log.concat(row('2026-11-30', 25)), now)
  assert.equal(r.streak, 4)
  assert.equal(r.today.focusMin, 25)
  assert.equal(C.report([row('2026-11-27', 25)], now).streak, 0, 'a missed day resets it')
})

test('Adi\'s 4 morning pomodoros of 30 Nov are added once, only on his account', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'focus-shell.js'), 'utf8')
  assert.match(src, /signedInAs !== 'cacti23'/)
  assert.match(src, /for \(var i = 0; i < 4; i\+\+\) log\.push\(\{ id: 'seed-2026-11-30-' \+ i, type: 'focus', d: '2026-11-30'/)
  assert.match(src, /title: '30th November', est: 20, act: 4/)
})

test('sounds: a click on start and pause (on by default), the alarm when a block ends', () => {
  assert.equal(C.settings().clickSound, true)
  assert.equal(C.settings().alarm, 'bell')
  const page = fs.readFileSync(path.join(ROOT, 'apps', 'focus.js'), 'utf8')
  assert.match(page, /click\(starting\)/)
  assert.match(page, /if \(complete\) \{ ring\(\)/)
})

// Adi, 2026-12-08: the block ended with no sound. Chrome mutes a copy you never clicked (the hub panel, or
// a reloaded tab), so that copy asks the other open copies to ring; Start asks for pop-up permission.
test('a copy that cannot play asks the other copies to ring; Start asks for notifications', () => {
  const page = fs.readFileSync(path.join(ROOT, 'apps', 'focus.js'), 'utf8')
  assert.match(page, /function ring\(\) \{ if \(canPlay\(\)\) alarm\(\); else if \(bell\) bell\.postMessage\('ring'\) \}/)
  assert.match(page, /e\.data === 'ring' && canPlay\(\)\) alarm\(\)/)
  assert.match(page, /if \(starting\) askNotify\(\)/)
  assert.doesNotMatch(page, /\{ once: true \}/, 'every click can wake the sound, not just the first')
})

// Adi, 2026-11-30: the timer lives pinned in its own tab; the hub only says whether it runs, never the time left.
test('the hub shows running or paused, never the countdown', () => {
  const shell = fs.readFileSync(path.join(ROOT, 'js', 'focus-shell.js'), 'utf8')
  assert.doesNotMatch(shell, /endAt|leftMs|padStart/, 'the hub never works out the time left')
  assert.match(shell, /time\.textContent = on \? word : ''/)
  assert.match(shell, /document\.title = document\.title\.replace\(PREFIX, ''\)/, 'no countdown in the hub tab title')
})

test('the focus page has its own tomato favicon, not the hub one', () => {
  const html = fs.readFileSync(path.join(ROOT, 'apps', 'focus.html'), 'utf8')
  assert.match(html, /<link rel="icon" href="\.\.\/icons\/focus\.svg"/)
  assert.ok(fs.existsSync(path.join(ROOT, 'icons', 'focus.svg')))
})

test('the beat lands on the block end, so the alarm is not up to a second late', () => {
  const vm = require('vm')
  const src = fs.readFileSync(path.join(ROOT, 'apps', 'focus-tick.js'), 'utf8')
  let now = 10000, delay = null, posted = 0
  const box = { Date: { now: () => now }, postMessage: () => posted++, clearTimeout () {}, setTimeout: (f, ms) => { delay = ms } }
  vm.runInNewContext(src, box)
  box.onmessage({ data: now + 25 * 60000 + 370 })
  assert.equal(delay, 370, 'next beat waits for the end time\'s whole second')
  assert.ok(posted >= 2)
})

test('Pause keeps the mode colour in a break, never the filled-button text colour', () => {
  const css = fs.readFileSync(path.join(ROOT, 'apps', 'focus.css'), 'utf8')
  // A break-only colour rule on .start outranks .start.on, so the outlined Pause went dark (dark theme)
  // or white (light theme) on a see-through button.
  assert.doesNotMatch(css, /body\.mode-(short|long) \.start(?!\.on|:not)[^{]*\{[^}]*color/)
  assert.match(css, /\.start\.on \{[^}]*color: var\(--mode\)/)
})

test('clicking the Focus tab in the break after a full cycle starts a fresh cycle', () => {
  const set = C.settings(), now = Date.UTC(2026, 11, 1, 4)
  let s = C.state({}, set)
  for (let i = 0; i < 4; i++) {
    s = runFocus(s, set, now).state
    if (i < 3) s = C.state(C.advance(C.start(s, set, now), set, now + C.dur(s.mode, set), true).state, set)
  }
  assert.equal(s.round, 4, 'the break after block 4 shows the whole cycle done')
  s = C.state(C.setMode(s, 'focus'), set)
  assert.equal(s.round, 0, 'the next focus block is block 1 again, sitting')
  assert.equal(runFocus(s, set, now).state.round, 1)
})

test('a count saved past the cycle folds back into one cycle', () => {
  const set = C.settings()
  assert.equal(C.state({ mode: 'focus', round: 15 }, set).round, 3, '15 done = 3 into the 4th cycle')
  assert.equal(C.state({ mode: 'short', round: 8 }, set).round, 4, 'a break after a full cycle still shows it full')
  assert.equal(C.state({ mode: 'short', round: 5 }, set).round, 1)
  assert.equal(C.state({ mode: 'focus', round: 2 }, set).round, 2)
})

test('the walk icon is ticked once the standing block after it is started, not while it waits', () => {
  const js = fs.readFileSync(path.join(ROOT, 'apps', 'focus.js'), 'utf8')
  assert.match(js, /const begun = s\.mode === 'focus' && s\.status !== 'idle'/)
  assert.match(js, /s\.round > c\.after \|\| \(s\.round === c\.after && begun\) \? 'done' : ''/)
})

test('a new day starts a fresh cycle, unless a block is still running', () => {
  const set = C.settings()
  const day1 = new Date(2026, 11, 1, 22).getTime(), day2 = new Date(2026, 11, 2, 9).getTime()
  const after = runFocus(C.state({}, set, day1), set, day1).state
  assert.equal(after.day, LocalKey(day1), 'the block end stamps the day')
  assert.equal(C.state(after, set, day1).round, 1, 'same day keeps the count')
  const next = C.state(after, set, day2)
  assert.deepEqual([next.round, next.mode, next.status], [0, 'focus', 'idle'], 'next morning starts at block 1')
  const late = C.start(C.state({ round: 2, day: LocalKey(day1) }, set, day1), set, day1)
  assert.equal(C.state(late, set, day2).round, 2, 'a block running past midnight is left alone')
})
function LocalKey(t) { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }

test('the tab icon is red while focus runs, green in a break, grey otherwise', () => {
  const js = fs.readFileSync(path.join(ROOT, 'apps', 'focus.js'), 'utf8')
  assert.match(js, /const key = s\.status === 'running' \? s\.mode : 'off'/)
  assert.match(js, /ICON_FILL = \{ focus: '#e5484d', short: '#30a46c', long: '#12a594', off: '#8b8d98' \}/)
  assert.match(js, /document\.querySelector\('link\[rel=icon\]'\)\.href = 'data:image\/svg\+xml,'/)
})

test('Start always has a task: a missing or finished pick falls back to the newest open task', () => {
  const list = [{ id: 'a', done: true }, { id: 'b', done: false }, { id: 'c', done: false }]
  assert.equal(C.pickTask(list, 'b'), 'b', 'a valid pick stays')
  assert.equal(C.pickTask(list, 'gone'), 'c', 'a deleted pick falls back to the newest open task')
  assert.equal(C.pickTask(list, 'a'), 'c', 'a finished pick too')
  assert.equal(C.pickTask([{ id: 'a', done: true }], null), null, 'no open task, no pick')
})

test('blocks logged with no task are credited once to the named task', () => {
  const log = [
    { id: 'f1', type: 'focus', d: '2026-12-03', min: 25, done: true },
    { id: 'f2', type: 'focus', d: '2026-12-03', min: 25, done: true, task: '3 Dec' },
    { id: 'f3', type: 'focus', d: '2026-12-03', min: 12, done: false },
    { id: 'f4', type: 'focus', d: '2026-12-02', min: 25, done: true },
    { id: 'f5', type: 'focus', d: '2026-12-03', min: 25, done: true },
  ]
  const tasks = [{ id: 't1', title: '3 Dec', est: 20, act: 1 }]
  const fixed = plain(C.creditUntagged(tasks, log, '2026-12-03', '3 Dec', 'fix-3dec'))
  assert.deepEqual([fixed[0].act, fixed[0]['fix-3dec']], [3, true], 'only finished, untagged blocks of that day count')
  assert.equal(C.creditUntagged(fixed, log, '2026-12-03', '3 Dec', 'fix-3dec'), null, 'never twice')
  assert.equal(C.creditUntagged([{ id: 'x', title: 'Other', act: 0 }], log, '2026-12-03', '3 Dec', 'fix-3dec'), null)
})

test('switching tabs keeps the time left in a block, so Focus → Short break → Focus resumes it', () => {
  const set = C.settings(), t0 = Date.UTC(2026, 11, 7, 12)
  let s = C.start(C.state({}, set, t0), set, t0)
  const t1 = t0 + 23 * MIN
  s = C.state(C.setMode(s, 'short', set, t1), set, t1)
  assert.equal(s.mode, 'short')
  assert.equal(C.left(s, set, t1), 5 * MIN, 'the break starts fresh')
  s = C.state(plain(C.setMode(s, 'focus', set, t1 + 10000)), set, t1 + 10000)
  assert.equal(s.mode, 'focus')
  assert.equal(s.status, 'paused', 'the focus block comes back paused, not reset')
  assert.equal(C.left(s, set, t1), 2 * MIN, 'with the 2 minutes it had left')
  assert.equal(s.startedAt, t0, 'and its start time, so the log row stays one session')
  const done = C.advance(C.start(s, set, t1), set, t1 + 2 * MIN, true)
  assert.equal(done.rows[0].min, 25)
  assert.equal(done.state.round, 1)
})

test('a block left for another tab also resumes when the other block ends on its own', () => {
  const set = C.settings(), t0 = Date.UTC(2026, 11, 7, 12)
  let s = C.pause(C.start(C.state({}, set, t0), set, t0), set, t0 + 20 * MIN)
  s = C.start(C.state(C.setMode(s, 'short', set, t0 + 20 * MIN), set), set, t0 + 20 * MIN)
  const next = C.state(plain(C.advance(s, set, t0 + 25 * MIN, true).state), set)
  assert.equal(next.mode, 'focus')
  assert.equal(C.left(next, set, 0), 5 * MIN, 'the 5 focus minutes left are back')
  assert.equal(next.round, 0, 'the unfinished block is still block 1')
})

// Adi, 2026-12-08: a break showed 4:59 at its start: a break parked by a tab click came back after the next focus block.
test('a break after a finished focus block is always fresh, never a parked one', () => {
  const set = C.settings(), t0 = Date.UTC(2026, 11, 8, 10)
  let s = C.start(C.state({}, set, t0), set, t0)
  s = C.start(C.state(C.setMode(s, 'short', set, t0 + MIN), set), set, t0 + MIN)
  s = C.state(plain(C.setMode(s, 'focus', set, t0 + MIN + 1000)), set, t0 + MIN + 1000)
  assert.ok(s.held.short, 'the 4:59 break was parked')
  const next = C.state(plain(C.advance(C.start(s, set, t0 + 2 * MIN), set, t0 + 26 * MIN, true).state), set)
  assert.equal(next.mode, 'short')
  assert.equal(C.left(next, set, t0 + 26 * MIN), 5 * MIN, 'the new break has its full 5 minutes')
  assert.deepEqual(plain(next.held), {})
})

test('an untouched block is not kept, and a fresh tab still starts fresh', () => {
  const set = C.settings(), t0 = Date.UTC(2026, 11, 7, 12)
  let s = C.setMode(C.state({}, set, t0), 'short', set, t0)
  s = C.setMode(s, 'focus', set, t0)
  assert.equal(s.status, 'idle')
  assert.equal(C.left(s, set, t0), 25 * MIN)
  assert.deepEqual(plain(C.state({ mode: 'focus', held: { short: { leftMs: 'x' }, bogus: 1 } }, set).held), {}, 'bad saved blocks are dropped')
})

test('the lost 7 Dec block is added once, to the 7 Dec task', () => {
  const row = { id: 'fix-7dec', type: 'focus', d: '2026-12-07', at: '18:05', min: 23, stand: false, done: true }
  const tasks = [{ id: 'a', title: '7 Dec', act: 3 }, { id: 'b', title: 'Other', act: 1 }]
  const out = plain(C.addLost(tasks, [], row, '7 Dec'))
  assert.deepEqual([out.tasks[0].act, out.tasks[1].act], [4, 1])
  assert.equal(out.log.length, 1); assert.equal(out.log[0].task, '7 Dec')
  assert.equal(C.cleanLog(out.log).length, 1, 'the row passes the log check')
  assert.equal(C.addLost(out.tasks, out.log, row, '7 Dec'), null, 'never twice, also after sync brings the row')
  assert.equal(C.addLost([{ id: 'x', title: 'Other' }], [], row, '7 Dec'), null, 'no 7 Dec task, nothing added')
  const full = plain(C.addLost(out.tasks, out.log, Object.assign({}, row, { min: 25 }), '7 Dec'))
  assert.equal(full.log.length, 1); assert.equal(full.log[0].min, 25, 'the 23-minute row becomes 25')
  assert.equal(full.tasks[0].act, 4, 'the task is not counted again')
  assert.match(fs.readFileSync(path.join(ROOT, 'apps', 'focus.js'), 'utf8'), /id: 'fix-7dec-2'/)
})

test('the end-of-block pop-up closes itself after a minute (Adi, 2026-12-23)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'apps', 'focus.js'), 'utf8')
  const fn = src.match(/const NOTIFY_CLOSE_MS = \d+\nfunction notify\([\s\S]*?\n\}/)
  assert.ok(fn, 'notify() is where the pop-up is made')
  const made = [], timers = []
  class FakeNotification {
    constructor(title, opts) { this.title = title; this.opts = opts; this.closed = false; made.push(this) }
    close() { this.closed = true }
  }
  FakeNotification.permission = 'granted'
  const sb = { window: {}, Notification: FakeNotification, set: () => ({ notify: true }), setTimeout: (f, ms) => timers.push({ f, ms }) }
  sb.window.Notification = FakeNotification
  vm.createContext(sb)
  vm.runInContext(fn[0] + '\nnotify("☕ Short break", "Look away from the screen.")', sb)
  assert.equal(made.length, 1, 'the pop-up still shows')
  assert.equal(timers.length, 1)
  assert.equal(timers[0].ms, 60000, 'it closes after one minute')
  assert.equal(made[0].closed, false, 'it stays until the minute is up')
  timers[0].f()
  assert.equal(made[0].closed, true, 'then it closes by itself')
})
