// 🎯 Job sites page: draws JOB_SOURCES (sources.js) into the 3 tiers, filtered by where and type.
// The filters are view state only, so they live in the URL hash (#ww, #in, #on), not storage.
(function () {
  'use strict'
  const state = { where: 'all', kind: 'all' }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

  function matches(s) {
    return (state.where === 'all' || s.f.includes(state.where)) && (state.kind === 'all' || s.k === state.kind)
  }
  function tile(s) {
    return '<a class="src" href="' + esc(s.u) + '" target="_blank" rel="noopener">' +
      '<h3>' + esc(s.n) + ' ↗</h3><p>' + esc(s.w) + '</p>' +
      (s.v ? '<p class="vf">✅ ' + esc(s.v) + '</p>' : '') +
      '<div class="tags">' + s.f.map(x => '<span class="tag">' + JOB_WHERE[x] + '</span>').join('') +
      (s.paid ? '<span class="tag paid">💳 ' + esc(s.paid) + '</span>' : '') + '</div></a>'
  }
  function render() {
    document.getElementById('tiers').innerHTML = [1, 2, 3].map(t => {
      const list = JOB_SOURCES.filter(s => s.t === t && matches(s))
      return '<section class="tier t' + t + '"><div class="tier-h"><h2>' + JOB_TIERS[t].name + '</h2><span>' +
        esc(JOB_TIERS[t].rule) + ' · ' + list.length + '</span></div>' +
        (list.length ? '<div class="grid">' + list.map(tile).join('') + '</div>' : '<p class="none">Nothing in this tier for this filter.</p>') +
        '</section>'
    }).join('')
    for (const id of ['where', 'kind']) {
      document.querySelectorAll('#' + id + ' button.chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state[id])))
    }
  }
  for (const id of ['where', 'kind']) {
    document.getElementById(id).addEventListener('click', e => {
      const b = e.target.closest('button.chip')
      if (!b) return
      state[id] = b.dataset.v
      if (id === 'where') history.replaceState(null, '', state.where === 'all' ? location.pathname : '#' + state.where)
      render()
    })
  }
  const h = location.hash.slice(1)
  if (JOB_WHERE[h]) state.where = h
  render()
  if (typeof window !== 'undefined') window.__jobs = { state, render, matches }
})()
