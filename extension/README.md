# 🍅 Pomodoro Site Blocker

A small Chrome extension. While a **focus block** runs on the Interview Prep Hub's 🍅 timer, the sites on its list don't open. Breaks, a paused block and an idle timer leave every site open.

## Install (unpacked)

1. On the tracker's 🍅 Focus timer page, open **🔒 Block distracting sites** and click **⬇ Download extension**, then unzip it. (Or use this `extension` folder from the repo.)
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the unzipped `pomodoro-site-blocker` folder.
4. Pin it from the 🧩 menu, click it and add sites (`youtube.com`, `x.com`, …). Reload any open tracker tab once.

## How it works

- `content.js` runs only on https://tracker-roan-nine.vercel.app. Once a second it reads the timer from the tracker's localStorage (`focus-state-v1`) and tells the extension when a focus block starts or stops.
- `background.js` turns one Chrome block rule on for the listed sites, and sets an alarm for the block's end, so blocking stops on time even if the tracker tab is closed.
- `popup.html` holds the list, saved in `chrome.storage.local` on this computer. A site also blocks its subdomains (`youtube.com` covers `m.youtube.com`).
- `rules.js` has the two rules (is a block running, and what counts as a site) with no Chrome code, so `test/site-blocker.test.js` runs them.

Permissions: block rules, storage and alarms. It can't read any other site.

After you change a file here, run `node scripts/build-extension-zip.js` so the download matches, click ↻ on the extension in `chrome://extensions` and reload the tracker tab.
