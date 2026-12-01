(function () {
  'use strict'
  const SEEN_KEY = 'jobs-feed-last-visit-v1'
  const WHERE = { ww: '🌍 Remote worldwide', in: '🇮🇳 Remote India', on: '🏢 India on-site' }
  const esc = s => String(s == null ? '' : s).replace(/[&<>\"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c]))
  const state = { where: 'all', age: '7', q: '', feed: null, lastVisit: null }

  function ago(iso, now) {
    const ms = (now || Date.now()) - new Date(iso).getTime()
    if (!(ms >= 0)) return ''
    const h = Math.floor(ms / 3600000)
    if (h < 1) return 'just now'
    if (h < 48) return h + ' h ago'
    return Math.floor(h / 24) + ' days ago'
  }
  function withinAge(job, now) {
    if (state.age === 'all') return true
    const stamp = job.posted || job.firstSeen
    const time = new Date(stamp).getTime()
    return Number.isFinite(time) && (now || Date.now()) - time <= Number(state.age) * 86400000
  }
  function render() {
    const box = document.getElementById('feed')
    const f = state.feed
    if (!f || !f.updated) {
      box.innerHTML = '<p class="none">The first refresh hasn\'t run yet. It runs every 3 hours, or by hand from the repo\'s Actions tab (jobs-feed → Run workflow).</p>'
      return
    }
    const q = state.q.trim().toLowerCase()
    const matching = f.jobs.filter(j => (state.where === 'all' || j.where === state.where) &&
      (!q || (j.company + ' ' + j.title + ' ' + j.location).toLowerCase().includes(q)))
    const list = matching.filter(j => withinAge(j))
    const fresh = j => state.lastVisit && new Date(j.firstSeen) > new Date(state.lastVisit)
    const healthy = (f.sources || []).filter(s => s.ok).length
    const totalSources = (f.sources || []).length
    const ageLabel = state.age === 'all' ? 'all active postings' : 'last ' + state.age + ' days'
    document.getElementById('feed-meta').textContent =
      list.length + ' jobs · ' + ageLabel + ' · ' + healthy + '/' + totalSources + ' sources healthy · updated ' + ago(f.updated)
    const failed = (f.sources || []).filter(s => !s.ok)
    const health = document.getElementById('feed-health')
    health.className = 'note feed-health' + (failed.length ? ' warn' : '')
    health.textContent = failed.length
      ? '⚠ Source errors: ' + failed.map(s => s.company + ' (' + (s.error || 'unknown') + ')').join(' · ')
      : '✓ All ' + totalSources + ' watched company sources responded'
    box.innerHTML = list.length ? '<div class="tbl"><table><thead><tr><th>Posted / first seen</th><th>Company</th><th>Role</th><th>Where</th><th>Location</th></tr></thead><tbody>' +
      list.map(j => '<tr><td>' + (fresh(j) ? '🆕 ' : '') + esc(j.posted ? ago(j.posted) : 'First seen ' + ago(j.firstSeen)) + '</td><td>' + esc(j.company) + (j.stale ? ' <small>⚠ Last known · source failed</small>' : '') + '</td>' +
        '<td><a href="' + esc(j.url) + '" target="_blank" rel="noopener">' + esc(j.title) + ' ↗</a></td><td>' + (WHERE[j.where] || '') + '</td>' +
        '<td class="loc">' + esc(j.location) + '</td></tr>').join('') + '</tbody></table></div>'
      : '<p class="none">' + (matching.length
        ? 'No jobs in this date window. Try 30 days or All active. Older listings may still be open, but they are not necessarily newly posted.'
        : 'No jobs match. Clear the search or pick another place.') + '</p>'
    document.querySelectorAll('#where button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.where)))
    document.querySelectorAll('#age button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.age === state.age)))
  }
  document.getElementById('where').addEventListener('click', e => {
    const b = e.target.closest('button.chip')
    if (b) { state.where = b.dataset.v; render() }
  })
  document.getElementById('age').addEventListener('click', e => {
    const b = e.target.closest('button.chip')
    if (b) { state.age = b.dataset.age; render() }
  })
  document.getElementById('feed-q').addEventListener('input', e => { state.q = e.target.value; render() })
  try { state.lastVisit = localStorage.getItem(SEEN_KEY) } catch {}
  // no-store: the feed changes every few hours, and the hub's service worker must not pin an old copy.
  window.fetch('feed.json', { cache: 'no-store' }).then(r => r.json()).then(f => {
    state.feed = f
    render()
    try { localStorage.setItem(SEEN_KEY, new Date().toISOString()) } catch {}
  }).catch(() => {
    document.getElementById('feed').innerHTML = '<p class="none">Couldn\'t load the feed. Check your connection and reload.</p>'
  })
  window.__feed = { ago, state, render, withinAge }
})()