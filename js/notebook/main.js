// 📓 Notebook (index.html) · Start-up, the registered actions, synced keys and cloud sync. Loaded last: it wires up what the other files define.
// Plain scripts that share one global scope, loaded in this order by index.html (see CLAUDE.md).

// ─── INIT ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  syncThemeIcon()
  document.getElementById('sidebar')?.addEventListener('click', _closeDrawerOnPick)
  _loadQpState()
  buildNav()
  try { if (localStorage.getItem('dsa-sidebar-apps-open') === '1') document.getElementById('sidebar-apps').open = true } catch (e) {}
  // Before _restoreView: a shared page (Paper Club, Study Sites) keeps the notebook it was opened in.
  try { setHubMode(localStorage.getItem(HUB_MODE_KEY)) } catch { setHubMode('dsa') }
  _restoreView()
  _scheduleWarmFrames()
})

// Keep a backgrounded tab from clobbering a more-recently-active one: each tab only
// loads dashboard/practice state from localStorage ONCE, into its own in-memory copy
// (_qpResults, _qpDoneThisSession, ...) — it never re-reads disk between actions. If
// you leave a tab open, grade a fresh batch in a DIFFERENT tab, then come back and
// interact with the old one, it would otherwise save ITS stale in-memory copy over
// the newer one on disk, making today's grading look like it "disappeared". Re-sync
// from disk the moment a tab regains focus/visibility, before you can act in it.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { _flushNoteSaves(); return }
  _loadQpState()
  _renderQuickPractice()
  _psResyncFromDisk()
})
window.addEventListener('pagehide', () => _flushNoteSaves())
// Another tab wrote the per-topic sessions: adopt them now, before this tab can save over them.
window.addEventListener('storage', e => { if (e.key === PS_SESSION_KEY) _psResyncFromDisk() })

// Same clobber as above, for the per-topic practice panel: _psSaveSession writes THIS tab's
// in-memory set (items, graded-this-session...) for the open topic, so a tab that sat in the
// background would overwrite the grades another tab saved meanwhile. Rebuild the open topic's
// panel from disk instead (_buildPracticePanel restores a saved session whenever the in-memory
// set is empty — the same path a reload or topic switch takes).
function _psResyncFromDisk() {
  const topicKey = _psCurrentTopic
  const mod = topicKey && TOPIC_MODULES[topicKey]
  if (!mod || topicKey !== currentTopicKey) return
  _psCurrentItems = []
  _psDoneThisSession = new Set()
  const html = _buildPracticePanel(topicKey, mod)
  const body = document.getElementById('ps-body')
  if (body) body.innerHTML = html
}

// ── ACTIONS ─────────────────────────────────────────────────────────────────
// The page has no inline event handlers (the CSP in vercel.json blocks them). Elements name an
// action instead (data-click="loadTopic" data-args='["trees"]', see js/actions.js), and only the
// actions registered here can run. Add a function here when markup starts naming it.
// Study tools dock: the open/closed state lives on the toggle's aria-expanded (CSS reads it), no copy.
function toggleStudyTools(open) {
  const btn = document.getElementById('study-tools-toggle')
  if (!btn) return
  btn.setAttribute('aria-expanded', String(typeof open === 'boolean' ? open : btn.getAttribute('aria-expanded') !== 'true'))
}
// Picking a tool, clicking elsewhere or Escape closes it.
document.addEventListener('click', e => {
  const dock = document.getElementById('study-tools')
  if (!dock || e.target.closest('#study-tools-toggle')) return
  if (!dock.contains(e.target) || e.target.closest('.nav-link')) toggleStudyTools(false)
})
// Search shows its shortcut in the platform's own spelling (⌘K on a Mac, Ctrl+K elsewhere).
document.addEventListener('DOMContentLoaded', () => {
  const box = document.getElementById('global-search-input')
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || '')
  if (box) box.title = 'Search (' + (mac ? '⌘K' : 'Ctrl+K') + ')'
})
// Keyboard: Esc closes the dock, T toggles it, Ctrl/Cmd+K jumps to search (the usual app shortcut).
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') return toggleStudyTools(false)
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    const box = document.getElementById('global-search-input')
    if (box && !box.hidden) { e.preventDefault(); box.focus(); box.select() }
    return
  }
  const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')
  if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 't') {
    const dock = document.getElementById('study-tools')
    if (dock && dock.getClientRects().length) toggleStudyTools()
  }
})
function _rememberAppsOpen(open) { try { localStorage.setItem('dsa-sidebar-apps-open', open ? '1' : '0') } catch (e) {} }
function _clearNoteSearchOnEscape(_value, ev, input) {
  if (ev.key !== 'Escape') return
  input.value = ''
  _onNoteSearch('')
}
function _subInputKey(lcKey, ev) {
  if (ev.key === 'Enter') saveSubmissionFromInput(lcKey)
  else if (ev.key === 'Escape') cancelAddSubmission(lcKey)
}
function _openSubMenuAdd(lcKey) {
  _renderSubMenu(lcKey, true)
  document.getElementById('sub-menu-input')?.focus({ preventScroll: true })
}
Actions.register({
  timerSet: (id, mins, btn) => TIMERS[id].set(mins, btn), timerToggle: id => TIMERS[id].toggle(), timerReset: id => TIMERS[id].reset(),
  _adjSolveCount, _captureNoteDraft, _closeSubMenu, _dashOpenRevision, _dashPracticeRung, _jumpToQuestion, _onNoteSearch,
  _practiceGrade, _psAdjCount, _psClear, _psGenerateGraded, _psRecallGrade, _psSetAll,
  _psSetMode, _psSetRevisePatterns, _psShuffle,
  _psToggleRevisePattern, _qpAdjCount, _qpClear, _qpGenerate, _qpReviseGrade, _qpSelectAll,
  _qpSetRung, _qpToggleRevised, _qpToggleTopic, _queueNoteSave,
  _saveNoteEditorHeight, _toggleNoteEditorExpand, cancelAddSubmission, cancelNoteEditor, cycleQuestionStatus, editTopicNote,
  goToQuestion, gradeRevise, handleGlobalSearch, loadDashboard, loadEmbed, loadGoogle, loadList, loadRecent,
  loadTopic, onAnimBtnClick, onPinBtnClick, onSubBtnClick, printTopicNote, removeAnimation,
  removeSubmission, removeTopicNote, saveAnimationFromMenu, saveNoteFromTextarea, saveSubmissionFromInput, saveSubmissionFromMenu,
  saveTopicNoteFromEditor, scrollToTop, setCompanyFilter, setFreqFilter, setQFilter, showAddSubmission,
  showTopicTab, skipToDailyQuestion, startNewTopicNote, switchHub, toggleAllNotes, toggleNoteOpen,
  toggleSidebar, toggleTheme, toggleTopicNotePin, sdTreeBy, sdTreeFilter, sdTreeToggle, sdSecToggle, sdOpenCard, sdAllNotes,
  'DataSync.account': () => DataSync.account(),
  open: (url, target) => window.open(url, target),
  _rememberAppsOpen, toggleStudyTools, _clearNoteSearchOnEscape, _subInputKey, _openSubMenuAdd,
  onAddVideoClick, saveMyVideoFromMenu, removeMyVideo,
})

