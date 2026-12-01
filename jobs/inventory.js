(function () {
  'use strict'
  const state = { q: '', priority: 'all', type: 'all', records: [] }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
  function render() {
    const q = state.q.trim().toLowerCase()
    const list = state.records.filter(r =>
      (state.priority === 'all' || r.priority === state.priority) &&
      (state.type === 'all' || r.type === state.type) &&
      (!q || [r.company, r.host, r.url, r.type].join(' ').toLowerCase().includes(q))
    )
    document.getElementById('inv-count').textContent = list.length + ' of ' + state.records.length + ' saved links'
    document.getElementById('inv-list').innerHTML = list.map(r =>
      '<article class="src"><div class="tags"><span class="tag">Priority ' + esc(r.priority) + '</span><span class="tag">' + esc(r.type) + '</span></div>' +
      '<h3>' + esc(r.company) + '</h3><p>' + esc(r.host) + '</p><p>' + esc(r.locationSignal) + '</p>' +
      '<a href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">Open saved source ↗</a></article>'
    ).join('') || '<p class="none">No saved links match these filters.</p>'
    for (const [id, value] of [['inv-priority', state.priority], ['inv-type', state.type]]) {
      document.querySelectorAll('#' + id + ' button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === value)))
    }
  }
  document.getElementById('inv-q').addEventListener('input', e => { state.q = e.target.value; render() })
  for (const [id, key] of [['inv-priority', 'priority'], ['inv-type', 'type']]) {
    document.getElementById(id).addEventListener('click', e => {
      const b = e.target.closest('button.chip')
      if (!b) return
      state[key] = b.dataset.v
      render()
    })
  }
  fetch('company-inventory.json', { cache: 'no-store' }).then(r => {
    if (!r.ok) throw new Error('Inventory unavailable')
    return r.json()
  }).then(data => { state.records = Array.isArray(data.records) ? data.records : []; render() })
    .catch(() => { document.getElementById('inv-count').textContent = 'Could not load the saved inventory. Reload to try again.' })
  window.__jobInventory = { state, render }
})()
