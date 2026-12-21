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
  var timer = setInterval(check, 1000)
  check()
})()
