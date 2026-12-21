// 🍅 The popup: the blocked list (add and remove), the YouTube focus mode switch, and whether blocking is on.
var $ = function (id) { return document.getElementById(id) }

function draw() {
  chrome.storage.local.get({ sites: [], until: 0, ytFocus: true }, function (saved) {
    $('yt').checked = saved.ytFocus !== false
    var on = saved.until > Date.now()
    $('status').className = on ? 'status on' : 'status'
    $('status').textContent = on
      ? '🔒 Blocking until ' + new Date(saved.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : '🔓 Off. Turns on when a focus block starts on the tracker.'
    $('list').textContent = ''
    saved.sites.forEach(function (site) {
      var li = document.createElement('li'), name = document.createElement('span'), del = document.createElement('button')
      // With focus mode on, a listed YouTube is trimmed, not blocked, so the list says so.
      name.textContent = site + (BlockerRules.isYoutube(site) && saved.ytFocus !== false ? ' · 🎯 focus mode' : '')
      del.textContent = '✕'
      del.title = 'Remove ' + site
      del.addEventListener('click', function () { save(saved.sites.filter(function (s) { return s !== site })) })
      li.append(name, del)
      $('list').append(li)
    })
    $('empty').hidden = saved.sites.length > 0
  })
}

function save(sites) { chrome.storage.local.set({ sites: sites }) }

$('add').addEventListener('submit', function (e) {
  e.preventDefault()
  var site = BlockerRules.cleanDomain($('site').value)
  $('error').hidden = !!site
  if (!site) { $('error').textContent = 'That doesn\'t look like a site. Try youtube.com.'; return }
  chrome.storage.local.get({ sites: [] }, function (saved) {
    if (saved.sites.indexOf(site) < 0) save(saved.sites.concat([site]).sort())
    $('site').value = ''
  })
})

$('yt').addEventListener('change', function (e) { chrome.storage.local.set({ ytFocus: e.target.checked }) })

chrome.storage.onChanged.addListener(draw)
draw()
