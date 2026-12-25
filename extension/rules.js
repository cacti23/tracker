// 🍅 The site blocker's rules, with no Chrome code, so the tracker's tests can run them as they are.
// `var` so it is a plain global in the content script, the service worker, the popup and the tests.
var BlockerRules = (function () {
  // The tracker keeps its timer in this localStorage key (FocusCore.KEYS.state in apps/focus-core.js).
  // A test checks the two names still match.
  var STATE_KEY = 'focus-state-v1'

  // Blocking is on only while a focus block is running: a break, a paused block or an idle timer
  // leaves every site open. Returns the time the block ends (ms), or 0 when blocking is off.
  function blockUntil(state, now) {
    if (!state || typeof state !== 'object') return 0
    var end = Number(state.endAt)
    if (state.mode !== 'focus' || state.status !== 'running' || !Number.isFinite(end)) return 0
    return end > now ? end : 0
  }

  // The blocked list is also kept in the tracker's storage under SITES_KEY, which the tracker syncs
  // to your GitHub account, so a new Chrome or a new computer gets the list back by itself
  // (Adi, 2026-12-24: "I don't have to configure all websites again"). Each copy carries the time
  // it was last edited, and the newer one wins. `ext` is { sites, updated } from the extension,
  // `tracker` the tracker's copy (or null). Returns 'pull', 'push' or 'none'.
  var SITES_KEY = 'site-blocker-sites-v1'
  function sitesSync(ext, tracker) {
    var e = Number(ext && ext.updated) || 0
    var t = tracker && Array.isArray(tracker.sites) ? Number(tracker.updated) || 0 : -1
    if (t > e) return 'pull'
    // A list that was never edited since this sync was added (no time yet) still goes up, stamped
    // with the oldest possible time, so any real edit on another device beats it.
    var hasList = ext && Array.isArray(ext.sites) && (ext.sites.length > 0 || e > 0)
    if (hasList && (t < 0 || e > t)) return 'push'
    return 'none'
  }

  // A fresh install starts with Adi's list (Adi, 2026-12-24: "I have to add it again and again").
  // Every site can still be removed. Only a first install gets it: a list that was emptied stays empty,
  // and a synced list from the tracker replaces it (it is saved with no edit time, so any synced copy wins).
  var DEFAULT_SITES = [
    'beastlife.in', 'claude.ai', 'instagram.com', 'linkedin.com', 'mail.google.com', 'netflix.com',
    'news.google.com', 'propertyguru.com.sg', 'web.whatsapp.com',
  ].map(function (d) { return { d: d, tier: 'full' } }).concat([{ d: 'youtube.com', tier: 'focus' }])
  // `stored` is everything in the extension's storage; returns the list to save, or null to leave it.
  function startingSites(stored) {
    return stored && Object.prototype.hasOwnProperty.call(stored, 'sites') ? null : DEFAULT_SITES.map(function (e) { return { d: e.d, tier: e.tier } })
  }

  // What you type in the popup becomes a bare domain: "https://www.YouTube.com/watch?v=1" → "youtube.com".
  // Chrome then blocks that domain and every subdomain of it. Returns '' for something that isn't a domain.
  function cleanDomain(text) {
    var d = String(text || '').trim().toLowerCase()
    d = d.replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].split(':')[0].replace(/^www\./, '')
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) ? d : ''
  }

  // True when the host is a listed site or a subdomain of one, the same match Chrome's block rule makes.
  function isListed(host, sites) {
    host = String(host || '').toLowerCase().replace(/^www\./, '')
    return (sites || []).some(function (d) { return host === d || host.slice(-(d.length + 1)) === '.' + d })
  }

  // The same check for a whole address: only http(s) pages, so the 🍅 page itself is never sent again.
  function isListedUrl(url, sites) {
    try { url = new URL(url) } catch (e) { return false }
    return (url.protocol === 'http:' || url.protocol === 'https:') && isListed(url.hostname, sites)
  }

  // The address the blocked page keeps after its "#": only a plain web address, never a script or extension URL.
  function originalUrl(hash) {
    var u = String(hash || '').replace(/^#/, '')
    try { u = new URL(u) } catch (e) { return null }
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null
  }

  // Each listed site has a tier (Adi, 2026-12-21):
  //   'full'  : the site doesn't open during a focus block (it shows the 🍅 page);
  //   'focus' : the site opens with its distractions hidden. Only YouTube has a focus mode so far.
  // Listing youtube.com used to shut YouTube completely, even a channel opened from a Google search.
  function isYoutube(d) { return d === 'youtube.com' || d.slice(-12) === '.youtube.com' }
  function hasFocusMode(d) { return isYoutube(d) }

  // The saved list as [{ d, tier }]. Older versions saved bare domains (and a ytFocus switch): a bare
  // youtube.com reads as focus mode unless that switch was off, any other bare domain as a full block.
  function entries(saved) {
    saved = saved || {}
    return (Array.isArray(saved.sites) ? saved.sites : []).map(function (e) {
      if (typeof e === 'string') return { d: e, tier: hasFocusMode(e) && saved.ytFocus !== false ? 'focus' : 'full' }
      if (!e || typeof e !== 'object' || typeof e.d !== 'string') return { d: '' }
      return { d: e.d, tier: e.tier === 'focus' && hasFocusMode(e.d) ? 'focus' : 'full' }
    }).filter(function (e) { return e.d })
  }

  // The domains Chrome's rule sends to the 🍅 page: the full-block tier only.
  function blockedSites(saved) {
    return entries(saved).filter(function (e) { return e.tier === 'full' }).map(function (e) { return e.d })
  }

  // YouTube focus mode is on while a focus block runs and YouTube is listed in the focus tier.
  function youtubeFocus(saved, now) {
    return Number(saved && saved.until) > now && entries(saved).some(function (e) { return e.tier === 'focus' && isYoutube(e.d) })
  }

  return { STATE_KEY: STATE_KEY, SITES_KEY: SITES_KEY, sitesSync: sitesSync, DEFAULT_SITES: DEFAULT_SITES, startingSites: startingSites, blockUntil: blockUntil, cleanDomain: cleanDomain, isListed: isListed, isListedUrl: isListedUrl, originalUrl: originalUrl,
    isYoutube: isYoutube, hasFocusMode: hasFocusMode, entries: entries, blockedSites: blockedSites, youtubeFocus: youtubeFocus }
})()
