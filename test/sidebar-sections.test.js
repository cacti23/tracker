// Sidebar sections follow the notebook switch: a DSA group shows only DSA pages,
// Study Sites serves both notebooks, and Privacy (about the app, not study) sits in the footer.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8') + require('./load-app').notebookSource() + fs.readFileSync(path.join(__dirname, '..', 'css', 'notebook.css'), 'utf8')  // the page's CSS lives in css/notebook.css
const nav = HTML.slice(HTML.indexOf('<nav class="flex-grow-1'), HTML.indexOf('</nav>', HTML.indexOf('<nav class="flex-grow-1')))

// Map each nav button id to the section label above it.
function sections() {
  const out = {}
  let label = '(top)'
  const re = /<p class="sidebar-section-label"[^>]*>([^<]+)<\/p>|<button type="button" id="(nav-[a-z]+)"([^>]*)>/g
  let m
  while ((m = re.exec(nav))) {
    if (m[1]) label = m[1]
    else out[m[2]] = { label, hub: (/data-hub="(\w+)"/.exec(m[3]) || [])[1] || null }
  }
  return out
}

// Adi, 2026-11-27 (navigation redesign): the main content comes first. Dashboard, then the topics,
// then the study tools, which stay visible (they were moved out of a closed box on purpose, #268).
test('DSA sidebar: Dashboard first, then Topics (the study tools moved to the corner)', () => {
  const ids = Object.keys(sections()).filter(id => sections()[id].hub === 'dsa')
  assert.strictEqual(ids[0], 'nav-dashboard')
  assert.ok(!nav.includes('>Study tools</p>'))
  assert.ok(!nav.includes('nav-howto'))
})

test('the corner list: DSA tools, System Design tools, and the common ones in both', () => {
  const dock = HTML.slice(HTML.indexOf('<div id="study-tools" class="study-tools corner-dock">'))
  const hub = id => { const m = dock.match(new RegExp('<button type="button" id="' + id + '"([^>]*)>')); const h = m[1].match(/data-hub="([a-z]+)"/); return h ? h[1] : null }
  for (const id of ['nav-thoughts', 'nav-jsbuiltins', 'nav-visuals']) assert.strictEqual(hub(id), 'dsa', id)
  for (const id of ['nav-papers', 'nav-postmortems', 'nav-myquestions']) assert.strictEqual(hub(id), 'sd', id)
  for (const id of ['nav-focus', 'nav-sites']) assert.strictEqual(hub(id), null, id)
  assert.match(dock, /<span class="nav-topic-label">DSA Visuals<\/span>/)
})

// Adi, 2026-11-26: a real interview loop mixes DSA, HLD, LLD and behavioral rounds, so interview
// experiences are their own notebook: a third switch button, and the sidebar then lists the companies.
test('Interview experiences is the third notebook: its sidebar lists the companies', () => {
  const s = sections()
  assert.deepStrictEqual([s['nav-google'].label, s['nav-google'].hub], ['Companies', 'exp'])
  assert.match(HTML, /<button type="button" data-mode="exp"[^>]*data-click="switchHub" data-args='\["exp"\]'[^>]*>.*💼.*Interviews<\/span><\/button>/)
  assert.match(HTML, /body\[data-hub-mode="exp"\] #sidebar \.sidebar-nav > :not\(\[data-hub="exp"\]\)/, 'only the companies show in that notebook')
})

test('opening Paper Club or Postmortems switches to the System Design notebook', () => {
  assert.match(HTML, /for \(const k of \['papers', 'postmortems', 'myquestions'\]\) EMBEDS\[k\]\.hub = 'sd'/)
})

test('Privacy is in the sidebar footer with the privacy line', () => {
  assert.ok(!nav.includes('id="nav-privacy"'))
  // The footer runs to the end of the sidebar (it also holds the maker's links since 2026-12-17).
  const footer = HTML.slice(HTML.indexOf('<div class="sidebar-footer">'), HTML.indexOf('</aside>'))
  assert.match(footer, /id="nav-privacy"[^>]*data-click="loadEmbed" data-args='\["privacy"\]'/)
  assert.match(footer, /No ads, no cookies, only anonymous page counts\. Your progress stays in your browser and your own GitHub\./)
})

// Adi, 2026-11-30: every study tool sits behind one bottom-right corner button, outside the sidebar,
// so it is one click (or hover, or T) away from any notebook. Section tools show only in their notebook.
test('Study tools live in the bottom-right corner, not in the sidebar', () => {
  assert.ok(!nav.includes('id="study-tools"'), 'no dock in the sidebar any more')
  const dock = HTML.slice(HTML.indexOf('<div id="study-tools" class="study-tools corner-dock">'))
  assert.ok(dock.length < HTML.length, 'the corner dock exists')
  assert.ok(dock.indexOf('id="nav-focus"') < dock.indexOf('id="nav-sites"'), 'common tools first')
  assert.ok(dock.indexOf('id="nav-sites"') < dock.indexOf('id="nav-thoughts"'), 'then the notebook tools')
  assert.match(dock, /id="study-tools-toggle"[^>]*data-click="toggleStudyTools"[^>]*aria-expanded="false"[^>]*aria-controls="study-tools-panel"/)
  assert.match(HTML, /#study-tools\.corner-dock \{ position: fixed; right: 1\.5rem; bottom: 1\.5rem;/)
  assert.match(HTML, /body:not\(\[data-hub-mode="sd"\]\) #study-tools \[data-hub="sd"\]/, 'SD tools only in System Design')
  assert.match(HTML, /\.study-tools:has\(\.study-tools-toggle\[aria-expanded="true"\]\) \.study-tools-panel \{ display: block;/)
  assert.match(HTML, /_rememberAppsOpen, toggleStudyTools,/, 'action is registered')
})
