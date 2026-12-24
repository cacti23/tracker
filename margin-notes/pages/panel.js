// Side panel: highlights on the current tab. Click one to jump to it.
// It refreshes when you switch tabs, open another page, or a note changes.
const list = document.getElementById("list");
const count = document.getElementById("count");
let current = null;

// Small buttons on each card. They work even when the highlight sits on a link.
function actions(a, tabId) {
  const row = document.createElement("div");
  row.className = "actions";
  if (a.found) {
    const edit = Object.assign(document.createElement("button"), { textContent: "✏️ Edit", title: "Open it on the page to edit the note or colour" });
    edit.onclick = (e) => {
      e.stopPropagation();
      chrome.tabs.sendMessage(tabId, { type: "edit", id: a.id }, { frameId: 0 });
    };
    row.append(edit);
  }
  // First click asks, second click deletes. No pop-up dialog.
  const del = Object.assign(document.createElement("button"), { textContent: "🗑️", title: "Delete highlight" });
  del.onclick = async (e) => {
    e.stopPropagation();
    if (!del.classList.contains("confirm")) {
      del.classList.add("confirm");
      del.textContent = "Delete?";
      setTimeout(() => {
        del.classList.remove("confirm");
        del.textContent = "🗑️";
      }, 3000);
      return;
    }
    await Margin.updatePage(current.pageKey, null, (page) => (page.anns = page.anns.filter((x) => x.id !== a.id)));
  };
  row.append(del);
  return row;
}

function card(a, onClick, tabId) {
  const div = document.createElement("div");
  div.className = `ann ${a.color}${a.found ? " clickable" : " missing"}`;
  div.append(actions(a, tabId));
  const quote = document.createElement("div");
  quote.className = "quote";
  quote.textContent = a.exact;
  div.append(quote);
  if (a.note && a.note.trim()) {
    const note = document.createElement("div");
    note.className = "note";
    note.textContent = a.note;
    div.append(note);
  }
  if (!a.found) {
    const tag = document.createElement("div");
    tag.className = "tag";
    tag.textContent = "⚠️ Not found on the page right now (it may load later, or the text changed)";
    div.append(tag);
  }
  if (a.found) div.addEventListener("click", onClick);
  return div;
}

async function load() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    current = await chrome.tabs.sendMessage(tab.id, { type: "list" }, { frameId: 0 });
  } catch {
    current = null;
  }
  if (!current) {
    count.textContent = "";
    list.innerHTML = `<p class="muted">Notes can't be added on this page. Chrome blocks extensions on its own pages, the Web Store and PDFs.<br><br>Just installed? Reload the tab once.</p>`;
    document.getElementById("copy").disabled = true;
    return;
  }
  document.getElementById("copy").disabled = false;
  const anns = current.anns.sort((a, b) => a.start - b.start);
  count.textContent = anns.length ? `${anns.length} on this page` : "";
  if (!anns.length) {
    list.innerHTML = `<p class="muted">Select any text on the page, then pick a colour or 📝 Note.<br><br>Shortcuts: <b>Alt+Shift+H</b> highlight, <b>Alt+Shift+N</b> note.</p>`;
    return;
  }
  list.replaceChildren(...anns.map((a) => card(a, () => chrome.tabs.sendMessage(tab.id, { type: "scrollTo", id: a.id }, { frameId: 0 }), tab.id)));
}

document.getElementById("library").onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL("pages/library.html") });
document.getElementById("copy").onclick = async (e) => {
  if (!current || !current.anns.length) return;
  await navigator.clipboard.writeText(Margin.pageToMarkdown({ url: current.pageKey, title: current.title, anns: current.anns }));
  e.target.textContent = "✅ Copied";
  setTimeout(() => (e.target.textContent = "📋 Copy as Markdown"), 1500);
};

let timer;
const refresh = () => {
  clearTimeout(timer);
  timer = setTimeout(load, 150);
};
chrome.tabs.onActivated.addListener(refresh);
chrome.tabs.onUpdated.addListener((_id, info, tab) => tab.active && (info.status === "complete" || info.url) && refresh());
chrome.storage.onChanged.addListener(refresh);
// The page found its notes (they load late on some sites, or after an in-page navigation).
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.type === "anchored" && sender.tab && sender.tab.active) refresh();
});

const marginSelect = document.getElementById("margin");
Margin.getSettings().then((s) => (marginSelect.value = s.margin));
marginSelect.onchange = () => Margin.setSettings({ margin: marginSelect.value });
load();
