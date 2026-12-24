// Shared helpers used by the content script, the popup and the library page.
var Margin = globalThis.Margin || (globalThis.Margin = {});

Margin.COLORS = ["yellow", "green", "blue", "pink", "orange", "purple", "red", "teal"];

// How notes show beside the text: "cards" (the note in the left margin), "dots" (a small 📝 in
// the left margin) or "off" (only the underline). Saved per Chrome, changed in the side panel.
Margin.MARGIN_MODES = ["cards", "dots", "off"];
// reminder: a nudge to download a backup at a set time each day ("18:00", "" = off) and/or when
// you come back to the computer. It only comes when notes changed and haven't reached the tracker.
const DEFAULT_REMINDER = { time: "18:00", onReturn: true };
Margin.getSettings = async function () {
  const { settings } = await chrome.storage.local.get("settings");
  const s = settings || {};
  return { margin: "cards", ...s, reminder: { ...DEFAULT_REMINDER, ...(s.reminder || {}) } };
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
  if (!Margin.isEmptyPage(page)) await chrome.storage.local.set({ [key]: page });
  else await chrome.storage.local.remove(key);
  return page;
};

// The tracker (Interview Prep Hub). On its pages this extension can read the site blocker's list,
// which the blocker keeps there too, so a backup carries your blocked sites.
Margin.TRACKER_ORIGIN = "https://tracker-roan-nine.vercel.app";
Margin.BLOCKER_KEY = "site-blocker-sites-v1";

// A page record stays while it has highlights, pinned notes, a page note, or a deletion that
// other devices still need to hear about.
Margin.isEmptyPage = (page) => !page.anns.length && !(page.pageNote && page.pageNote.trim()) && !Object.keys(page.dead || {}).length;

// ---------- sync ----------
// Notes save to the tracker by themselves: on the tracker's pages this extension copies them into
// the tracker's storage (SYNC_KEY), and the tracker's own sync takes them to your GitHub account
// and your other devices. Two copies of a page merge highlight by highlight: the newer edit of
// each one wins, and a deletion is kept as a dated "dead" mark so the other copy can't bring the
// highlight back (a last-writer-wins set, the way most note sync works).
Margin.SYNC_KEY = "margin-notes-v1";
const DEAD_KEEP_MS = 90 * 24 * 60 * 60 * 1000;

Margin.removeAnn = function (page, id) {
  page.anns = page.anns.filter((a) => a.id !== id);
  page.dead = { ...(page.dead || {}), [id]: Date.now() };
};
// Undo of a delete: the highlight comes back as a fresh edit.
Margin.reviveAnn = function (page, ann) {
  if (page.dead) delete page.dead[ann.id];
  page.anns = page.anns.filter((a) => a.id !== ann.id).concat({ ...ann, updated: Date.now() });
};

const stamp = (a) => Number(a && a.updated) || 0;
Margin.mergePage = function (a, b, now = Date.now()) {
  const pages = [a, b].filter((p) => p && Array.isArray(p.anns));
  if (!pages.length) return null;
  const dead = {};
  for (const p of pages) {
    for (const [id, t] of Object.entries(p.dead || {})) if (Number(t) > (dead[id] || 0) && now - Number(t) < DEAD_KEEP_MS) dead[id] = Number(t);
  }
  const byId = new Map();
  for (const p of pages) {
    for (const ann of p.anns) {
      if (!ann || !ann.id) continue;
      const have = byId.get(ann.id);
      // newer wins; on a tie, the same choice on every device
      if (!have || stamp(ann) > stamp(have) || (stamp(ann) === stamp(have) && JSON.stringify(ann) > JSON.stringify(have))) byId.set(ann.id, ann);
    }
  }
  const anns = [];
  for (const ann of byId.values()) {
    if (dead[ann.id] >= stamp(ann)) continue; // deleted after its last edit
    delete dead[ann.id]; // edited after the delete (an undo): it stays
    anns.push(ann);
  }
  anns.sort((x, y) => (x.start || 0) - (y.start || 0) || (x.id < y.id ? -1 : 1));
  const newest = pages.reduce((x, y) => (stamp(y) > stamp(x) ? y : x));
  const noteFrom = pages.reduce((x, y) => ((Number(y.pageNoteUpdated) || 0) > (Number(x.pageNoteUpdated) || 0) ? y : x));
  const out = { url: newest.url || pages[0].url, title: newest.title || pages.map((p) => p.title).find(Boolean) || "", anns, updated: Math.max(...pages.map(stamp)) };
  if (noteFrom.pageNote) Object.assign(out, { pageNote: noteFrom.pageNote, pageNoteUpdated: Number(noteFrom.pageNoteUpdated) || 0 });
  if (Object.keys(dead).length) out.dead = dead;
  return Margin.isEmptyPage(out) ? null : out;
};

