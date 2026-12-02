// Topics × companies table. Data lives in company-topics.json so a new company is one JSON entry.
(function () {
  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  }
  // Rank within one company: same count = same rank (1, 2, 2, 4).
  function ranks(counts) {
    const out = {}
    const vals = Object.values(counts)
    for (const k in counts) out[k] = 1 + vals.filter(v => v > counts[k]).length
    return out
  }
  function render(data) {
    const cos = data.companies
    const rk = cos.map(c => ranks(c.counts))
    // Rows sorted by total share across companies, so the table reads top-down by importance.
    const share = t => cos.reduce((s, c) => s + (c.counts[t.key] || 0) / c.reports, 0)
    const topics = data.topics.slice().sort((a, b) => share(b) - share(a))
    const head = '<tr><th>#</th><th>Topic</th>' + cos.map(c =>
      '<th>' + esc(c.name) + '<small>' + esc(c.levels) + ' · ' + c.reports + ' reports</small></th>').join('') + '</tr>'
    const rows = topics.map((t, i) => '<tr><td class="n">' + (i + 1) + '</td><td>' + esc(t.label) + '</td>' + cos.map((c, j) => {
      const n = c.counts[t.key]
      if (n == null) return '<td class="cell empty">–</td>'
      const pct = Math.round(100 * n / c.reports)
      return '<td class="cell" style="--heat:' + (n / c.reports).toFixed(2) + '"><b>#' + rk[j][t.key] + '</b>' +
        '<span>' + n + ' / ' + c.reports + ' · ' + pct + '%</span></td>'
    }).join('') + '</tr>').join('')
    document.getElementById('grid').innerHTML = '<thead>' + head + '</thead><tbody>' + rows + '</tbody>'
    document.getElementById('sources').innerHTML = cos.map(c =>
      '<li><b>' + esc(c.name) + ':</b> ' + esc(c.source) + ' · updated ' + esc(c.updated) + '</li>').join('')
  }
  fetch('company-topics.json').then(r => r.json()).then(render).catch(() => {
    document.getElementById('grid').innerHTML = '<tbody><tr><td>Could not load the table.</td></tr></tbody>'
  })
})()
