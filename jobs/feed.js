// 📡 Fresh feed page: draws jobs/feed.json (written every 3 hours by scripts/fetch-jobs.js).
// "New since your last visit" uses a per-device timestamp (not synced: it's about this screen).
(function () {
  'use strict'
  const SEEN_KEY = 'jobs-feed-last-visit-v1'
  const WHERE = { ww: '🌍 Global wording — verify India', in: '🇮🇳 Remote India', on: '🏢 India on-site' }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const state = { where: 'all', q: '', age: '30', fit: 'fit', feed: null, lastVisit: null }
  const APPS_KEY = 'jobs-applications-v1'
  const CORE_ROLE = /\b(software engineer|software development engineer|software developer|sde[ -]?[123]?|swe[ -]?[123]?|full[- ]?stack|backend (engineer|developer)|back[- ]end (engineer|developer)|frontend (engineer|developer)|front[- ]end (engineer|developer)|node\.?js?|react engineer|typescript engineer)\b/i
  const ROLE_EXCLUDE = /\b(support|technical services|customer success|sales|recruit|engineering manager|manager,? engineering|director|vp|principal)\b/i
  function roleFit(j) { return CORE_ROLE.test(j.title || '') && !ROLE_EXCLUDE.test(j.title || '') }
  function ageDays(j) {
    const stamp = j.posted || j.firstSeen
    const d = stamp ? (Date.now() - new Date(stamp).getTime()) / 86400000 : Infinity
    return d >= 0 ? d : Infinity
  }
  function saveJob(j) {
    try {
      const all = JSON.parse(localStorage.getItem(APPS_KEY) || '{}')
      if (all[j.url]) return false
      all[j.url] = { added: new Date().toISOString(), company: j.company, role: j.title, url: j.url,
        where: j.where, found: 'Tracker Jobs Feed', posted: (j.posted || '').slice(0,10), applied: '', status: '🔖 Saved', checks: [] }
      localStorage.setItem(APPS_KEY, JSON.stringify(all))
      return true
    } catch { return false }
  }

  // "3 h ago", "2 days ago": how fresh a job is matters more than its date.
  function ago(iso, now) {
    const ms = (now || Date.now()) - new Date(iso).getTime()
    if (!(ms >= 0)) return ''
    const h = Math.floor(ms / 3600000)
    if (h < 1) return 'just now'
    if (h < 48) return h + ' h ago'
    return Math.floor(h / 24) + ' days ago'
  }
  function render() {
    const box = document.getElementById('feed')
    const f = state.feed
    if (!f || !f.updated) { box.innerHTML = '<p class="none">The first refresh hasn\'t run yet. It runs every 3 hours, or by hand from the repo\'s Actions tab (jobs-feed → Run workflow).</p>'; return }
    const q = state.q.trim().toLowerCase()
    const list = f.jobs.filter(j => (state.where === 'all' || j.where === state.where) &&
      (state.age === 'all' || ageDays(j) <= Number(state.age)) &&
      (state.fit !== 'fit' || roleFit(j)) &&
      (!q || (j.company + ' ' + j.title + ' ' + j.location).toLowerCase().includes(q)))
    const fresh = j => state.lastVisit && new Date(j.firstSeen) > new Date(state.lastVisit)
    document.getElementById('feed-meta').textContent = list.length + ' jobs shown · feed updated ' + ago(f.updated) + ' · ' + f.sources.filter(s => s.ok).length + ' company feeds responding'
    box.innerHTML = list.length ? '<div class="tbl"><table><thead><tr><th>Posted</th><th>Company</th><th>Role</th><th>Where</th><th>Location</th><th>Tracker</th></tr></thead><tbody>' +
      list.map(j => '<tr><td>' + (fresh(j) ? '🆕 ' : '') + esc(ago(j.posted || j.firstSeen)) + '</td><td>' + esc(j.company) + '</td>' +
        '<td><a href="' + esc(j.url) + '" target="_blank" rel="noopener">' + esc(j.title) + ' ↗</a>' +
        (roleFit(j) ? '<div class="note">Title matches a target software-engineering role family; verify skills and seniority in the posting</div>' : '') + '</td><td>' + (WHERE[j.where] || '') + '</td>' +
        '<td class="loc">' + esc(j.location) + (j.where === 'ww' ? '<div class="note">Global wording — verify India is an eligible country</div>' : '') + '</td>' +
        '<td><button type="button" class="btn quiet" data-save="' + esc(j.url) + '">＋ Save</button></td></tr>').join('') + '</tbody></table></div>'
      : '<p class="none">No jobs match. Clear the search or pick another place.</p>'
    document.querySelectorAll('#where button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.where)))
    document.querySelectorAll('#age-filter button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.age)))
    document.querySelectorAll('#fit-filter button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.fit)))
  }
  document.getElementById('where').addEventListener('click', e => { const b = e.target.closest('button.chip'); if (b) { state.where = b.dataset.v; render() } })
  document.getElementById('feed-q').addEventListener('input', e => { state.q = e.target.value; render() })
  for (const [id, key] of [['age-filter', 'age'], ['fit-filter', 'fit']]) {
    document.getElementById(id).addEventListener('click', e => {
      const b = e.target.closest('button.chip')
      if (!b) return
      state[key] = b.dataset.v
      render()
    })
  }
  document.getElementById('feed').addEventListener('click', e => {
    const b = e.target.closest('button[data-save]')
    if (!b) return
    const job = state.feed && state.feed.jobs.find(j => j.url === b.dataset.save)
    if (!job) return
    const saved = saveJob(job)
    b.textContent = saved ? '✓ Saved' : 'Already saved / storage unavailable'
    b.disabled = true
  })
  try { state.lastVisit = localStorage.getItem(SEEN_KEY) } catch {}
  // no-store: the feed changes every few hours, and the hub's service worker must not pin an old copy.
  window.fetch('feed.json', { cache: 'no-store' }).then(r => r.json()).then(f => {
    state.feed = f
    render()
    try { localStorage.setItem(SEEN_KEY, new Date().toISOString()) } catch {}
  }).catch(() => { document.getElementById('feed').innerHTML = '<p class="none">Couldn\'t load the feed. Check your connection and reload.</p>' })
  window.__feed = { ago, state, render, roleFit, ageDays, saveJob }
})()
