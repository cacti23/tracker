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

// ---------- daily backup reminder ----------
// Once a day, if notes changed since the last backup, a notification offers a one-click backup
// to Downloads/margin-notes/. Nothing new to save = no reminder.
const DAY = 24 * 60 * 60 * 1000;
chrome.alarms.create("backup-check", { periodInMinutes: 60 });

async function checkBackup() {
  const { lastBackup = 0, lastReminder = 0 } = await chrome.storage.local.get(["lastBackup", "lastReminder"]);
  const now = Date.now();
  if (now - lastReminder < DAY) return;
  const pages = await Margin.allPages();
  const lastChange = Math.max(0, ...pages.map((p) => p.updated || 0));
  if (!pages.length || lastChange <= lastBackup || now - lastBackup < DAY) return;
  await chrome.storage.local.set({ lastReminder: now });
  const count = pages.reduce((n, p) => n + p.anns.length, 0);
  chrome.notifications.create("backup", {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/128.png"),
    title: "Back up your Margin Notes?",
    message: `${count} highlights. One click saves them to your Downloads folder.`,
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

chrome.alarms.onAlarm.addListener((alarm) => alarm.name === "backup-check" && checkBackup());
chrome.runtime.onStartup.addListener(checkBackup);
chrome.notifications.onButtonClicked.addListener((id, button) => {
  chrome.notifications.clear(id);
  if (id === "backup" && button === 0) backupNow();
});
chrome.notifications.onClicked.addListener((id) => {
  chrome.notifications.clear(id);
  if (id === "backup") backupNow();
});
