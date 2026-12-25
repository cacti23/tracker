// 🍅 The extension's service worker. It turns Chrome's redirect rule on when the tracker says a focus block
// started, and off when the block stops or its time runs out, even if the tracker tab was closed.
importScripts('rules.js')

var RULE_ID = 1
var BLOCKED_PAGE = chrome.runtime.getURL('blocked.html')

// Saved in chrome.storage.local:
//   sites: [{ d: 'reddit.com', tier: 'full' }, { d: 'youtube.com', tier: 'focus' }]  the list, edited in the popup
//          (older versions saved bare domains; rules.js reads both)
//   until: end of the running focus block in ms, or 0 when blocking is off
function apply() {
  chrome.storage.local.get({ sites: [], until: 0, ytFocus: true }, function (saved) {
    var running = saved.until > Date.now()
    var sites = BlockerRules.blockedSites(saved)
    var on = running && sites.length > 0
    // A listed site opens the extension's 🍅 page instead, with the address it asked for after the "#",
    // so that page can offer it again once the block ends. requestDomains also covers subdomains, so
    // "youtube.com" catches m.youtube.com. Only whole pages: a video embedded in a study page still plays.
    var rules = on ? [{
      id: RULE_ID,
      priority: 1,
      action: { type: 'redirect', redirect: { regexSubstitution: BLOCKED_PAGE + '#\\1' } },
      condition: { regexFilter: '^(https?://.*)$', requestDomains: sites, resourceTypes: ['main_frame'] },
    }] : []
    chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [RULE_ID], addRules: rules })
    chrome.action.setBadgeText({ text: running ? 'ON' : '' })
    chrome.action.setBadgeBackgroundColor({ color: '#e5484d' })
    chrome.alarms.clear('focus-end')
    if (running) chrome.alarms.create('focus-end', { when: saved.until })
    if (on) closeOpenTabs(sites)
  })
}

// The rule only stops new page loads. A listed site that was already open when the block started
// (a YouTube tab left playing) is sent to the 🍅 page too.
function closeOpenTabs(sites) {
  var patterns = []
  sites.forEach(function (d) { patterns.push('*://' + d + '/*', '*://*.' + d + '/*') })
  chrome.tabs.query({ url: patterns }, function (tabs) {
    ;(tabs || []).forEach(function (tab) { sendToBlockedPage(tab.id, tab.url, sites) })
  })
}

function sendToBlockedPage(tabId, url, sites) {
  if (BlockerRules.isListedUrl(url, sites)) chrome.tabs.update(tabId, { url: BLOCKED_PAGE + '#' + url })
}

// Gmail (and other sites with their own service worker) can open a page from its cache without a network
// request, and Chrome's block rule only sees network requests, so a new Gmail tab slipped through
// (Adi, 2026-12-25). So any tab that lands on a listed site during a focus block is sent to the 🍅 page here too.
chrome.tabs.onUpdated.addListener(function (tabId, change) {
  if (!change.url) return
  chrome.storage.local.get({ sites: [], until: 0 }, function (saved) {
    if (saved.until > Date.now()) sendToBlockedPage(tabId, change.url, BlockerRules.blockedSites(saved))
  })
})

chrome.runtime.onMessage.addListener(function (msg) {
  if (msg && msg.type === 'focus') chrome.storage.local.set({ until: Number(msg.until) || 0 })
})
chrome.alarms.onAlarm.addListener(function (alarm) {
  if (alarm.name === 'focus-end') chrome.storage.local.set({ until: 0 })
})
// Every change, from the tracker or the popup, goes through storage, so this is the one place that acts.
chrome.storage.onChanged.addListener(apply)
chrome.runtime.onStartup.addListener(apply)
chrome.runtime.onInstalled.addListener(function (details) {
  if (details && details.reason !== 'install') return apply()
  chrome.storage.local.get(null, function (stored) {
    var sites = BlockerRules.startingSites(stored)
    if (sites) chrome.storage.local.set({ sites: sites }) // the storage change runs apply()
    else apply()
  })
})
