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
      if (!entry) continue;
      (groups[a.color] || groups.yellow).add(entry.range);
      if (a.note && a.note.trim()) (noted[a.color] || noted.yellow).add(entry.range);
    }
    for (const c of COLORS) CSS.highlights.set("mn-" + c, groups[c]);
    for (const c of COLORS) CSS.highlights.set("mn-note-" + c, noted[c]);
    placeMarkers();
  }

  async function loadPage() {
    const page = await Margin.loadPage(pageKey);
    anns = page ? page.anns : [];
    live.clear();
    anchorAll();
    paint();
  }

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
  ]);

  // Popover shown when you click a highlight.
  const noteBox = el("textarea", { placeholder: "Add a note… (saves as you type)", rows: 4 });
  const status = el("span", { className: "status" });
  const popColors = el("div", { className: "row" });
  const pop = el("div", { className: "pop", hidden: true }, [
    el("div", { className: "row top" }, [
      popColors,
      el("span", { className: "grow" }),
      el("button", { className: "icon", title: "Copy text", textContent: "📋", type: "button", onclick: () => copyOpen() }),
      el("button", { className: "icon", title: "Delete", textContent: "🗑️", type: "button", onclick: () => deleteOpen() }),
    ]),
    noteBox,
    status,
  ]);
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

  async function createFromSelection(color, withNote) {
    const range = selectedRange();
    if (!range) return;
    const index = Anchor.buildIndex(document.body);
    const quote = Anchor.describe(range, index);
    if (!quote) return;
    lastColor = color;
    const now = Date.now();
    const ann = { id: Margin.newId(), color, note: "", ...quote, created: now, updated: now };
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
    const rect = rectOf(entry.range);
    if (rect) placeNear(pop, rect, false);
    else pop.hidden = false;
    if (focusNote) noteBox.focus();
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
    await save((page) => (page.anns = page.anns.filter((x) => x.id !== ann.id)));
    paint();
    showToast("Highlight deleted", "Undo", async () => {
      await save((page) => page.anns.push(ann));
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
      if (!entry) continue;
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

  // ---------- 📝 markers next to highlights that have a note ----------
  function placeMarkers() {
    markers.replaceChildren();
    for (const a of anns) {
      const entry = live.get(a.id);
      if (!entry || !a.note || !a.note.trim() || !entry.range.getClientRects) continue;
      const rects = entry.range.getClientRects();
      const last = rects[rects.length - 1];
      if (!last || (!last.width && !last.height)) continue;
      if (last.bottom < 0 || last.top > innerHeight) continue;
      const marker = el("button", { className: "marker", type: "button", textContent: "📝", title: a.note });
      marker.style.left = Math.min(last.right + 2, innerWidth - 24) + "px";
      marker.style.top = last.top - 10 + "px";
      marker.addEventListener("click", () => openPopover(a.id, false));
      markers.append(marker);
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
    if (anchorAll()) paint();
    else placeMarkers();
    if (openId && !live.has(openId)) closePopover();
  }
  new MutationObserver(() => {
    if (!mutationTimer) mutationTimer = setTimeout(onPageChanged, 400);
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  // Single-page apps change the URL without reloading.
  setInterval(() => {
    const key = Margin.pageKey(location.href);
    if (key === pageKey) return;
    closePopover();
    toolbar.hidden = true;
    pageKey = key;
    loadPage();
  }, 800);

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

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === "highlight") createFromSelection(lastColor, false);
    if (msg.type === "note") createFromSelection(lastColor, true);
    if (msg.type === "list") {
      reply({ pageKey, title: document.title, anns: anns.map((a) => ({ ...a, found: live.has(a.id) })) });
    }
    if (msg.type === "scrollTo") reply({ ok: scrollToAnn(msg.id) });
    if (msg.type === "edit" && scrollToAnn(msg.id)) setTimeout(() => openPopover(msg.id, true), 450); // after the scroll settles
  });

  loadPage();
})();
