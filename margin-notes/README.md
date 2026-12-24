# 🖍️ Margin Notes

Highlight text and pin notes on any web page. Open the page again and they're back in place.

## Install (once)
1. Unzip `margin-notes.zip`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped `margin-notes` folder. Pin it.
4. Reload any tab that was already open.

## Use
- Select text → a small bar appears below it: pick one of 8 colours, or **📝 Note**.
- Click a highlight → change colour, copy, delete (with Undo), or **📝 Add note** (saves as you type). A plain highlight never becomes a note by itself.
- Notes show in the **left margin**, level with their line, never on top of the words. Side panel → *Notes beside the text*: the note itself, a small 📝, or hidden.
- Opening the side panel (or any change of window width) keeps the line you were reading in place.
- Toolbar icon → side panel with this page's highlights (click to jump, ✏️ edit, 🗑️ delete, also for highlights on links), **Copy as Markdown**, **All notes**.
- **All notes** → search everything, export Markdown, back up / restore JSON.
- Shortcuts: `Alt+Shift+H` highlight, `Alt+Shift+N` note (change at `chrome://extensions/shortcuts`). Right-click menu works too.

## How it finds highlights again
```
save:    exact text + 32 chars before + 32 chars after + rough position
reopen:  search page text → exact → ignore case → first/last 16 chars (small edits)
         best match = most matching context, then nearest position
paint:   CSS Custom Highlight API (page HTML is never changed, so React/Next sites don't break)
watch:   MutationObserver re-finds highlights when the site re-renders or loads content late,
         and URL changes in single-page apps load that page's notes
```
Notes stay only in this Chrome (`chrome.storage.local`). Back up from **All notes**.
Doesn't run on Chrome's own pages, the Web Store or the PDF viewer.

## Keeping your notes safe
- ⟳ Reload, or unzipping a new version over the same folder: notes stay.
- **Remove** the extension, or load it from a different folder: notes are deleted.
- Once a day, if your notes changed, a notification offers **💾 Back up now** (saves to `Downloads/margin-notes/`).
- Before a reinstall, back up from **All notes → ⬇️ Backup (JSON)**, then **⬆️ Restore backup** after.
