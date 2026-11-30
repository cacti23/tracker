// Anonymous page counts (Vercel Web Analytics): no cookies, no IDs, nothing about your progress.
// Only on the live site, and only in the top window, so a page shown inside the hub isn't counted twice.
(function () {
  if (!/\.vercel\.app$/.test(location.hostname) || window.top !== window) return
  var s = document.createElement('script')
  s.defer = true
  s.src = '/_vercel/insights/script.js'
  document.head.appendChild(s)
})()
