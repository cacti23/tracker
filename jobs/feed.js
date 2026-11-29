// 📡 Fresh feed page: draws jobs/feed.json (written every 3 hours by scripts/fetch-jobs.js).
// "New since your last visit" uses a per-device timestamp (not synced: it's about this screen).
(function () {
  'use strict'
  const SEEN_KEY = 'jobs-feed-last-visit-v1'
  const WHERE = { ww: '🌍 Remote worldwide', in: '🇮🇳 Remote India', on: '🏢 India on-site' }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const state = { where: 'all', q: '', feed: null, lastVisit: null }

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
    const list = f.jobs.filter(j => (state.where === 'all' || j.where === state.where) && (!q || (j.company + ' ' + j.title + ' ' + j.location).toLowerCase().includes(q)))
    const fresh = j => state.lastVisit && new Date(j.firstSeen) > new Date(state.lastVisit)
    document.getElementById('feed-meta').textContent = list.length + ' jobs · updated ' + ago(f.updated) + ' · from ' + f.sources.filter(s => s.ok).length + ' companies'
    box.innerHTML = list.length ? '<div class="tbl"><table><thead><tr><th>Posted</th><th>Company</th><th>Role</th><th>Where</th><th>Location</th></tr></thead><tbody>' +
      list.map(j => '<tr><td>' + (fresh(j) ? '🆕 ' : '') + esc(ago(j.posted || j.firstSeen)) + '</td><td>' + esc(j.company) + '</td>' +
        '<td><a href="' + esc(j.url) + '" target="_blank" rel="noopener">' + esc(j.title) + ' ↗</a></td><td>' + (WHERE[j.where] || '') + '</td>' +
        '<td class="loc">' + esc(j.location) + '</td></tr>').join('') + '</tbody></table></div>'
      : '<p class="none">No jobs match. Clear the search or pick another place.</p>'
    document.querySelectorAll('#where button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.where)))
  }
  document.getElementById('where').addEventListener('click', e => { const b = e.target.closest('button.chip'); if (b) { state.where = b.dataset.v; render() } })
  document.getElementById('feed-q').addEventListener('input', e => { state.q = e.target.value; render() })
  try { state.lastVisit = localStorage.getItem(SEEN_KEY) } catch {}
  // no-store: the feed changes every few hours, and the hub's service worker must not pin an old copy.
  window.fetch('feed.json', { cache: 'no-store' }).then(r => r.json()).then(f => {
    state.feed = f
    render()
    try { localStorage.setItem(SEEN_KEY, new Date().toISOString()) } catch {}
  }).catch(() => { document.getElementById('feed').innerHTML = '<p class="none">Couldn\'t load the feed. Check your connection and reload.</p>' })
  window.__feed = { ago, state, render }
})()
