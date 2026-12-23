// 🖼 Cheat sheets page: search + grid + full-size viewer over CHEATSHEETS (cheatsheets/cheatsheets.js).
// A plain file, not an inline script, so the page needs no CSP hash.
(function () {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ')
  const items = CHEATSHEETS.map((c) => ({ ...c, hay: norm([c.title, c.tags.join(' '), c.text].join(' ')) }))

  // Every word of the query must appear somewhere (title, tags or the image's text).
  function matches(c, words) { return words.every((w) => c.hay.includes(w)) }

  // A short bit of the image's text around the first word, so you see why it matched.
  // Marks are placed on the raw text first and escaped piece by piece, so no tag or entity is ever split.
  function snippet(c, words) {
    const text = c.text.replace(/\s+/g, ' ')
    const low = text.toLowerCase()
    const at = low.indexOf(words[0])
    if (at < 0) return ''
    const start = Math.max(0, at - 40), end = Math.min(text.length, at + 100)
    const hit = new Array(end - start).fill(false)
    for (const w of words) for (let i = low.indexOf(w, start); i >= 0 && i < end; i = low.indexOf(w, i + 1))
      for (let k = i; k < Math.min(end, i + w.length); k++) hit[k - start] = true
    let out = start ? '…' : '', on = false
    for (let k = start; k < end; k++) {
      if (hit[k - start] !== on) { out += (on = hit[k - start]) ? '<mark>' : '</mark>' }
      out += esc(text[k])
    }
    return out + (on ? '</mark>' : '') + (end < text.length ? '…' : '')
  }

  function render() {
    const words = norm($('q').value.trim()).split(' ').filter(Boolean)
    const shown = items.filter((c) => matches(c, words))
    $('count').textContent = words.length ? `${shown.length} of ${items.length} match` : `${items.length} cheat sheets`
    $('grid').innerHTML = shown.length ? shown.map((c) => `
      <button type="button" class="card" data-file="${esc(c.file)}">
        <img src="cheatsheets/${esc(c.file)}" alt="${esc(c.title)}" loading="lazy">
        <div class="meta">
          <div class="title">${esc(c.title)}</div>
          <div class="tags">${c.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
          ${words.length ? `<div class="snip">${snippet(c, words)}</div>` : ''}
        </div>
      </button>`).join('') : '<p class="empty">No cheat sheet has those words.</p>'
  }

  function open(file) {
    const c = items.find((x) => x.file === file)
    if (!c) return
    $('vtitle').textContent = c.title
    $('vimg').src = $('vopen').href = 'cheatsheets/' + c.file
    $('vimg').alt = c.title
    $('vbody').classList.remove('zoom')
    $('viewer').hidden = false
    $('vclose').focus()
  }
  function close() { $('viewer').hidden = true }
  function zoom() { $('vbody').classList.toggle('zoom') }

  $('q').addEventListener('input', render)
  $('grid').addEventListener('click', (e) => { const b = e.target.closest('.card'); if (b) open(b.dataset.file) })
  $('vclose').addEventListener('click', close)
  $('vzoom').addEventListener('click', zoom)
  $('vimg').addEventListener('click', zoom)
  $('viewer').addEventListener('click', (e) => { if (e.target === $('vbody')) close() })
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('viewer').hidden) close() })

  // Follow the hub's theme ('dsa-theme', same origin), live while embedded.
  const setTheme = (t) => { document.documentElement.dataset.theme = t === 'light' ? 'light' : 'dark' }
  try {
    setTheme(localStorage.getItem('dsa-theme') || 'dark')
    window.addEventListener('storage', (e) => { if (e.key === 'dsa-theme') setTheme(e.newValue) })
  } catch (e) {}

  render()
})()
