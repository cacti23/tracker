// 🍅 The popup: the blocked list, each site with its tier (🚫 full block or 🎯 focus mode), and whether
// blocking is on right now. Sites are saved as { d, tier }; rules.js reads older bare domains too.
var $ = function (id) { return document.getElementById(id) }
var TIERS = { full: '🚫 Full block', focus: '🎯 Focus mode' }

function tierSelect(entry, onChange) {
  var sel = document.createElement('select')
  sel.setAttribute('aria-label', 'How to block ' + entry.d)
  Object.keys(TIERS).forEach(function (t) {
    var o = document.createElement('option')
    o.value = t
    o.textContent = TIERS[t]
    o.disabled = t === 'focus' && !BlockerRules.hasFocusMode(entry.d)
    sel.append(o)
  })
  sel.value = entry.tier
  sel.addEventListener('change', function () { onChange(sel.value) })
  return sel
}

function draw() {
  chrome.storage.local.get({ sites: [], until: 0, ytFocus: true }, function (saved) {
    var list = BlockerRules.entries(saved)
    var on = saved.until > Date.now()
    $('status').className = on ? 'status on' : 'status'
    $('status').textContent = on
      ? '🔒 Blocking until ' + new Date(saved.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : '🔓 Off. Turns on when a focus block starts on the tracker.'
    $('list').textContent = ''
    list.forEach(function (entry) {
      var li = document.createElement('li'), name = document.createElement('span'), del = document.createElement('button')
      name.textContent = entry.d
      del.textContent = '✕'
      del.title = 'Remove ' + entry.d
      del.addEventListener('click', function () { save(list.filter(function (e) { return e.d !== entry.d })) })
      var sel = tierSelect(entry, function (tier) {
        save(list.map(function (e) { return e.d === entry.d ? { d: e.d, tier: tier } : e }))
      })
      li.append(name, sel, del)
      $('list').append(li)
    })
    $('empty').hidden = list.length > 0
  })
}

// sitesUpdated: when the list was last edited, so the newest list wins when it syncs through the tracker.
function save(list) { chrome.storage.local.set({ sites: list, sitesUpdated: Date.now() }) }

$('add').addEventListener('submit', function (e) {
  e.preventDefault()
  var d = BlockerRules.cleanDomain($('site').value), tier = $('tier').value
  var problem = !d ? 'That doesn\'t look like a site. Try reddit.com.'
    : tier === 'focus' && !BlockerRules.hasFocusMode(d) ? 'Focus mode works on YouTube only for now. Pick Full block for ' + d + '.' : ''
  $('error').hidden = !problem
  $('error').textContent = problem
  if (problem) return
  chrome.storage.local.get({ sites: [], ytFocus: true }, function (saved) {
    var list = BlockerRules.entries(saved).filter(function (x) { return x.d !== d })
    save(list.concat([{ d: d, tier: tier }]).sort(function (a, b) { return a.d < b.d ? -1 : 1 }))
    $('site').value = ''
    $('tier').value = 'full'
  })
})

// Typing youtube.com picks focus mode, since that's the tier YouTube has; any other site picks full block.
$('site').addEventListener('input', function () {
  $('tier').value = BlockerRules.hasFocusMode(BlockerRules.cleanDomain($('site').value)) ? 'focus' : 'full'
})

chrome.storage.onChanged.addListener(draw)
draw()
