// Margin Notes: runs on every page.
//
//  select text ──► toolbar (colours / 📝) ──► save { text + context } ──► storage
//  open page   ──► load saved ──► find text again ──► paint with CSS highlights
//  page changes (SPA, lazy content) ──► MutationObserver ──► find again
(() => {
  if (window.__marginNotes) return;
  window.__marginNotes = true;

  const { Anchor, COLORS } = Margin;
  const CAN_PAINT = typeof CSS !== "undefined" && CSS.highlights && typeof Highlight === "function";

  let pageKey = Margin.pageKey(location.href);
  let anns = []; // saved highlights for this page
  const live = new Map(); // id -> { range, text } for highlights found on the page
  let lastColor = "yellow";
  let settings = { margin: "cards" };

  const byId = (id) => anns.find((a) => a.id === id);

  // ---------- save ----------
  async function save(change) {
    const page = await Margin.updatePage(pageKey, document.title, change);
    anns = page.anns;
  }

  // ---------- find highlights on the page ----------
  // Still valid = its Range still covers the same text (sites re-render nodes).
  function isAlive(entry) {
    return entry && entry.range.startContainer.isConnected && Anchor.normalize(entry.range.toString()) === entry.text;
  }

  // Returns true if anything moved, appeared or disappeared.
  let lastScan = 0;
  function anchorAll() {
    const todo = anns.filter((a) => !isAlive(live.get(a.id)));
    if (!todo.length || !document.body) return false;
    lastScan = Date.now();
    const index = Anchor.buildIndex(document.body);
    let changed = false;
    for (const a of todo) {
      const hit = Anchor.locate(a, index);
      if (hit) {
        const range = Anchor.toRange(index, hit.start, hit.end);
        live.set(a.id, { range, text: Anchor.normalize(range.toString()) });
        changed = true;
      } else if (live.delete(a.id)) {
        changed = true;
      }
    }
    return changed;
  }

  // ---------- paint ----------
  function paint() {
    if (!CAN_PAINT) return;
    const groups = Object.fromEntries(COLORS.map((c) => [c, new Highlight()]));
    // Highlights with a note also get a solid underline in a darker shade of their colour.
    const noted = Object.fromEntries(COLORS.map((c) => [c, Object.assign(new Highlight(), { priority: 1 })]));
    for (const a of anns) {
      const entry = live.get(a.id);
      if (!entry || a.kind === "pin") continue; // a pinned note marks a spot, it isn't a highlight
      (groups[a.color] || groups.yellow).add(entry.range);
      if (a.note && a.note.trim()) (noted[a.color] || noted.yellow).add(entry.range);
    }
    for (const c of COLORS) CSS.highlights.set("mn-" + c, groups[c]);
    for (const c of COLORS) CSS.highlights.set("mn-note-" + c, noted[c]);
    placeMarkers();
  }

  async function loadPage() {
    const key = pageKey;
    const page = await Margin.loadPage(key);
    if (key !== pageKey) return; // the URL changed again while this was loading
    anns = page ? page.anns : [];
    live.clear();
    anchorAll();
    paint();
    tellPanel();
  }
  // The side panel lists this page's notes. Tell it when they load or turn up late, so it
  // never keeps showing an empty or "not found" list for a page that has notes.
  const tellPanel = () => chrome.runtime.sendMessage({ type: "anchored" }).catch(() => {});

  // ---------- UI (inside a shadow root so page CSS can't touch it) ----------
  const host = document.createElement("margin-notes-ui");
  host.style.cssText = "all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;";
  const root = host.attachShadow({ mode: "open" });

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    for (const child of children) node.append(child);
    return node;
  }
  const colorDot = (color, onPick) => {
    const b = el("button", { className: "dot " + color, title: color + " highlight", type: "button" });
    b.setAttribute("aria-label", color);
    b.addEventListener("click", () => onPick(color));
    return b;
  };

  // Toolbar shown above a fresh selection.
  const toolbar = el("div", { className: "bar", hidden: true }, [
    ...COLORS.map((c) => colorDot(c, (color) => createFromSelection(color, false))),
    el("span", { className: "sep" }),
    el("button", { className: "text", textContent: "📝 Note", type: "button", onclick: () => createFromSelection(lastColor, true) }),
    el("button", { className: "text", textContent: "📌 Pin", title: "A note on the article here, without highlighting", type: "button", onclick: () => createFromSelection(lastColor, true, "pin") }),
  ]);

  // Popover shown when you click a highlight.
  const noteBox = el("textarea", { placeholder: "Add a note… (saves as you type)", rows: 4 });
  const status = el("span", { className: "status" });
  const popColors = el("div", { className: "row" });
  // A plain highlight opens without a note box: the box shows only when the highlight already has
  // a note or "📝 Add note" is pressed, so highlighting never turns into a note by itself.
  const addNoteBtn = el("button", { className: "text addnote", textContent: "📝 Add note", type: "button", onclick: () => showNoteBox(true) });
  const pop = el("div", { className: "pop", hidden: true }, [
    el("div", { className: "row top" }, [
      popColors,
      el("span", { className: "grow" }),
      el("button", { className: "icon", title: "Copy text", textContent: "📋", type: "button", onclick: () => copyOpen() }),
      el("button", { className: "icon", title: "Delete", textContent: "🗑️", type: "button", onclick: () => deleteOpen() }),
    ]),
    addNoteBtn,
    noteBox,
    status,
  ]);
  function showNoteBox(on, focus = on) {
    noteBox.hidden = !on;
    addNoteBtn.hidden = on;
    if (focus) noteBox.focus();
    const entry = openId && live.get(openId);
    const rect = entry && rectOf(entry.range);
    if (rect) placeNear(pop, rect, false);
  }
  COLORS.forEach((c) => popColors.append(colorDot(c, (color) => recolorOpen(color))));

  const markers = el("div");
  const toast = el("div", { className: "toast", hidden: true });

  root.append(toolbar, pop, markers, toast);
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(Margin.UI_CSS);
    root.adoptedStyleSheets = [sheet];
  } catch {
    root.prepend(el("style", { textContent: Margin.UI_CSS }));
  }
  const mountUI = () => !host.isConnected && document.documentElement.append(host);
  mountUI();

  // Keep the page selection when pressing our buttons.
  root.addEventListener("mousedown", (e) => {
    if (e.target.closest && !e.target.closest("textarea")) e.preventDefault();
  });

  const fromUI = (e) => e.composedPath().includes(host);

  // ---------- selection toolbar ----------
  function isEditable(node) {
    const elem = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return !elem || elem.isContentEditable || !!elem.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
  }

  function selectedRange() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || !sel.toString().trim()) return null;
    const range = sel.getRangeAt(0);
    if (!document.body.contains(range.commonAncestorContainer) || isEditable(range.startContainer)) return null;
    return range;
  }

  function rectOf(range) {
    try {
      return range.getBoundingClientRect();
    } catch {
      return null;
    }
  }

  function placeNear(box, rect, preferAbove) {
    box.hidden = false;
    const w = box.offsetWidth || 200;
    const h = box.offsetHeight || 40;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), innerWidth - w - 8);
    let top = preferAbove ? rect.top - h - 8 : rect.bottom + 8;
    if (top < 8) top = rect.bottom + 8;
    if (top + h > innerHeight - 8) top = Math.max(8, rect.top - h - 8);
    box.style.left = left + "px";
    box.style.top = top + "px";
  }

  let mouseIsDown = false;
  function updateToolbar() {
    if (mouseIsDown) return; // wait until the drag-select ends
    const range = selectedRange();
    const rect = range && rectOf(range);
    if (!rect || (!rect.width && !rect.height)) return (toolbar.hidden = true);
    placeNear(toolbar, rect, false); // below the selection: Hello Interview shows its own menu above
  }

  document.addEventListener("mousedown", (e) => (mouseIsDown = !fromUI(e)), true);
  document.addEventListener("mouseup", () => {
    mouseIsDown = false;
    setTimeout(updateToolbar, 10);
  }, true);
  let selTimer;
  document.addEventListener("selectionchange", () => {
    clearTimeout(selTimer);
    selTimer = setTimeout(updateToolbar, 200);
  });

  async function createFromSelection(color, withNote, kind) {
    const range = selectedRange();
    if (!range) return;
    await createAt(range, color, withNote, kind);
  }
  // Two kinds of note: a highlight (the words get a colour) and a pin ("📌"), a note written on
  // the article at a spot, which colours nothing and shows only in the margin.
  async function createAt(range, color, withNote, kind) {
    const index = Anchor.buildIndex(document.body);
    const quote = Anchor.describe(range, index);
    if (!quote) return;
    lastColor = color;
    const now = Date.now();
    const ann = { id: Margin.newId(), color, note: "", ...quote, created: now, updated: now };
    if (kind === "pin") ann.kind = "pin";
    const painted = Anchor.toRange(index, quote.start, quote.start + quote.exact.length);
    live.set(ann.id, { range: painted, text: Anchor.normalize(painted.toString()) });
    anns = [...anns, ann];
    getSelection().removeAllRanges();
    toolbar.hidden = true;
    paint();
    await save((page) => page.anns.push(ann));
    if (withNote) openPopover(ann.id, true);
  }

  // ---------- popover for one highlight ----------
  let openId = null;
  let noteTimer = null;

  function openPopover(id, focusNote) {
    const ann = byId(id);
    const entry = live.get(id);
    if (!ann || !entry) return;
    flushNote();
    openId = id;
    noteBox.value = ann.note || "";
    status.textContent = "";
    popColors.querySelectorAll(".dot").forEach((d) => d.classList.toggle("on", d.classList.contains(ann.color)));
    pop.hidden = false;
    showNoteBox(focusNote || !!(ann.note && ann.note.trim()), focusNote);
  }

  function closePopover() {
    flushNote();
    openId = null;
    pop.hidden = true;
  }

  async function saveNote(id, text) {
    status.textContent = "Saving…";
    await save((page) => {
      const a = page.anns.find((x) => x.id === id);
      if (a) Object.assign(a, { note: text, updated: Date.now() });
    });
    if (openId === id) status.textContent = "Saved ✓";
    paint();
  }

  function flushNote() {
    if (noteTimer && openId) {
      clearTimeout(noteTimer);
      noteTimer = null;
      saveNote(openId, noteBox.value);
    }
  }

  noteBox.addEventListener("input", () => {
    const id = openId;
    const text = noteBox.value;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      noteTimer = null;
      saveNote(id, text);
    }, 400);
  });
  // Don't trigger the site's keyboard shortcuts while typing a note.
  for (const type of ["keydown", "keyup", "keypress"]) noteBox.addEventListener(type, (e) => e.stopPropagation());
  noteBox.addEventListener("keydown", (e) => e.key === "Escape" && closePopover());

  async function recolorOpen(color) {
    const id = openId;
    lastColor = color;
    popColors.querySelectorAll(".dot").forEach((d) => d.classList.toggle("on", d.classList.contains(color)));
    await save((page) => {
      const a = page.anns.find((x) => x.id === id);
      if (a) Object.assign(a, { color, updated: Date.now() });
    });
    paint();
  }

  function copyOpen() {
    const ann = byId(openId);
    if (!ann) return;
    const text = ann.note ? `${ann.exact}\n\n📝 ${ann.note}` : ann.exact;
    navigator.clipboard.writeText(text).then(
      () => (status.textContent = "Copied ✓"),
      () => (status.textContent = "Couldn't copy on this page")
    );
  }

  async function deleteOpen() {
    const ann = byId(openId);
    if (!ann) return;
    clearTimeout(noteTimer);
    noteTimer = null;
    openId = null;
    pop.hidden = true;
    live.delete(ann.id);
    await save((page) => Margin.removeAnn(page, ann.id));
    paint();
    showToast("Highlight deleted", "Undo", async () => {
      await save((page) => Margin.reviveAnn(page, ann));
      anchorAll();
      paint();
    });
  }

  let toastTimer;
  function showToast(message, actionLabel, action) {
    toast.replaceChildren(
      el("span", { textContent: message }),
      el("button", {
        className: "text",
        type: "button",
        textContent: actionLabel,
        onclick: () => {
          toast.hidden = true;
          action();
        },
      })
    );
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 6000);
  }

  // Click on highlighted text opens its popover (links and buttons still work normally).
  function annAtPoint(x, y) {
    for (const a of anns) {
      const entry = live.get(a.id);
      if (!entry || a.kind === "pin") continue;
      for (const r of entry.range.getClientRects ? entry.range.getClientRects() : []) {
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return a.id;
      }
    }
    return null;
  }

  document.addEventListener("click", (e) => {
    if (fromUI(e)) return;
    const sel = getSelection();
    if (sel && !sel.isCollapsed) return; // user was selecting, not clicking
    if (e.target.closest && e.target.closest("a, button, input, textarea, select, label, [contenteditable]")) return;
    const id = annAtPoint(e.clientX, e.clientY);
    if (id) openPopover(id, false);
    else if (openId) closePopover();
  }, true);

  document.addEventListener("mousedown", (e) => {
    if (openId && !fromUI(e) && !annAtPoint(e.clientX, e.clientY)) closePopover();
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (openId) closePopover();
      toolbar.hidden = true;
    }
  });

  // ---------- notes in the left margin ----------
  // Each note sits to the LEFT of its paragraph, level with the highlight's first line, so it
  // never covers a word (the old 📝 sat right after the highlight, on top of the next word).
  // "cards" shows the note itself when the margin has room, else a 📝 dot; "dots" always the
  // dot; "off" only the underline. Cards that would overlap are pushed down, like comments
  // in Google Docs.
  const CARD_MIN_GUTTER = 150; // narrower than this, a card would be too thin to read
  function blockLeft(range) {
    let node = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
    while (node && node !== document.body) {
      const display = getComputedStyle(node).display;
      if (display !== "inline" && display !== "contents") return node.getBoundingClientRect().left;
      node = node.parentElement;
    }
    return range.getBoundingClientRect().left;
  }
  function placeMarkers() {
    markers.replaceChildren();
    if (settings.margin === "off") return;
    const items = [];
    for (const a of anns) {
      const entry = live.get(a.id);
      const pin = a.kind === "pin";
      if (!entry || (!pin && !(a.note && a.note.trim())) || !entry.range.getClientRects) continue;
      const first = entry.range.getClientRects()[0];
      if (!first || (!first.width && !first.height)) continue;
      if (first.bottom < -200 || first.top > innerHeight + 200) continue;
      items.push({ a, top: first.top, left: Math.min(blockLeft(entry.range), first.left) });
    }
    items.sort((x, y) => x.top - y.top);
    let bottom = -Infinity;
    for (const { a, top, left } of items) {
      const gutter = left - 12;
      const asCard = settings.margin === "cards" && gutter >= CARD_MIN_GUTTER;
      const icon = a.kind === "pin" ? "📌" : "📝";
      const text = Margin.notePreview(a.note);
      const node = asCard
        ? el("button", { className: "card " + a.color, type: "button", textContent: a.kind === "pin" ? "📌 " + text : text, title: "Open this note" })
        : el("button", { className: "marker", type: "button", textContent: icon, title: text });
      const width = asCard ? Math.min(240, gutter - 12) : 20;
      if (asCard) node.style.width = width + "px";
      node.style.left = Math.max(2, gutter - width) + "px";
      node.addEventListener("click", () => openPopover(a.id, false));
      markers.append(node);
      const y = Math.max(top - (asCard ? 2 : 0), bottom + 6);
      node.style.top = y + "px";
      bottom = y + (node.offsetHeight || 20);
    }
  }

  let frame = 0;
  function onViewportChange() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      placeMarkers();
      if (!toolbar.hidden) updateToolbar();
      const entry = openId && live.get(openId);
      const rect = entry && rectOf(entry.range);
      if (rect) placeNear(pop, rect, false);
    });
  }
  addEventListener("scroll", onViewportChange, { capture: true, passive: true });
  addEventListener("resize", onViewportChange, { passive: true });

  // ---------- keep your place when the window changes width ----------
  // Opening Chrome's side panel makes the page narrower, the text re-wraps, and the line you
  // were reading used to jump up or down. Remember the text at the reading line; after a
  // resize, scroll so that same text is back at the same height (what pdf readers and
  // Kindle do on re-wrap).
  let readingSpot = null;
  function textPointAt(x, y) {
    let pos = null;
    if (document.caretPositionFromPoint) pos = document.caretPositionFromPoint(x, y);
    else if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(x, y);
      pos = r && { offsetNode: r.startContainer, offset: r.startOffset };
    }
    if (pos && pos.offsetNode && pos.offsetNode.nodeType === Node.TEXT_NODE && !host.contains(pos.offsetNode)) return pos;
    return null;
  }
  function spotTop(spot) {
    if (!spot.node.isConnected) return null;
    const r = document.createRange();
    const at = Math.min(spot.offset, spot.node.length);
    r.setStart(spot.node, at);
    r.setEnd(spot.node, Math.min(at + 1, spot.node.length));
    const rect = r.getClientRects()[0] || r.getBoundingClientRect();
    return rect ? rect.top : null;
  }
  function rememberSpot() {
    const y = Math.min(160, innerHeight / 3);
    for (const x of [innerWidth / 2, innerWidth / 3, (innerWidth * 2) / 3]) {
      const pos = textPointAt(x, y);
      if (pos) {
        readingSpot = { node: pos.offsetNode, offset: pos.offset };
        readingSpot.top = spotTop(readingSpot);
        return;
      }
    }
  }
  function scrollerOf(node) {
    for (let e = node.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
      const oy = getComputedStyle(e).overflowY;
      if ((oy === "auto" || oy === "scroll") && e.scrollHeight > e.clientHeight) return e;
    }
    return null;
  }
  let lastWidth = innerWidth;
  let spotTimer;
  addEventListener("scroll", () => {
    clearTimeout(spotTimer);
    spotTimer = setTimeout(rememberSpot, 150);
  }, { capture: true, passive: true });
  addEventListener("resize", () => {
    if (innerWidth === lastWidth) return; // only a width change re-wraps the text
    lastWidth = innerWidth;
    const spot = readingSpot;
    const now = spot && spot.top !== null ? spotTop(spot) : null;
    if (now !== null) {
      const delta = now - spot.top;
      const box = scrollerOf(spot.node);
      if (Math.abs(delta) > 1) box ? box.scrollBy(0, delta) : scrollBy(0, delta);
    }
    clearTimeout(spotTimer);
    spotTimer = setTimeout(rememberSpot, 150);
  }, { passive: true });
  setTimeout(rememberSpot, 500);

  // ---------- keep up with the page ----------
  // Pages that load content late or re-render (React, Next.js) get re-checked.
  let mutationTimer = null;
  function onPageChanged() {
    mutationTimer = null;
    mountUI();
    // Only missing highlights left? Look for them at most once a second (busy pages change constantly).
    const onlyMissing = anns.every((a) => !live.has(a.id) || isAlive(live.get(a.id)));
    const wait = lastScan + 1000 - Date.now();
    if (onlyMissing && wait > 0) {
      mutationTimer = setTimeout(onPageChanged, wait);
      return placeMarkers();
    }
    if (anchorAll()) {
      paint();
      tellPanel();
    } else placeMarkers();
    if (openId && !live.has(openId)) closePopover();
  }
  new MutationObserver(() => {
    if (!mutationTimer) mutationTimer = setTimeout(onPageChanged, 400);
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  // Single-page apps change the URL without reloading. Going to another lesson and back used
  // to leave the old page's notes (or none) on screen for up to a second, and a side panel that
  // asked in that second got the wrong list. Now the URL is checked on every in-page
  // navigation, before any answer to the panel, and twice a second as a fallback.
  let loading = Promise.resolve();
  function checkUrl() {
    const key = Margin.pageKey(location.href);
    if (key === pageKey) return loading;
    closePopover();
    toolbar.hidden = true;
    pageKey = key;
    loading = loadPage();
    return loading;
  }
  if (window.navigation) navigation.addEventListener("navigatesuccess", checkUrl);
  addEventListener("popstate", checkUrl);
  addEventListener("pageshow", checkUrl);
  setInterval(checkUrl, 500);

  // Changes made from the popup, the library page or another tab.
  chrome.storage.onChanged.addListener((changes, area) => {
    const change = area === "local" && changes[Margin.storeKey(pageKey)];
    if (!change) return;
    anns = change.newValue ? change.newValue.anns : [];
    for (const id of [...live.keys()]) if (!byId(id)) live.delete(id);
    if (openId && !byId(openId)) closePopover();
    anchorAll();
    paint();
  });

  // ---------- messages from the popup, shortcuts and right-click menu ----------
  function scrollToAnn(id) {
    const entry = live.get(id);
    if (!entry) return false;
    const target = entry.range.startContainer.parentElement;
    if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
    if (CAN_PAINT) {
      const flash = new Highlight(entry.range);
      flash.priority = 2;
      CSS.highlights.set("mn-flash", flash);
      setTimeout(() => CSS.highlights.delete("mn-flash"), 1400);
    }
    return true;
  }

  // "Refer to this section": [[some words]] in a note jumps to the first place with those words.
  function scrollToText(text) {
    const index = Anchor.buildIndex(document.body);
    const hit = Anchor.locate({ exact: Anchor.normalize(text), prefix: "", suffix: "", start: 0 }, index);
    if (!hit) return false;
    const range = Anchor.toRange(index, hit.start, hit.end);
    const target = range.startContainer.parentElement;
    if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
    if (CAN_PAINT) {
      CSS.highlights.set("mn-flash", Object.assign(new Highlight(range), { priority: 2 }));
      setTimeout(() => CSS.highlights.delete("mn-flash"), 1400);
    }
    return true;
  }

  // Right-click → "📌 Pin a note here": pins the selection, or else the start of the paragraph
  // that was right-clicked.
  let lastContext = null;
  document.addEventListener("contextmenu", (e) => (lastContext = e.target), true);
  function pinHere() {
    const sel = selectedRange();
    if (sel) return createAt(sel, lastColor, true, "pin");
    let block = lastContext && (lastContext.nodeType === Node.ELEMENT_NODE ? lastContext : lastContext.parentElement);
    while (block && block !== document.body && getComputedStyle(block).display === "inline") block = block.parentElement;
    if (!block || block === document.body) return;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.data.trim() ? 1 : 3) });
    const first = walker.nextNode();
    if (!first) return;
    const range = document.createRange();
    const lead = first.data.length - first.data.trimStart().length;
    range.setStart(first, lead);
    range.setEnd(first, Math.min(first.data.length, lead + 60));
    return createAt(range, lastColor, true, "pin");
  }

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === "highlight") createFromSelection(lastColor, false);
    if (msg.type === "note") createFromSelection(lastColor, true);
    if (msg.type === "pin") pinHere();
    if (msg.type === "scrollToText") reply({ ok: scrollToText(msg.text) });
    if (msg.type === "list") {
      checkUrl().then(async () => {
        const page = await Margin.loadPage(pageKey);
        reply({ pageKey, title: document.title, pageNote: (page && page.pageNote) || "", anns: anns.map((a) => ({ ...a, found: live.has(a.id) })) });
      });
      return true; // answers after the page's notes have loaded
    }
    if (msg.type === "scrollTo") reply({ ok: scrollToAnn(msg.id) });
    if (msg.type === "edit" && scrollToAnn(msg.id)) setTimeout(() => openPopover(msg.id, true), 450); // after the scroll settles
  });

  // ---------- on the tracker: notes save to your account by themselves ----------
  // See Margin.syncPlan. The tracker's sync uploads its copy, and brings back other devices' notes
  // (it reloads the page after a download, so this runs again then). A write from here doesn't
  // pass through the tracker's own code, so a storage event tells it that synced data changed.
  if (location.origin === Margin.TRACKER_ORIGIN) {
    let busy = false, again = false;
    const syncNotes = async () => {
      if (busy) return void (again = true);
      busy = true;
      try {
        const raw = localStorage.getItem(Margin.SYNC_KEY);
        let cloud = {};
        if (raw) {
          try { cloud = JSON.parse(raw); } catch { cloud = null; }
        }
        if (!cloud || typeof cloud !== "object" || Array.isArray(cloud)) return; // unreadable: never overwrite it
        const plan = Margin.syncPlan(await Margin.allPageMap(), cloud);
        const writes = {};
        for (const [key, page] of Object.entries(plan.save)) writes[Margin.storeKey(key)] = page;
        if (Object.keys(writes).length) await chrome.storage.local.set(writes);
        if (plan.remove.length) await chrome.storage.local.remove(plan.remove.map(Margin.storeKey));
        if (plan.cloud) {
          const value = JSON.stringify(plan.cloud);
          localStorage.setItem(Margin.SYNC_KEY, value);
          dispatchEvent(new StorageEvent("storage", { key: Margin.SYNC_KEY, newValue: value, storageArea: localStorage }));
        }
        await chrome.storage.local.set({ lastSync: Date.now(), syncProblem: "" });
      } catch (e) {
        // storage full, or this is an old copy of the script after the extension reloaded
        chrome.storage.local.set({ syncProblem: String((e && e.message) || e) }).catch(() => {});
      } finally {
        busy = false;
        if (again) {
          again = false;
          setTimeout(syncNotes, 50);
        }
      }
    };
    let notesTimer;
    const syncSoon = () => {
      clearTimeout(notesTimer);
      notesTimer = setTimeout(syncNotes, 800);
    };
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && Object.keys(changes).some((k) => k.startsWith("page:"))) syncSoon();
    });
    addEventListener("storage", (e) => e.key === Margin.SYNC_KEY && e.isTrusted && syncSoon());
    setInterval(syncNotes, 15000);
    syncNotes();
  }

  // ---------- on the tracker: the site blocker's list, for backups ----------
  // The site blocker keeps its list in the tracker's storage too (it syncs with the tracker). Keep
  // a copy here so a backup carries it, and hand a restored list back to the tracker.
  if (location.origin === Margin.TRACKER_ORIGIN) {
    const announce = (key, value) => dispatchEvent(new StorageEvent("storage", { key, newValue: value, storageArea: localStorage }));
    const bridgeBlocker = async () => {
      try {
        const { blockerSettings, pendingBlocker } = await chrome.storage.local.get(["blockerSettings", "pendingBlocker"]);
        if (pendingBlocker && Array.isArray(pendingBlocker.sites)) {
          const value = JSON.stringify({ sites: pendingBlocker.sites, updated: Date.now() });
          localStorage.setItem(Margin.BLOCKER_KEY, value);
          announce(Margin.BLOCKER_KEY, value);
          await chrome.storage.local.remove("pendingBlocker");
        }
        const raw = localStorage.getItem(Margin.BLOCKER_KEY);
        if (raw && raw !== JSON.stringify(blockerSettings || null)) await chrome.storage.local.set({ blockerSettings: JSON.parse(raw) });
      } catch (e) {} // an old copy of this script after the extension reloaded, or a bad value: skip
    };
    bridgeBlocker();
    setInterval(bridgeBlocker, 5000);
  }

  Margin.getSettings().then((s) => {
    settings = s;
    placeMarkers();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.settings) {
      settings = { margin: "cards", ...(changes.settings.newValue || {}) };
      placeMarkers();
    }
  });

  loading = loadPage();
})();