// JSON with keys in a fixed order, so two equal copies compare equal.
Margin.canon = function canon(v) {
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  return JSON.stringify(v === undefined ? null : v);
};

// One pass of the sync, given this Chrome's pages and the tracker's copy (an object of
// pageKey -> page). Returns the pages to save here and the tracker's new copy (null = unchanged).
Margin.syncPlan = function (local, cloud, now = Date.now()) {
  const keys = new Set([...Object.keys(local), ...Object.keys(cloud)]);
  const save = {}, remove = [], next = {};
  for (const key of [...keys].sort()) {
    const merged = Margin.mergePage(local[key], cloud[key], now);
    if (merged) next[key] = merged;
    const mine = local[key] ? Margin.mergePage(local[key], null, now) : null;
    if (Margin.canon(merged) !== Margin.canon(mine)) merged ? (save[key] = merged) : local[key] && remove.push(key);
  }
  const changed = Margin.canon(next) !== Margin.canon(cloud);
  return { save, remove, cloud: changed ? next : null };
};

Margin.newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// One page's notes as Markdown, for copying into his own notes.
Margin.pageToMarkdown = function (page) {
  const lines = [`## ${page.title || page.url}`, page.url, ""];
  if (page.pageNote && page.pageNote.trim()) lines.push("📄 " + page.pageNote.trim(), "");
  for (const a of page.anns) {
    lines.push(a.kind === "pin" ? `📌 near: ${a.exact}` : `> ${a.exact}`);
    if (a.note && a.note.trim()) lines.push("", `📝 ${a.note.trim()}`);
    lines.push("");
  }
  return lines.join("\n");
};

// ---------- showing a note ----------
// Notes are plain text with a few extras, drawn safely (no page HTML ever runs):
//   ![label](https://…/pic.png) or a bare image link → the picture, with the link under it as is
//   https://…                                  → a link, shown as is
//   [[some words]]                             → "refer to this section": jumps to those words on the page
//   ```diagram (or html, svg)                   → HTML/CSS drawn in a sandbox: styles work, scripts never run
//   ```diagram 320                              → the same, 320px tall (default 200)
//   any other ``` block                         → shown as code
const IMAGE_URL = /\.(png|jpe?g|gif|webp|svg|avif)(\?\S*)?$/i;
const SAFE_WEB = /^https?:\/\//i;
const SAFE_IMG = /^(https?:\/\/|data:image\/(png|jpe?g|gif|webp);base64,)/i;
const INLINE = /!\[([^\]]*)\]\(([^)\s]+)\)|\[\[([^\]]+)\]\]|(https?:\/\/[^\s<>]+[^\s<>.,;:!?)\]'"])/g;

function figure(url) {
  const fig = document.createElement("figure");
  fig.className = "note-img";
  const img = Object.assign(document.createElement("img"), { src: url, alt: "", loading: "lazy", referrerPolicy: "no-referrer" });
  fig.append(img);
  if (SAFE_WEB.test(url)) {
    const cap = Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener noreferrer", textContent: url, className: "note-link" });
    fig.append(cap);
  }
  return fig;
}

