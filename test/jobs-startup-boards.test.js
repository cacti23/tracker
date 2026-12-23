'use strict'
// 🚀 Adi, 2026-12-23: startup job boards (hire.run, YC, a16z, Peak XV, Lightspeed, Accel...) get their own
// section on the Company directory, apart from employers. They are links only: their terms ban scraping.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')

const JOBS = path.join(__dirname, '..', 'jobs')

function renderDirectory() {
  const els = {}
  const el = id => (els[id] = els[id] || { id, innerHTML: '', textContent: '', value: '', addEventListener() {} })
  const sandbox = {
    document: { getElementById: el, querySelectorAll: () => [] },
    fetch: () => Promise.reject(new Error('offline in tests')),
    console
  }
  vm.createContext(sandbox)
  vm.runInContext(fs.readFileSync(path.join(JOBS, 'sources.js'), 'utf8'), sandbox)
  vm.runInContext(fs.readFileSync(path.join(JOBS, 'companies.js'), 'utf8'), sandbox)
  return { html: el('startup-board-list').innerHTML, sources: vm.runInContext('JOB_SOURCES', sandbox) }
}

test('the Company directory has its own Startup job boards section, ahead of the employers', () => {
  const page = fs.readFileSync(path.join(JOBS, 'companies.html'), 'utf8')
  const boards = page.indexOf('id="startup-boards"')
  assert.ok(boards > 0, 'section exists')
  assert.ok(boards < page.indexOf('id="company-directory-heading"'), 'it comes before the employer list')
  assert.match(page, /id="startup-board-list"/)
})

test('every funded-startup board from sources.js is listed there, and nothing else', () => {
  const { html, sources } = renderDirectory()
  const vc = sources.filter(s => s.k === 'vc')
  for (const name of ['hire.run', 'YC jobs in India', 'a16z portfolio', 'Peak XV portfolio', 'Lightspeed portfolio', 'Accel portfolio']) {
    assert.ok(vc.some(s => s.n === name), name + ' is a funded-startup source')
    assert.ok(html.includes('<h3>' + name + ' ↗</h3>'), name + ' is shown')
  }
  assert.equal((html.match(/class="src"/g) || []).length, vc.length)
  assert.ok(!html.includes('LinkedIn Jobs'), 'general job boards stay on the Job sites page')
})
