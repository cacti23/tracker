// .vercelignore keeps files out of every stored deploy. It must never drop a file the
// live site serves, or that page breaks in production while every local test passes.
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const rules = fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8')
  .split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'))

function ignored(rel) {
  return rules.some(r => {
    const p = r.replace(/^\//, '')
    return p.endsWith('/') ? rel.startsWith(p) : rel === p
  })
}

test('.vercelignore leaves out the unserved folders and keeps everything the site loads', () => {
  for (const rel of ['docs/screenshots/', 'test/', 'scripts/']) assert.ok(ignored(rel), rel + ' should be left out')
  for (const rel of ['index.html', 'vercel.json', 'sw.js', 'manifest.json', 'api/github-oauth.js', 'jobs/feed.json',
    'js/data.js', 'css/notes.css', 'dsa/heap.html', 'sysdesign/system-design.html', 'vendor/prism/prism.min.js']) {
    assert.ok(!ignored(rel), rel + ' is served and must stay in the deploy')
  }
  // Nothing in a served folder may point into an ignored one.
  for (const dir of ['js', 'dsa', 'sysdesign', 'apps', 'google', 'papers', 'visuals', 'api']) {
    const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })
      .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])
    for (const rel of walk(dir).filter(f => /\.(html|js)$/.test(f))) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8')
      assert.doesNotMatch(src, /(?:src|href)="(?:\.\.\/)*(?:docs|test|scripts)\//, rel + ' loads a file the deploy leaves out')
    }
  }
})
