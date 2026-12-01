// 📋 My applications: one object per job, keyed by id, in 'jobs-applications-v1'. The hub lists
// that key in BACKUP_KEYS, so it syncs like Paper Club; an object map (not an array) lets the sync
// merge job by job, so a job added on the phone and another on the laptop both survive.
(function () {
  'use strict'
  const KEY = 'jobs-applications-v1'
  const STATUSES = ['🔖 Saved', '📨 Applied', '🗣 Interviewing', '🎉 Offer', '❌ Rejected', '🚩 Skipped']
  const CHECKS = ['On the company careers page', 'Posted in the last 30 days', 'Location really fits', 'Real recruiter', 'No ghost-job reviews', 'Pay checks out']
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  let filter = 'all'

  function load() {
    try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} } catch { return {} }
  }
  function save(all) {
    try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* storage blocked: the page still works for this visit */ }
  }
  // Whole days from the post to the application; null when either date is missing.
  function daysToApply(j) {
    if (!j.posted || !j.applied) return null
    return Math.round((new Date(j.applied + 'T00:00') - new Date(j.posted + 'T00:00')) / 86400000)
  }
  function speed(j) {
    const d = daysToApply(j)
    if (d === null) return '<span class="note">-</span>'
    const cls = d <= 2 ? 'fast' : d <= 4 ? 'slow' : 'low'
    return '<span class="' + cls + '">' + (d <= 0 ? 'same day' : d + (d === 1 ? ' day' : ' days')) + '</span>'
  }
  function render() {
    const all = load()
    const list = Object.entries(all).sort((a, b) => String(b[1].added).localeCompare(String(a[1].added)))
    const count = s => list.filter(([, j]) => j.status === s).length
    document.getElementById('summary').innerHTML =
      '<button type="button" class="chip" data-s="all" aria-pressed="' + (filter === 'all') + '">All <b>' + list.length + '</b></button>' +
      STATUSES.map(s => '<button type="button" class="chip" data-s="' + esc(s) + '" aria-pressed="' + (filter === s) + '">' + esc(s) + ' <b>' + count(s) + '</b></button>').join('')
    const shown = list.filter(([, j]) => filter === 'all' || j.status === filter)
    document.getElementById('rows').innerHTML = shown.length ? shown.map(([id, j]) =>
      '<tr><td>' + (j.url && /^https?:\/\//i.test(j.url) ? '<a href="' + esc(j.url) + '" target="_blank" rel="noopener">' + esc(j.company) + ' ↗</a>' : esc(j.company)) + '</td>' +
      '<td>' + esc(j.role) + '</td><td>' + (JOB_WHERE[j.where] || '') + '</td><td>' + esc(j.found) + '</td>' +
      '<td>' + speed(j) + '</td><td>' + (Array.isArray(j.checks) ? j.checks.length : 0) + '/6</td>' +
      '<td>' + esc(j.nextAction || '') + '</td><td>' + esc(j.followUp || '') + '</td>' +
      '<td><div>' + esc(j.contact || '') + '</div><div class="note">' + esc(j.salary || '') + ' · ' + esc(j.resumeVersion || '') + '</div><div class="note">' + esc(j.notes || '') + '</div></td>' +
      '<td><select data-id="' + esc(id) + '" aria-label="Status of ' + esc(j.company) + '">' + STATUSES.map(s => '<option' + (s === j.status ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select>' +
      '<div class="note">' + (Array.isArray(j.history) ? j.history.map(h => esc(h.status) + ' · ' + esc((h.at || '').slice(0,10))).join(' → ') : '') + '</div></td>' +
      '<td><button type="button" class="btn quiet" data-del="' + esc(id) + '" aria-label="Delete ' + esc(j.company) + '">✕</button></td></tr>'
    ).join('') : '<tr><td colspan="11" class="note">No jobs yet. Add the first one above: company, role and link are enough.</td></tr>'
  }

  function add(fields) {
    const all = load()
    const id = 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    all[id] = Object.assign({ added: new Date().toISOString() }, fields)
    save(all)
    return id
  }

  document.getElementById('f-status').innerHTML = STATUSES.map(s => '<option>' + esc(s) + '</option>').join('')
  document.getElementById('f-status').value = STATUSES[1]
  document.getElementById('f-applied').value = LocalDate.key()
  document.getElementById('f-checks').insertAdjacentHTML('beforeend', CHECKS.map((c, i) => '<label><input type="checkbox" value="' + i + '"> ' + esc(c) + '</label>').join(''))
  document.getElementById('sources').innerHTML = JOB_SOURCES.map(s => '<option value="' + esc(s.n) + '"></option>').join('')

  document.getElementById('add').addEventListener('submit', e => {
    e.preventDefault()
    const v = id => document.getElementById(id).value.trim()
    add({
      company: v('f-company'), role: v('f-role'), url: v('f-url'), where: v('f-where'), found: v('f-found'),
      posted: v('f-posted'), applied: v('f-applied'), status: v('f-status'),
      nextAction: v('f-next-action'), followUp: v('f-follow-up'), contact: v('f-contact'),
      salary: v('f-salary'), resumeVersion: v('f-resume'), notes: v('f-notes'),
      history: [{ status: v('f-status'), at: new Date().toISOString() }],
      checks: [...document.querySelectorAll('#f-checks input:checked')].map(c => Number(c.value))
    })
    for (const id of ['f-company', 'f-role', 'f-url', 'f-found', 'f-posted', 'f-next-action', 'f-follow-up', 'f-contact', 'f-salary', 'f-resume', 'f-notes']) document.getElementById(id).value = ''
    document.querySelectorAll('#f-checks input').forEach(c => { c.checked = false })
    render()
    document.getElementById('f-company').focus()
  })
  document.getElementById('rows').addEventListener('change', e => {
    const sel = e.target.closest('select[data-id]')
    if (!sel) return
    const all = load()
    if (all[sel.dataset.id]) {
      const job = all[sel.dataset.id]
      if (job.status !== sel.value) {
        job.status = sel.value
        if (!Array.isArray(job.history)) job.history = []
        job.history.push({ status: sel.value, at: new Date().toISOString() })
      }
      save(all)
    }
    render()
  })
  // Two clicks to delete (the frame can't show confirm()): the first arms the button.
  document.getElementById('rows').addEventListener('click', e => {
    const b = e.target.closest('button[data-del]')
    if (!b) return
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Delete?'; return }
    const all = load()
    delete all[b.dataset.del]
    save(all)
    render()
  })
  document.getElementById('summary').addEventListener('click', e => {
    const b = e.target.closest('button[data-s]')
    if (!b) return
    filter = b.dataset.s
    render()
  })
  // Another tab (or a sync pull in the hub) changed the list: redraw.
  window.addEventListener('storage', e => { if (e.key === KEY) render() })
  render()
  window.__apps = { KEY, STATUSES, load, add, render, daysToApply }
})()
