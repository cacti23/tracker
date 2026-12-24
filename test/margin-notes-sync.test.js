'use strict'
// 🖍️ Margin Notes sync (Adi, 2026-12-24: "notes should be saved automatically without manual downloads
// or uploads"). The extension copies its notes into the tracker's synced key, and two copies of a page
// merge highlight by highlight: the newer edit wins, and a delete mark keeps a deleted highlight gone.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const vm = require('vm')

const ROOT = path.join(__dirname, '..')
const sb = { URL, console }
vm.createContext(sb)
vm.runInContext(fs.readFileSync(path.join(ROOT, 'margin-notes/src/common.js'), 'utf8'), sb)
const M = sb.Margin
const NOW = 1_800_000_000_000
const ann = (id, updated, extra) => ({ id, exact: 'text ' + id, prefix: '', suffix: '', start: id.charCodeAt(0), color: 'yellow', note: '', updated, ...extra })
const page = (anns, extra) => ({ url: 'https://x.test/a', title: 'A', anns, updated: Math.max(0, ...anns.map(a => a.updated)), ...extra })
const plain = v => JSON.parse(JSON.stringify(v))
// Values made inside the vm have its own Array and Object, so compare plain copies.
const eq = (a, b, msg) => assert.deepEqual(plain(a), plain(b), msg)

test('two copies keep every highlight, and the newer edit of the same one wins', () => {
  const a = page([ann('a', 1), ann('b', 5, { note: 'old' })])
  const b = page([ann('b', 9, { note: 'new' }), ann('c', 2)])
  const m = M.mergePage(a, b, NOW)
  eq(m.anns.map(x => x.id), ['a', 'b', 'c'])
  assert.equal(m.anns.find(x => x.id === 'b').note, 'new')
  assert.equal(M.canon(M.mergePage(b, a, NOW)), M.canon(m), 'the same result whichever side comes first')
})

test('a delete sticks against an older copy, and an undo after it brings the highlight back', () => {
  const here = page([ann('a', 1)])
  M.removeAnn(here, 'b')
  here.dead.b = NOW - 1000
  const there = page([ann('a', 1), ann('b', NOW - 5000)])
  eq(M.mergePage(here, there, NOW).anns.map(x => x.id), ['a'], 'the older copy cannot bring b back')
  const undone = page([ann('a', 1), ann('b', NOW - 500)])
  const m = M.mergePage(here, undone, NOW)
  eq(m.anns.map(x => x.id), ['a', 'b'])
  assert.equal(m.dead, undefined, 'the delete mark goes once the highlight is back')
})

test('removeAnn and reviveAnn keep the marks the sync needs', () => {
  const p = page([ann('a', 1)])
  M.removeAnn(p, 'a')
  eq(p.anns, [])
  assert.ok(p.dead.a > 0)
  assert.equal(M.isEmptyPage(p), false, 'a page that only remembers a delete is kept, so the delete reaches other devices')
  M.reviveAnn(p, ann('a', 1))
  assert.equal(p.anns.length, 1)
  assert.ok(p.anns[0].updated > 1)
  eq(plain(p.dead), {})
})

test('the page note follows its newest edit, and old delete marks are dropped after 90 days', () => {
  const a = page([ann('a', 1)], { pageNote: 'mine', pageNoteUpdated: 3, dead: { z: NOW - 91 * 864e5, y: NOW - 864e5 } })
  const b = page([ann('a', 1)], { pageNote: 'theirs', pageNoteUpdated: 7 })
  const m = M.mergePage(a, b, NOW)
  assert.equal(m.pageNote, 'theirs')
  eq(Object.keys(m.dead), ['y'])
})

test('one sync pass saves what is new here, sends what is new there, and settles', () => {
  const local = { 'https://x.test/a': page([ann('a', 1)]), 'https://x.test/b': page([ann('b', 2)], { url: 'https://x.test/b' }) }
  const cloud = { 'https://x.test/a': page([ann('a', 1), ann('c', 3)]) }
  const plan = M.syncPlan(local, cloud, NOW)
  eq(Object.keys(plan.save), ['https://x.test/a'], 'the other device\'s c comes here')
  eq(Object.keys(plan.cloud).sort(), ['https://x.test/a', 'https://x.test/b'], 'page b goes up')
  // Apply the plan, and the next pass finds nothing to do.
  const local2 = { ...local, ...plan.save }
  const again = M.syncPlan(local2, plain(plan.cloud), NOW)
  eq(plain(again.save), {})
  eq(again.remove, [])
  assert.equal(again.cloud, null)
})

test('a broken page in the tracker copy is replaced, never merged in', () => {
  const plan = M.syncPlan({ 'https://x.test/a': page([ann('a', 1)]) }, { 'https://x.test/a': { anns: 'oops' }, junk: 5 }, NOW)
  eq(Object.keys(plan.cloud), ['https://x.test/a'])
  eq(plain(plan.save), {})
})

test('the tracker syncs the notes key and merges it highlight by highlight', () => {
  const main = fs.readFileSync(path.join(ROOT, 'js/notebook/main.js'), 'utf8')
  assert.match(main, /'margin-notes-v1'\n\]/)
  assert.match(main, /'margin-notes-v1': 'id'/)
  assert.equal(M.SYNC_KEY, 'margin-notes-v1')
})
