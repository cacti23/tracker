// 🍅 The extension's service worker. It turns Chrome's block rule on when the tracker says a focus block
// started, and off when the block stops or its time runs out, even if the tracker tab was closed.
importScripts('rules.js')

var RULE_ID = 1

// Saved in chrome.storage.local:
//   sites: ['youtube.com', ...]  the blocked list, edited in the popup
//   until: end of the running focus block in ms, or 0 when blocking is off
function apply() {
  chrome.storage.local.get({ sites: [], until: 0 }, function (saved) {
    var on = saved.until > Date.now() && saved.sites.length > 0
    var rules = on ? [{
      id: RULE_ID,
      action: { type: 'block' },
      // requestDomains also covers subdomains, so "youtube.com" blocks m.youtube.com too. Only whole pages:
      // a video embedded in a study page still plays.
      condition: { requestDomains: saved.sites, resourceTypes: ['main_frame'] },
    }] : []
    chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [RULE_ID], addRules: rules })
    chrome.action.setBadgeText({ text: saved.until > Date.now() ? 'ON' : '' })
    chrome.action.setBadgeBackgroundColor({ color: '#e5484d' })
    chrome.alarms.clear('focus-end')
    if (saved.until > Date.now()) chrome.alarms.create('focus-end', { when: saved.until })
  })
}

chrome.runtime.onMessage.addListener(function (msg) {
  if (msg && msg.type === 'focus') chrome.storage.local.set({ until: Number(msg.until) || 0 })
})
chrome.alarms.onAlarm.addListener(function (alarm) {
  if (alarm.name === 'focus-end') chrome.storage.local.set({ until: 0 })
})
// Every change, from the tracker or the popup, goes through storage, so this is the one place that acts.
chrome.storage.onChanged.addListener(apply)
chrome.runtime.onStartup.addListener(apply)
chrome.runtime.onInstalled.addListener(apply)
