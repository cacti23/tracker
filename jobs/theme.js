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
