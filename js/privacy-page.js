// "Delete my data" on dsa/privacy.html. The work is in DataSync.deleteMyData (js/sync.js).
// Kept out of inline HTML so this page already works under a CSP without 'unsafe-inline'.
(function () {
  var btn = document.getElementById('deleteBtn')
  var out = document.getElementById('result')
  btn.addEventListener('click', function () {
    btn.disabled = true
    out.textContent = 'Working…'
    DataSync.deleteMyData().then(function (msg) {
      out.textContent = msg
      btn.disabled = false
      // The hub around this page still holds the old data in memory and would save it back:
      // reload the whole hub once something was erased.
      if (/^Done\./.test(msg)) setTimeout(function () { window.top.location.href = '/' }, 2500)
    })
  })
})()

// 💾 Backup and restore for people who don't sign in: the browser is their only copy.
// The file holds every hub key in localStorage except sign-in and sync bookkeeping, so a
// restored backup never carries someone's GitHub token or confuses sync about what it last saw.
;(function () {
  var APP = 'interview-prep-hub'
  var SKIP = /^tracker-sync|presync|sync-base|sync-meta|token/i
  var out = document.getElementById('backupResult')
  var fileIn = document.getElementById('restoreFile')
  var restoreBtn = document.getElementById('restoreBtn')
  var pending = null   // a parsed backup waiting for the second tap

  function keys() {
    var list = []
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && !SKIP.test(k)) list.push(k) }
    return list.sort()
  }

  document.getElementById('backupBtn').addEventListener('click', function () {
    var data = {}
    keys().forEach(function (k) { data[k] = localStorage.getItem(k) })
    var day = (window.LocalDate && LocalDate.key) ? LocalDate.key(new Date()) : new Date().toISOString().slice(0, 10)
    var blob = new Blob([JSON.stringify({ app: APP, version: 1, exportedAt: new Date().toISOString(), data: data }, null, 1)], { type: 'application/json' })
    var a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'interview-prep-hub-backup-' + day + '.json'
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(function () { URL.revokeObjectURL(a.href) }, 1000)
    out.textContent = '✅ Saved ' + Object.keys(data).length + ' items. Keep the file somewhere safe.'
  })

  restoreBtn.addEventListener('click', function () {
    if (pending) return restore(pending)
    fileIn.value = ''
    fileIn.click()
  })

  fileIn.addEventListener('change', function () {
    var f = fileIn.files && fileIn.files[0]
    if (!f) return
    f.text().then(function (text) {
      var b
      try { b = JSON.parse(text) } catch (e) { b = null }
      if (!b || b.app !== APP || !b.data || typeof b.data !== 'object') {
        out.textContent = '⚠️ That file is not an Interview Prep Hub backup. Pick the .json file you downloaded here.'
        return
      }
      pending = b
      restoreBtn.textContent = '⚠️ Tap again to replace this browser\'s progress'
      out.textContent = 'Backup from ' + String(b.exportedAt || 'an unknown date').slice(0, 10) + ' with ' + Object.keys(b.data).length + ' items.'
    })
  })

  function restore(b) {
    var n = 0
    try {
      keys().forEach(function (k) { localStorage.removeItem(k) })
      Object.keys(b.data).forEach(function (k) {
        if (SKIP.test(k) || typeof b.data[k] !== 'string') return
        localStorage.setItem(k, b.data[k]); n++
      })
    } catch (e) {
      out.textContent = '⚠️ Could not restore: this browser\'s storage is full or blocked.'
      return
    }
    pending = null
    restoreBtn.textContent = '⬆ Restore from file'
    out.textContent = '✅ Restored ' + n + ' items. Reloading…'
    // The hub around this page holds the old data in memory and would save it back: reload it.
    setTimeout(function () { window.top.location.href = '/' }, 1500)
  }
})()
