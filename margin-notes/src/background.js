// Runs in the background: right-click menu, shortcuts, side panel and the daily backup reminder.
importScripts("common.js");

// Clicking the toolbar icon opens the side panel next to the page.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "highlight", title: "Highlight", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "note", title: "Highlight and add note", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "pin", title: "📌 Pin a note here", contexts: ["page", "selection"] });
});

const tell = (tabId, type) => chrome.tabs.sendMessage(tabId, { type }, { frameId: 0 }).catch(() => {});

chrome.contextMenus.onClicked.addListener((info, tab) => tab && tell(tab.id, info.menuItemId));
chrome.commands.onCommand.addListener((command, tab) => tab && tell(tab.id, command));

// ---------- backup reminder ----------
// Adi (2026-12-24): remind me at a set time (say 6 pm) or when I'm back at the computer to
// download my notes. The nudge only comes when notes changed since the last backup AND haven't
// reached the tracker (which saves them to his account by itself), at most once per reminder time
// and, on coming back, at most every 4 hours. "💾 Back up now" saves to Downloads/margin-notes/.
const HOUR = 60 * 60 * 1000;
chrome.alarms.create("backup-check", { periodInMinutes: 15 });
chrome.idle.setDetectionInterval(15 * 60);

// Today's reminder time as a timestamp, or 0 when the reminder is off.
function dueToday(time, now) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time || "");
  if (!m) return 0;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d.getTime();
}

async function checkBackup(reason) {
  const { reminder } = await Margin.getSettings();
  const { lastBackup = 0, lastSync = 0, lastReminder = 0 } = await chrome.storage.local.get(["lastBackup", "lastSync", "lastReminder"]);
  const now = Date.now();
  const pages = await Margin.allPages();
  const lastChange = Math.max(0, ...pages.map((p) => p.updated || 0));
  if (!pages.length || lastChange <= Math.max(lastBackup, lastSync)) return; // nothing at risk
  if (reason === "return") {
    if (!reminder.onReturn || now - lastReminder < 4 * HOUR) return;
  } else {
    const due = dueToday(reminder.time, now);
    if (!due || now < due || lastReminder >= due) return;
  }
  await chrome.storage.local.set({ lastReminder: now });
  const count = pages.reduce((n, p) => n + p.anns.length, 0);
  chrome.notifications.create("backup", {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/128.png"),
    title: "Back up your Margin Notes?",
    message: `${count} highlights changed since your last backup and haven't reached the tracker yet. One click saves them to your Downloads folder.`,
    buttons: [{ title: "💾 Back up now" }, { title: "Later" }],
    requireInteraction: true,
  });
}

async function backupNow() {
  const { filename, json } = Margin.backupFile(await Margin.allPages(), await Margin.backupSettings());
  await chrome.downloads.download({
    url: "data:application/json;charset=utf-8," + encodeURIComponent(json),
    filename,
    conflictAction: "overwrite",
    saveAs: false,
  });
  await Margin.markBackedUp();
}

chrome.alarms.onAlarm.addListener((alarm) => alarm.name === "backup-check" && checkBackup("time"));
chrome.runtime.onStartup.addListener(() => checkBackup("return"));
chrome.idle.onStateChanged.addListener((state) => state === "active" && checkBackup("return"));
chrome.notifications.onButtonClicked.addListener((id, button) => {
  chrome.notifications.clear(id);
  if (id === "backup" && button === 0) backupNow();
});
chrome.notifications.onClicked.addListener((id) => {
  chrome.notifications.clear(id);
  if (id === "backup") backupNow();
});
