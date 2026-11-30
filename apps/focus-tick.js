// One beat a second for the focus timer. Browsers slow a background tab's own timers to about once
// a minute, but not a worker's, so the alarm still rings on time.
setInterval(() => postMessage(0), 1000)
