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

  // The blocked list follows Adi to every device: the extension keeps a copy in the tracker's storage
  // (a synced key), and takes the tracker's copy when that one is newer (see BlockerRules.sitesSync).
  // A write from here doesn't pass through the tracker's own code, so a storage event tells it
  // that synced data changed and should be uploaded.
  function syncSites() {
    var tracker
    try { tracker = JSON.parse(localStorage.getItem(BlockerRules.SITES_KEY)) } catch (e) { tracker = null }
    try {
      chrome.storage.local.get({ sites: [], sitesUpdated: 0 }, function (ext) {
        var decision = BlockerRules.sitesSync({ sites: ext.sites, updated: ext.sitesUpdated }, tracker)
        if (decision === 'pull') chrome.storage.local.set({ sites: tracker.sites, sitesUpdated: Number(tracker.updated) })
        if (decision !== 'push') return
        var value = JSON.stringify({ sites: ext.sites, updated: ext.sitesUpdated || 1 })
        localStorage.setItem(BlockerRules.SITES_KEY, value)
        window.dispatchEvent(new StorageEvent('storage', { key: BlockerRules.SITES_KEY, newValue: value, storageArea: localStorage }))
      })
    } catch (e) { clearInterval(sitesTimer) } // the extension was reloaded: this old copy stops
  }
  var sitesTimer = setInterval(syncSites, 5000)
  window.addEventListener('storage', function (e) { if (e.key === BlockerRules.SITES_KEY) syncSites() })
  try { chrome.storage.onChanged.addListener(function (c) { if (c.sites) syncSites() }) } catch (e) {}
  syncSites()
})()
