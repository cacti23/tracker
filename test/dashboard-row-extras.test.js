'use strict'
// Dashboard practice rows: the 🎬 animation link shows beside ▶, and the row colour follows the
// grade you just threw (a ✗ from an earlier day used to keep a ~ row red).
process.env.TZ = 'Asia/Kolkata'

const test = require('node:test')
const assert = require('node:assert')
const { loadAppWithDom, evalIn } = require('./load-app')

function app() {
  const ctx = loadAppWithDom()
  return code => evalIn(ctx.sandbox, code)
}
const K = 'LC_351'
const plain = ev => ev(`_buildPracticeItem(['${K}', _questionForKey('${K}')], 0, true)`)
const graded = ev => ev(`_buildReviseItem(['${K}', _questionForKey('${K}')], 0, 'qp')`)

test('a saved animation shows as 🎬 on plain and Graded dashboard rows', () => {
  const ev = app()
  assert.doesNotMatch(plain(ev), /ps-anim-link/, 'nothing saved, no 🎬')
  ev(`setAnimation('${K}', 'https://claude.ai/artifact/abc123')`)
  for (const html of [plain(ev), graded(ev)]) {
    assert.ok(html.includes('href="https://claude.ai/artifact/abc123"'))
    assert.match(html, /ps-anim-link/)
    assert.match(html, /target="_blank" rel="noopener noreferrer"/)
  }
})

test('a tampered animation link never becomes an href on the row', () => {
  const ev = app()
  ev(`setAnimation('${K}', 'javascript:alert(1)')`)
  assert.doesNotMatch(plain(ev), /ps-anim-link|javascript:/)
})

test('✗ on an earlier day then ~ now tints the row amber, not red', () => {
  const ev = app()
  ev(`setCodeForced('${K}', true)`)            // left by a ✗ on an earlier day
  ev(`_qpDoneThisSession.add('${K}')`)
  ev(`gradeRevise('${K}', 'shaky')`)
  assert.ok(ev(`isCodeForced('${K}')`), '~ keeps the must-code flag; only a clean solve clears it')
  for (const html of [plain(ev), graded(ev)]) {
    assert.match(html, /ps-q-row ps-q-shaky/)
    assert.doesNotMatch(html, /ps-q-forgot/)
  }
})

test('✗ stays red, and an ungraded must-code row still reads red', () => {
  const ev = app()
  ev(`setCodeForced('${K}', true)`)
  assert.match(plain(ev), /ps-q-row ps-q-forgot/)
  ev(`_qpDoneThisSession.add('${K}')`)
  ev(`gradeRevise('${K}', 'forgot')`)
  assert.match(plain(ev), /ps-q-row ps-q-forgot/)
})
