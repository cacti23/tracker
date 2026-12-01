'use strict'
// Adi, 2026-12-01: code in the System Design notes was plain grey and hard to read. Blocks get a
// language from their first line (sysdesign/code-highlight.js) and Prism colours them, under the
// production CSP. Pseudo-code and HTTP sketches stay plain.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { startServer, openBrowser, SKIP } = require('./prod-server')

test('SQL and other code blocks in the notes are coloured; sketches stay plain', { skip: SKIP }, async () => {
  const { server, base } = await startServer()
  const { browser, context } = await openBrowser()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(base + '/sysdesign/system-design.html')
    await page.waitForFunction(() => document.querySelector('pre.language-lua .token'), null, { timeout: 5000 })
    const r = await page.evaluate(() => {
      const find = t => [...document.querySelectorAll('.card pre')].find(p => p.textContent.includes(t))
      const tx = find('ON CONFLICT DO NOTHING')
      return {
        sqlLang: tx.className,
        sqlKeyword: [...tx.querySelectorAll('.token.keyword')].map(k => k.textContent).includes('UPDATE'),
        sqlComment: !!tx.querySelector('.token.comment'),
        textKept: tx.textContent.includes('like_count = like_count + 1'),
        sketch: find('GET  /events').className,
        sketchTokens: !!find('GET  /events').querySelector('.token'),
      }
    })
    assert.equal(r.sqlLang, 'language-sql', 'a BEGIN … COMMIT block is named SQL')
    assert.ok(r.sqlKeyword && r.sqlComment, 'its keywords and comments are coloured')
    assert.ok(r.textKept, 'the code text itself is unchanged')
    assert.equal(r.sketch, '', 'an HTTP sketch stays plain')
    assert.ok(!r.sketchTokens, 'and gets no colours')
    assert.deepEqual(errors, [], 'no script errors')
  } finally { await browser.close(); server.close() }
})