// ── SYNCED KEYS ─────────────────────────────────────────────────────────────
// Not synced on purpose: 'dsa-theme' (light/dark is each device's own choice) and
// 'dsa-revise-migrated-v1' (a one-time migration flag every device sets for itself on load).
const BACKUP_KEYS = [
  'dsa-progress-v1',
  'dsa-notes-v1',
  'dsa-topic-notes-v1',
  'dsa-submissions-v1',
  'dsa-animations-v1',
  'dsa-my-videos-v1',   // ▶ your own pasted YouTube solution links
  'dsa-pins-v1',   // legacy: pins UI was removed, kept so old pins survive sync
  'dsa-question-pins-v1',   // 📌 bookmark pins (the topic's Pinned list); no logic reads them
  'dsa-solve-counts-v1',
  'dsa-seen-v1',
  'dsa-revise-v1',
  'dsa-code-force-v1',
  'dsa-recent-log-v1',
  'dsa-last-practiced-v1',
  'dsa-review-interval-v1',
  'dsa-streak-v1',
  'dsa-qp-state-v1',
  'dsa-practice-session-v1',
  'paper-club-v1',  // written by papers/paper-club.html (same origin), synced with the rest
  'postmortems-v1', // written by papers/postmortems.html, same as above
  'google-log-reviews-v1',     // written by google/google-onsite-log.html: review count per experience
  'google-log-reviewed-at-v1',  // ...and the date of the last review
  'jobs-applications-v1',       // written by jobs/applications.html: one entry per job, merged job by job
  'sd-quiz-practice-v1',        // written by sysdesign/my-questions.html: question ID → last self-grade, count, date (no question text)
  'sd-drill100-v1',             // old 💯 100 Drill grades (v792): kept so a device that still has them syncs them until my-questions.js carries them over
  // 🍅 written by apps/focus.html (the corner panel's iframe): the day log, tasks and settings follow Adi
  // to every device. The running timer itself (focus-state-v1) stays per device: a block runs on one screen.
  'focus-log-v1', 'focus-tasks-v1', 'focus-active-task-v1', 'focus-settings-v1',
  // 🍅 written by the Pomodoro site blocker extension on the tracker's pages: the blocked sites and
  // their tier, so a new Chrome gets the list back (extension/rules.js sitesSync).
  'site-blocker-sites-v1',
  // 🖍️ written by the Margin Notes extension on the tracker's pages: every highlight and note, page by
  // page, so they save to the account by themselves (syncPlan in the private repo cacti23/margin-notes).
  'margin-notes-v1'
]

// Cloud sync (shared module in sync.js): reuse the BACKUP_KEYS allowlist.
if (window.DataSync) {
  DataSync.init({
    appId: 'dsa',
    keys: BACKUP_KEYS,
    versionLabel: 'DSA Notebook',
    autoPush: true,                                  // upload a few seconds after each edit
    // Rewritten on load / per-device / by every grade and page visit (the two practice-session
    // keys hold which set is on screen, not progress): still synced, but not "edits", so they
    // never make a stale device look edited and merge instead of fast-forwarding.
    noiseKeys: ['dsa-streak-v1', 'dsa-qp-state-v1', 'dsa-practice-session-v1'],
    maxKeys: ['dsa-solve-counts-v1', 'google-log-reviews-v1'],   // on conflict keep the larger count
    // Two devices both edited the task list: union the tasks by id (a task's act count changes,
    // so a whole-entry union would show the same task twice).
    // Margin Notes: two devices that both changed one page keep both sides' highlights (by id); the
    // extension then settles each highlight by its newest edit and its delete marks.
    deepKeys: { 'focus-tasks-v1': 'id', 'margin-notes-v1': 'id' }
  })
  // No Sync or Pull button: check the cloud on every open and whenever the person comes back
  // to the tab, so another device's edits show up by themselves (edits upload via autoPush).
  DataSync.autoSync({ everyOpen: true, onReturn: true })
}
