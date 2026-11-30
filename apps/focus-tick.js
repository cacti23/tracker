// One beat a second for the focus timer. Browsers slow a background tab's own timers to about once
// a minute, but not a worker's, so the alarm still rings on time.
// The beats land on the block's whole seconds (the page sends its end time), so the last one lands
// at the end itself: a plain 1 s interval rang up to a second late, at a random point.
let endAt = 0, timer = 0
function beat() {
  clearTimeout(timer)
  postMessage(0)
  const left = endAt - Date.now()
  timer = setTimeout(beat, left > 0 ? left % 1000 || 1000 : 1000)
}
onmessage = e => { if (e.data !== endAt) { endAt = e.data; beat() } }
beat()
