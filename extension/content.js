// 🍅 Runs on the tracker's own pages. It reads the timer from the tracker's localStorage and tells the
// extension when a focus block starts or stops. The tracker itself needs no code for this.
// rules.js is loaded before this file (see manifest.json).
(function () {
  var sent = null

  function check() {
    var state
    try { state = JSON.parse(localStorage.getItem(BlockerRules.STATE_KEY)) } catch (e) { state = null }
    var until = BlockerRules.blockUntil(state, Date.now())
    if (until === sent) return
    sent = until
    // After the extension is reloaded, this old copy of the script can no longer reach it.
    // Stop quietly; reloading the tracker tab starts a fresh copy.
    try { chrome.runtime.sendMessage({ type: 'focus', until: until }) } catch (e) { clearInterval(timer) }
  }

  // Once a second is cheap (one localStorage read) and catches every Start, Pause and Skip.
  // The storage event also catches a Start or Pause made in another tracker tab straight away, even while
  // Chrome slows this tab's timer down because it is in the background.
  var timer = setInterval(check, 1000)
  window.addEventListener('storage', function (e) { if (e.key === BlockerRules.STATE_KEY) check() })
  check()

  // 🩺 Adi saw "ERR_FILE_NOT_FOUND" instead of the 🍅 page twice (2026-12-22, 2026-12-23). An unpacked
  // extension runs from its folder on disk, but Chrome keeps the extension and its block rule in its own
  // profile. So when that folder is deleted, moved or renamed, Chrome still sends listed sites to
  // blocked.html, and the file isn't there. Nothing in the extension can fix that, so check here that the
  // 🍅 page can still be read and mark the tracker page; apps/focus.js shows a warning with the fix.
  function checkFiles() {
    if (!chrome.runtime || !chrome.runtime.id) return // the extension was reloaded or removed: not ours to judge
    fetch(chrome.runtime.getURL('blocked.html')).then(function (r) { mark(r.ok) }, function () { mark(false) })
  }
  function mark(ok) { document.documentElement.setAttribute('data-site-blocker', ok ? 'ok' : 'missing') }
  setInterval(checkFiles, 60000) // the folder can go while the tab stays open
  checkFiles()
})()
