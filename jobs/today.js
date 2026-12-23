// ☀️ Today: the daily start. Reads the feed and the application list; stores nothing of its own.
(function () {
  'use strict'
  const APP_KEY = 'jobs-applications-v1'
  const TERMINAL = ['🎉 Offer', '❌ Rejected', '🚩 Skipped']
  const MAX_NEW = 12
  // Roles closest to what the owner targets come first; the rest keep feed order.
  const RANK = { 'Forward-deployed': 0, 'Full-stack': 0, 'AI / ML': 0, Backend: 0, Frontend: 1, 'Product engineering': 1, 'Software engineering': 1 }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const state = { feed: null }

  function apps() { try { const x = JSON.parse(localStorage.getItem(APP_KEY)); return x && typeof x === 'object' && !Array.isArray(x) ? x : {} } catch { return {} } }
  function hoursAgo(iso, now) {
    const ms = now - new Date(iso).getTime()
    return Number.isFinite(ms) && ms >= 0 ? ms / 3600000 : null
  }
  function ageLabel(h) { return h === null ? 'date unknown' : h < 1 ? 'just now' : h < 48 ? Math.floor(h) + ' h ago' : Math.floor(h / 24) + ' days ago' }
  function link(url, text) { return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + ' ↗</a>' }
  function section(id, rows, empty) { document.getElementById(id).innerHTML = rows.length ? '<ul class="today-list">' + rows.join('') + '</ul>' : '<p class="none">' + empty + '</p>' }

  function newRoles(feed, saved, now) {
    const urls = new Set(Object.values(saved).map(x => x && x.url))
    return feed.jobs
      .filter(j => (j.where === 'in' || j.where === 'on') && !urls.has(j.url))
      .map(j => ({ j, h: hoursAgo(j.posted || j.firstSeen, now) }))
      .filter(x => x.h !== null && x.h <= 72)
      .sort((a, b) => ((RANK[a.j.roleFit] ?? 2) - (RANK[b.j.roleFit] ?? 2)) || ((a.j.where === 'in' ? 0 : 1) - (b.j.where === 'in' ? 0 : 1)) || a.h - b.h)
      .slice(0, MAX_NEW)
  }
  function render() {
    const now = Date.now(), all = apps(), f = state.feed, today = LocalDate.key()
    const entries = Object.entries(all).filter(([, j]) => j && typeof j === 'object')
    document.getElementById('t-updated').textContent = f && f.updated ? 'Feed checked ' + ageLabel(hoursAgo(f.updated, now)) + '.' : f === null ? 'Checking the feed…' : 'The feed has not loaded.'
    const fresh = f && Array.isArray(f.jobs) ? newRoles(f, all, now) : []
    // Follow-ups and saved jobs are local, so they show at once; only new roles wait for the feed.
    if (f === null) document.getElementById('t-new-body').innerHTML = '<p class="none">⏳ Loading new roles…</p>'
    else section('t-new-body', fresh.map(({ j, h }) =>
      '<li><b>' + esc(j.company) + '</b> · ' + link(j.url, j.title) + ' <span class="note">' + esc(j.location) + ' · ' + (j.where === 'in' ? '🇮🇳 Remote India' : '🏢 India on-site') + ' · ' + ageLabel(h) + '</span> ' +
      '<button type="button" class="btn quiet save-job" data-url="' + esc(j.url) + '">＋ Save</button> ' + JobReferral.button('data-url="' + esc(j.url) + '"') + '</li>'), 'Nothing new in the last 3 days that you have not already saved. Check the 📡 Feed with a 7-day filter.')
    section('t-follow-body', entries.filter(([, j]) => j.followUp && j.followUp <= today && !TERMINAL.includes(j.status))
      .sort((a, b) => a[1].followUp.localeCompare(b[1].followUp))
      .map(([, j]) => '<li><b>' + esc(j.company) + '</b> · ' + (j.url ? link(j.url, j.role || 'job') : esc(j.role)) + ' <span class="note">' +
        (j.status === JobReferral.STATUS && j.referralAsked ? '🤝 Follow up on the referral you asked for on ' + esc(j.referralAsked) + '?' : 'follow up ' + esc(j.followUp)) + '</span></li>'), 'No follow-ups due. Set a follow-up date when you apply.')
    section('t-saved-body', entries.filter(([, j]) => j.status === '🔖 Saved' && !j.applied)
      .sort((a, b) => String(a[1].posted || a[1].savedOn || '').localeCompare(String(b[1].posted || b[1].savedOn || '')))
      .map(([id, j]) => '<li><b>' + esc(j.company) + '</b> · ' + (j.url ? link(j.url, j.role || 'job') : esc(j.role)) + ' <span class="note">' + (j.posted ? 'posted ' + esc(j.posted) : j.savedOn ? 'saved ' + esc(j.savedOn) : '') + '</span> ' +
        JobReferral.button('data-id="' + esc(id) + '"') + '</li>'), 'No saved jobs waiting.')
  }
  function save(j) {
    const all = apps()
    if (Object.values(all).some(x => x && x.url === j.url)) return
    const id = 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    let posted = ''
    try { if (j.posted) posted = LocalDate.key(new Date(j.posted)) } catch { /* bad date */ }
    all[id] = { added: new Date().toISOString(), savedOn: LocalDate.key(), company: j.company, role: j.title, url: j.url, where: j.where, found: 'Tracker today page', posted, applied: '', status: '🔖 Saved', checks: [], matchReason: j.matchReason || '' }
    try { localStorage.setItem(APP_KEY, JSON.stringify(all)) } catch { /* storage blocked */ }
  }
  // 🤝 Refer on a new role (by its link) or a saved one (by its id). Asking moves it out of
  // "Saved, not applied" and into the follow-ups, FOLLOW_DAYS from today.
  function referFields(j) {
    let posted = ''
    try { if (j.posted) posted = LocalDate.key(new Date(j.posted)) } catch { /* bad date */ }
    return { company: j.company, role: j.title, url: j.url, where: j.where, found: 'Tracker today page', posted, matchReason: j.matchReason || '' }
  }
  for (const id of ['t-new-body', 't-saved-body']) document.getElementById(id).addEventListener('click', e => {
    const r = e.target.closest('button.refer-job')
    if (!r) return
    if (r.dataset.id) {
      const j = apps()[r.dataset.id]
      if (j) JobReferral.ask({ company: j.company, role: j.role, url: j.url }, r.dataset.id)
    } else {
      const job = state.feed && state.feed.jobs.find(x => x.url === r.dataset.url)
      if (job) JobReferral.ask(referFields(job))
    }
    render()
  })
  document.getElementById('t-new-body').addEventListener('click', e => {
    const b = e.target.closest('button.save-job')
    const job = b && state.feed.jobs.find(x => x.url === b.dataset.url)
    if (job) { save(job); render() }
  })
  render()
  // no-cache, not no-store: the browser asks "changed?" and gets a tiny 304 when the feed is the same.
  window.fetch('feed.json', { cache: 'no-cache' }).then(r => r.json()).then(f => { state.feed = f; render() })
    .catch(() => { state.feed = undefined; render(); document.getElementById('t-new-body').innerHTML = '<p class="none">Could not load the feed. Check your connection and reload.</p>' })
  window.__today = { newRoles, hoursAgo, save, apps, referFields }
})()
