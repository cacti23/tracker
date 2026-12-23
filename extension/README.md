# 🍅 Pomodoro Site Blocker

A small Chrome extension. While a **focus block** runs on the Interview Prep Hub's 🍅 timer, the sites on its list don't open. Breaks, a paused block and an idle timer leave every site open.

## Install (unpacked)

1. On the tracker's 🍅 Focus timer page, open **🔒 Block distracting sites** and click **⬇ Download extension**, then unzip it and move the `pomodoro-site-blocker` folder somewhere it stays, like `~/Extensions` (not Downloads). (Or use this `extension` folder from the repo.)
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick that folder.
4. Pin it from the 🧩 menu, click it and add sites with their tier (`youtube.com` in 🎯 Focus mode, `x.com` in 🚫 Full block, …). Reload any open tracker tab once.

## How it works

- `content.js` runs only on https://tracker-roan-nine.vercel.app. Once a second it reads the timer from the tracker's localStorage (`focus-state-v1`) and tells the extension when a focus block starts or stops.
- `background.js` turns on one Chrome rule that sends the listed sites to the extension's 🍅 page, moves any listed site that was already open to that page, and sets an alarm for the block's end, so blocking stops on time even if the tracker tab is closed.
- `blocked.html` is the 🍅 page: the site's name, when the block ends and a countdown. When the block ends or you pause, it shows **Open the site** with the address you asked for.
- Each site on your list has a tier: **🚫 Full block** (it doesn't open; you get the 🍅 page) or **🎯 Focus mode** (it opens with distractions hidden). Focus mode is YouTube only for now.
- `youtube.js` and `youtube.css` are YouTube focus mode: during a focus block the home page shows only the search bar, and search results, channels, playlists and the video you open still work. Recommendations, comments, Shorts and end-of-video suggestions are hidden, autoplay to the next video is stopped, and a "🍅 Focus mode is on" label shows the time left.
- `popup.html` holds the list, saved in `chrome.storage.local` on this computer. A site also blocks its subdomains (`youtube.com` covers `m.youtube.com`).
- `rules.js` has the small rules (is a block running, what counts as a site, which hosts are listed) with no Chrome code, so `test/site-blocker.test.js` runs them. `test/site-blocker-extension.test.js` loads the real extension in Chromium.

Permissions: block rules, storage, alarms, and access to all sites. Chrome needs site access to send a listed site to the 🍅 page and to move tabs that were already open. The code reads nothing from any page except the tracker's timer.

To update: download the new zip, unzip it and copy its files into the same folder (replace the old ones), then click ↻ on the extension in `chrome://extensions`. Keep the folder's name and place.

## Why blocked sites can show "ERR_FILE_NOT_FOUND"

An unpacked extension runs straight from its folder, but Chrome keeps the extension and its block rule in its own profile. If the folder is deleted, moved or renamed (Downloads gets cleaned out, or an update leaves `pomodoro-site-blocker 2` and the original is deleted), Chrome goes on sending listed sites to `blocked.html`, and the file isn't there any more.

What guards against it:
- The manifest has a fixed `key`, so the extension's ID is `kpdbnjcpiaboehdippggcllkogkkfohg` wherever the folder lives, instead of a new ID for each folder path. Chrome can't hold two extensions with one ID, so an old copy can't sit beside a new one with its rule still on.
- `content.js` checks once a minute on the tracker that `blocked.html` can still be read. If not, the focus page shows a red "Site blocker's folder is gone" bar with the fix.
- `test/site-blocker-extension.test.js` deletes the folder from a running Chromium and checks both: the "file not found" page, and the red bar.

After you change a file here, run `node scripts/build-extension-icons.js` (if the drawing changed) and `node scripts/build-extension-zip.js` so the download matches, click ↻ on the extension in `chrome://extensions` and reload the tracker tab.
