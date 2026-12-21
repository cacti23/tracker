// 🍅 The site blocker's two rules, with no Chrome code, so the tracker's tests can run them as they are.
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

  // YouTube focus mode is on while a focus block runs, unless it was switched off in the popup or
  // youtube.com is on the blocked list (then the whole site is blocked instead).
  function youtubeFocus(saved, now) {
    saved = saved || {}
    return saved.ytFocus !== false && Number(saved.until) > now && !isListed('youtube.com', saved.sites)
  }

  return { STATE_KEY: STATE_KEY, blockUntil: blockUntil, cleanDomain: cleanDomain, isListed: isListed, originalUrl: originalUrl, youtubeFocus: youtubeFocus }
})()
