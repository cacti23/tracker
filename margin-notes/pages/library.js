// Library: every page with highlights, search, export and restore.
let pages = [];

async function loadAll() {
  pages = await Margin.allPages();
  const { lastBackup } = await chrome.storage.local.get("lastBackup");
  document.getElementById("backup").textContent = lastBackup ? "💾 Last backup: " + new Date(lastBackup).toLocaleDateString() : "💾 Not backed up yet";
  render();
}

// Show text with the search words marked.
function withMarks(text, query) {
  const span = document.createElement("span");
  if (!query) {
    span.textContent = text;
    return span;
  }
  const lower = text.toLowerCase();
  let from = 0;
  for (let i = lower.indexOf(query); i !== -1; i = lower.indexOf(query, from)) {
    span.append(text.slice(from, i), Object.assign(document.createElement("mark"), { textContent: text.slice(i, i + query.length) }));
    from = i + query.length;
  }
  span.append(text.slice(from));
  return span;
}

function render() {
  const query = document.getElementById("search").value.trim().toLowerCase();
  const box = document.getElementById("pages");
  const total = pages.reduce((n, p) => n + p.anns.length, 0);
  document.getElementById("stats").textContent = `${total} highlight${total === 1 ? "" : "s"} · ${pages.length} page${pages.length === 1 ? "" : "s"}`;
  box.replaceChildren();

  for (const page of pages) {
    const titleHit = (page.title || "").toLowerCase().includes(query) || page.url.toLowerCase().includes(query) || (page.pageNote || "").toLowerCase().includes(query);
    const anns = page.anns.filter((a) => !query || titleHit || (a.exact + " " + (a.note || "")).toLowerCase().includes(query));
    if (!anns.length && !(titleHit && page.pageNote)) continue;

    const section = document.createElement("section");
    section.className = "page";
    const h2 = document.createElement("h2");
    const link = Object.assign(document.createElement("a"), { href: page.url, target: "_blank" });
    link.append(withMarks(page.title || page.url, query));
    h2.append(link);
    const url = Object.assign(document.createElement("div"), { className: "url muted", textContent: page.url });
    section.append(h2, url);
    if (page.pageNote && page.pageNote.trim()) {
      const note = Object.assign(document.createElement("div"), { className: "ann pagenote" });
      const body = Object.assign(document.createElement("div"), { className: "note" });
      body.append(Margin.renderNote(page.pageNote));
      note.append(Object.assign(document.createElement("div"), { className: "quote", textContent: "📄 Page notes" }), body);
      section.append(note);
    }

    for (const a of anns.sort((x, y) => x.start - y.start)) {
      const row = document.createElement("div");
      row.className = "ann " + a.color;
      const body = document.createElement("div");
      body.className = "body";
      const quote = document.createElement("div");
      quote.className = "quote";
      if (a.kind === "pin") quote.append("📌 Pinned near: ");
      quote.append(withMarks(a.exact, query));
      body.append(quote);
      if (a.note && a.note.trim()) {
        const note = document.createElement("div");
        note.className = "note";
        note.append(query ? withMarks(a.note, query) : Margin.renderNote(a.note));
        body.append(note);
      }
      const del = Object.assign(document.createElement("button"), { className: "del", textContent: "🗑️", title: "Delete" });
      del.onclick = async () => {
        if (!confirm("Delete this highlight" + (a.note ? " and its note?" : "?"))) return;
        await Margin.updatePage(page.url, null, (p) => (p.anns = p.anns.filter((x) => x.id !== a.id)));
        loadAll();
      };
      row.append(body, del);
      section.append(row);
    }
    box.append(section);
  }
  if (!box.children.length) {
    box.innerHTML = `<p class="muted">${query ? "Nothing matches your search." : "No highlights yet. Select text on any page to start."}</p>`;
  }
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const today = () => new Date().toISOString().slice(0, 10);

document.getElementById("search").addEventListener("input", render);
document.getElementById("md").onclick = () =>
  download(`margin-notes-${today()}.md`, "# Margin Notes\n\n" + pages.map(Margin.pageToMarkdown).join("\n"), "text/markdown");
document.getElementById("json").onclick = async () => {
  const { filename, json } = Margin.backupFile(pages, await Margin.backupSettings());
  download(filename.split("/").pop(), json, "application/json");
  Margin.markBackedUp();
};

// Restore merges by highlight id, so restoring twice never duplicates anything.
document.getElementById("import").onclick = () => document.getElementById("file").click();
document.getElementById("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.pages)) throw new Error("not a Margin Notes backup");
    let added = 0;
    for (const page of data.pages) {
      if (!page || typeof page.url !== "string" || !Array.isArray(page.anns)) continue;
      await Margin.updatePage(page.url, page.title, (p) => {
        if (typeof page.pageNote === "string" && (page.pageNoteUpdated || 0) > (p.pageNoteUpdated || 0)) {
          p.pageNote = page.pageNote;
          p.pageNoteUpdated = page.pageNoteUpdated;
        }
        const have = new Set(p.anns.map((a) => a.id));
        for (const a of page.anns) {
          if (a && a.id && typeof a.exact === "string" && !have.has(a.id)) {
            p.anns.push(a);
            added++;
          }
        }
      });
    }
    let extra = "";
    const settings = data.settings || {};
    if (settings.marginNotes && typeof settings.marginNotes === "object") {
      const margin = Margin.MARGIN_MODES.includes(settings.marginNotes.margin) ? settings.marginNotes.margin : undefined;
      if (margin) await Margin.setSettings({ margin });
    }
    if (settings.siteBlocker && Array.isArray(settings.siteBlocker.sites)) {
      // The site blocker reads its list from the tracker: it is handed over the next time a tracker tab is open.
      await chrome.storage.local.set({ pendingBlocker: { sites: settings.siteBlocker.sites } });
      extra = `\n\n🍅 ${settings.siteBlocker.sites.length} blocked sites will go back into the site blocker the next time you open the tracker.`;
    }
    alert(`Restored ${added} highlights.` + extra);
  } catch (err) {
    alert("Couldn't restore: " + err.message);
  }
  e.target.value = "";
  loadAll();
};

chrome.storage.onChanged.addListener(loadAll);
loadAll();
