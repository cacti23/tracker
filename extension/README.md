# 🍅 Pomodoro Site Blocker

A small Chrome extension. While a **focus block** runs on the Interview Prep Hub's 🍅 timer, the sites on its list don't open. Breaks, a paused block and an idle timer leave every site open.

## Install (unpacked)

1. On the tracker's 🍅 Focus timer page, open **🔒 Block distracting sites** and click **⬇ Download extension**, then unzip it. (Or use this `extension` folder from the repo.)
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the unzipped `pomodoro-site-blocker` folder.
4. Pin it from the 🧩 menu, click it and add sites (`youtube.com`, `x.com`, …). Reload any open tracker tab once.

## How it works

- `content.js` runs only on https://tracker-roan-nine.vercel.app. Once a second it reads the timer from the tracker's localStorage (`focus-state-v1`) and tells the extension when a focus block starts or stops.
- `background.js` turns on one Chrome rule that sends the listed sites to the extension's 🍅 page, moves any listed site that was already open to that page, and sets an alarm for the block's end, so blocking stops on time even if the tracker tab is closed.
- `blocked.html` is the 🍅 page: the site's name, when the block ends and a countdown. When the block ends or you pause, it shows **Open the site** with the address you asked for.
- `youtube.js` and `youtube.css` are YouTube focus mode: during a focus block YouTube keeps only search, search results, the video you open and its playlist, and shows a "🍅 Focus mode is on" label with the time left. Autoplay to the next video is stopped by pausing just before the end. Adding `youtube.com` to your list keeps this focus mode rather than blocking YouTube. Switch focus mode off in the popup to block YouTube fully instead.
- `popup.html` holds the list, saved in `chrome.storage.local` on this computer. A site also blocks its subdomains (`youtube.com` covers `m.youtube.com`).
- `rules.js` has the small rules (is a block running, what counts as a site, which hosts are listed) with no Chrome code, so `test/site-blocker.test.js` runs them. `test/site-blocker-extension.test.js` loads the real extension in Chromium.

Permissions: block rules, storage, alarms, and access to all sites. Chrome needs site access to send a listed site to the 🍅 page and to move tabs that were already open. The code reads nothing from any page except the tracker's timer.

To update: download the new zip, replace the old folder with it, then click ↻ on the extension in `chrome://extensions`.

After you change a file here, run `node scripts/build-extension-icons.js` (if the drawing changed) and `node scripts/build-extension-zip.js` so the download matches, click ↻ on the extension in `chrome://extensions` and reload the tracker tab.
