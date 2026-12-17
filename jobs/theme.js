// Jobs pages follow the hub's theme ('dsa-theme', same origin). Dark by default, like the hub.
(function () {
  try {
    var t = localStorage.getItem('dsa-theme') || 'dark'
    document.documentElement.dataset.theme = t === 'light' ? 'light' : 'dark'
    window.addEventListener('storage', function (e) {
      if (e.key === 'dsa-theme') document.documentElement.dataset.theme = e.newValue === 'light' ? 'light' : 'dark'
    })
  } catch (e) { document.documentElement.dataset.theme = 'dark' }
})()

// Jobs is the owner's own job hunt (Adi, 2026-12-17): signed in as anyone else, or not at all, a jobs
// page shows a short note instead of its content. Same rule as js/owner.js (every jobs page loads this
// file in <head>, so the content never flashes). Hiding only: the repo and these files are public.
// The leading ; keeps this from being read as a call on the theme block above (no semicolons there).
;(function () {
  var owner = false
  try { owner = !!localStorage.getItem('tracker-sync-token') && localStorage.getItem('tracker-sync-login') === 'cacti23' } catch (e) {}
  if (owner) return
  document.documentElement.dataset.private = ''
  var style = document.createElement('style')
  style.textContent = 'html[data-private] body > :not(.jobs-private) { display: none !important; }' +
    '.jobs-private { max-width: 34rem; margin: 15vh auto; padding: 0 1.25rem; text-align: center; line-height: 1.5; }'
  document.head.appendChild(style)
  document.addEventListener('DOMContentLoaded', function () {
    var note = document.createElement('main')
    note.className = 'jobs-private'
    note.innerHTML = '<h1>🔒 Jobs is private</h1><p>This part of the tracker is the owner\u2019s own job search. ' +
      'Everything else is open: <a href="/" target="_top">go to the DSA notebook</a>.</p>'
    document.body.appendChild(note)
  })
})()
