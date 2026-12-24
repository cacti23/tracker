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
- **📌 Pin** (in the bar, or right-click → *📌 Pin a note here*): a note written on the article at that spot, with no highlight.
- **📄 Page notes** at the top of the side panel: one note for the whole page, your go-to place for that topic.
- In any note: links show as is; `![label](https://…/pic.png)` or a bare picture link shows the picture with its link under it; `[[words on the page]]` jumps to those words; a block starting with ```` ```diagram ```` (optionally a height, ```` ```diagram 320 ````) and ending with ```` ``` ```` draws HTML/CSS in a sandbox where no script runs.
- Backups also carry your settings and the 🍅 site blocker's list (blocked sites, Full block or Focus mode). Restoring on a new Chrome hands the list back to the site blocker the next time the tracker is open.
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
- ☁️ **Saved by themselves:** whenever the tracker is open in this Chrome, your notes copy into it, and the tracker (signed in with GitHub) saves them to your account with the rest of your progress. Another computer gets them the same way: install Margin Notes, open the tracker, signed in. All notes → ☁️ shows when they last saved.
- Two computers that changed the same page keep both sets of highlights; for one highlight the newer edit wins, and a deleted highlight stays deleted.
- ⏰ **Backup reminder** (All notes): a set time each day (6 pm to start with) and/or when you come back to the computer. It comes only when notes changed and haven't reached the tracker yet. **💾 Back up now** saves to `Downloads/margin-notes/`.
- **⬆️ Restore / upload backup** adds a backup file's highlights to your notes, and from there they sync to your account too.
- ⟳ Reload, or unzipping a new version over the same folder: notes stay. **Remove** the extension, or load it from a different folder: this Chrome's copy is deleted, and comes back from the tracker.
