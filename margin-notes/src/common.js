// Shared helpers used by the content script, the popup and the library page.
var Margin = globalThis.Margin || (globalThis.Margin = {});

Margin.COLORS = ["yellow", "green", "blue", "pink", "orange", "purple", "red", "teal"];

// How notes show beside the text: "cards" (the note in the left margin), "dots" (a small 📝 in
// the left margin) or "off" (only the underline). Saved per Chrome, changed in the side panel.
Margin.MARGIN_MODES = ["cards", "dots", "off"];
Margin.getSettings = async function () {
  const { settings } = await chrome.storage.local.get("settings");
  return { margin: "cards", ...(settings || {}) };
};
Margin.setSettings = async function (change) {
  const settings = { ...(await Margin.getSettings()), ...change };
  await chrome.storage.local.set({ settings });
  return settings;
};

// Query params that only track clicks. Dropping them keeps one page = one key.
const TRACKING_PARAM = /^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref_src)$/;

// Turn a URL into the key we save notes under.
// Same article with a different #section or ?utm_source still finds its notes.
Margin.pageKey = function (href) {
  const url = new URL(href);
  for (const name of [...url.searchParams.keys()]) {
    if (TRACKING_PARAM.test(name)) url.searchParams.delete(name);
  }
  url.searchParams.sort();
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  const query = url.searchParams.toString();
  const hash = /^#[!/]/.test(url.hash) ? url.hash : ""; // keep only hash routes like #/lesson
  return url.origin + path + (query ? "?" + query : "") + hash;
};

// ---------- storage: one entry per page ----------
Margin.storeKey = (pageKey) => "page:" + pageKey;

Margin.loadPage = async function (pageKey) {
  const key = Margin.storeKey(pageKey);
  return (await chrome.storage.local.get(key))[key] || null;
};

// Read the latest copy, change it, write it back. Returns the saved page.
Margin.updatePage = async function (pageKey, title, change) {
  const key = Margin.storeKey(pageKey);
  const page = (await Margin.loadPage(pageKey)) || { url: pageKey, title: "", anns: [] };
  change(page);
  if (title) page.title = title;
  page.updated = Date.now();
  if (page.anns.length) await chrome.storage.local.set({ [key]: page });
  else await chrome.storage.local.remove(key);
  return page;
};

Margin.newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// One page's notes as Markdown, for copying into his own notes.
Margin.pageToMarkdown = function (page) {
  const lines = [`## ${page.title || page.url}`, page.url, ""];
  for (const a of page.anns) {
    lines.push(`> ${a.exact}`);
    if (a.note && a.note.trim()) lines.push("", `📝 ${a.note.trim()}`);
    lines.push("");
  }
  return lines.join("\n");
};

// ---------- backups ----------
Margin.allPages = async function () {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([key]) => key.startsWith("page:"))
    .map(([, page]) => page)
    .sort((a, b) => (b.updated || 0) - (a.updated || 0));
};

Margin.backupFile = function (pages) {
  const day = new Date().toISOString().slice(0, 10);
  return {
    filename: `margin-notes/margin-notes-backup-${day}.json`, // goes to Downloads/margin-notes/
    json: JSON.stringify({ app: "margin-notes", version: 1, saved: Date.now(), pages }, null, 2),
  };
};

Margin.markBackedUp = () => chrome.storage.local.set({ lastBackup: Date.now() });
