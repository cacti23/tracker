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

  return { STATE_KEY: STATE_KEY, blockUntil: blockUntil, cleanDomain: cleanDomain, isListed: isListed, originalUrl: originalUrl,
    isYoutube: isYoutube, hasFocusMode: hasFocusMode, entries: entries, blockedSites: blockedSites, youtubeFocus: youtubeFocus }
})()