function inline(line, onRef) {
  const out = [];
  let from = 0;
  for (const m of line.matchAll(INLINE)) {
    if (m.index > from) out.push(document.createTextNode(line.slice(from, m.index)));
    from = m.index + m[0].length;
    if (m[2] !== undefined) {
      out.push(SAFE_IMG.test(m[2]) ? figure(m[2]) : document.createTextNode(m[0]));
    } else if (m[3] !== undefined) {
      const ref = Object.assign(document.createElement("a"), { href: "#", className: "note-ref", textContent: "→ " + m[3], title: "Show this part of the page" });
      ref.addEventListener("click", (e) => {
        e.preventDefault();
        if (onRef) onRef(m[3]);
      });
      out.push(ref);
    } else {
      const url = m[4];
      out.push(IMAGE_URL.test(url) ? figure(url) : Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener noreferrer", textContent: url, className: "note-link" }));
    }
  }
  if (from < line.length) out.push(document.createTextNode(line.slice(from)));
  return out;
}

Margin.renderNote = function (text, onRef) {
  const frag = document.createDocumentFragment();
  const lines = String(text || "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const fence = lines[i].match(/^```\s*([\w-]*)\s*(\d+)?\s*$/);
    if (fence) {
      const body = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]); i++) body.push(lines[i]);
      if (/^(diagram|html|svg|css)$/i.test(fence[1])) {
        // sandbox with no allow-scripts: the drawing's HTML and CSS show, nothing in it can run
        // or reach the extension.
        const frame = document.createElement("iframe");
        frame.className = "note-diagram";
        frame.setAttribute("sandbox", "");
        frame.style.height = Math.min(Math.max(Number(fence[2]) || 200, 60), 1200) + "px";
        frame.srcdoc = '<!doctype html><meta charset="utf-8"><style>html{color-scheme:light dark}body{margin:8px;font:13px/1.4 system-ui,sans-serif}</style>' + body.join("\n");
        frag.append(frame);
      } else {
        frag.append(Object.assign(document.createElement("pre"), { className: "note-code", textContent: body.join("\n") }));
      }
      continue;
    }
    const div = document.createElement("div");
    div.className = "note-line";
    div.append(...inline(lines[i], onRef));
    frag.append(div);
  }
  return frag;
};

// A short, plain version for the card in the page margin.
Margin.notePreview = function (text) {
  return String(text || "")
    .replace(/```[\w-]*[^\n]*\n[\s\S]*?(\n```|$)/g, "📐 diagram ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "🖼️ ")
    .replace(/\[\[([^\]]+)\]\]/g, "→ $1")
    .trim();
};

// ---------- backups ----------
Margin.allPages = async function () {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([key]) => key.startsWith("page:"))
    .map(([, page]) => page)
    .sort((a, b) => (b.updated || 0) - (a.updated || 0));
};

// The backup also carries settings, so a new Chrome is set up in one restore: this extension's
// own settings and the site blocker's list (blocked sites, each with 🚫 Full block or 🎯 Focus
// mode), as last read from the tracker.
Margin.backupFile = function (pages, settings) {
  const day = new Date().toISOString().slice(0, 10);
  return {
    filename: `margin-notes/margin-notes-backup-${day}.json`, // goes to Downloads/margin-notes/
    json: JSON.stringify({ app: "margin-notes", version: 2, saved: Date.now(), settings: settings || {}, pages }, null, 2),
  };
};
Margin.backupSettings = async function () {
  const { blockerSettings } = await chrome.storage.local.get("blockerSettings");
  return { marginNotes: await Margin.getSettings(), siteBlocker: blockerSettings || null };
};

Margin.allPageMap = async function () {
  const map = {};
  for (const page of await Margin.allPages()) map[page.url] = page;
  return map;
};

Margin.markBackedUp = () => chrome.storage.local.set({ lastBackup: Date.now() });
