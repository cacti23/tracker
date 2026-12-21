// 🍅 The page a listed site opens instead while a focus block runs. The address that was asked for is
// after the "#", so once the block ends (or the timer is paused) the page offers to open it.
var $ = function (id) { return document.getElementById(id) }
var url = BlockerRules.originalUrl(location.hash)
var site = url ? url.hostname.replace(/^www\./, '') : 'This site'

function clock(ms) {
  var s = Math.ceil(ms / 1000)
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

var saved = { sites: [], until: 0, ytFocus: true }
function draw() {
  var left = saved.until - Date.now()
  var blocked = left > 0 && (!url || BlockerRules.isListed(url.hostname, BlockerRules.blockedSites(saved)))
  $('title').textContent = blocked ? 'Focus time' : 'You can open it now'
  $('text').textContent = ''
  var b = document.createElement('b')
  b.textContent = site
  if (blocked) {
    var end = new Date(saved.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    $('text').append(b, ' is blocked until ' + end + ', when this focus block ends.')
    $('left').textContent = clock(left) + ' left'
  } else {
    $('text').append(b, " isn't blocked right now: the focus block ended, the timer is paused or the site is off your list.")
    $('left').textContent = ''
  }
  document.title = blocked ? '🍅 ' + clock(left) + ' · ' + site + ' blocked' : '🍅 ' + site
  $('open').hidden = blocked || !url
  if (url) { $('open').href = url.href; $('open').textContent = 'Open ' + site }
}

function load() { chrome.storage.local.get({ sites: [], until: 0, ytFocus: true }, function (s) { saved = s; draw() }) }
chrome.storage.onChanged.addListener(load)
setInterval(draw, 1000)
load()
