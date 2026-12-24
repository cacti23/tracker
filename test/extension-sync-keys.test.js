'use strict'
// The tracker carries data for Adi's two Chrome extensions in its sync: the 🍅 site blocker's list
// (extension/ here) and 🖍️ Margin Notes' highlights and notes (the extension lives in the private
// repo cacti23/margin-notes; its tests check the other side). Both write these keys on the tracker's
// pages, and the tracker uploads them with the rest of the progress.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const main = fs.readFileSync(path.join(__dirname, '..', 'js', 'notebook', 'main.js'), 'utf8')

test('the site blocker list and Margin Notes sync with the notebook', () => {
  const keys = main.slice(main.indexOf('const BACKUP_KEYS'), main.indexOf(']', main.indexOf('const BACKUP_KEYS')))
  assert.match(keys, /'site-blocker-sites-v1'/)
  assert.match(keys, /'margin-notes-v1'/)
})

test('Margin Notes merges page by page and highlight by highlight (deepKeys by id)', () => {
  assert.match(main, /deepKeys: \{[^}]*'margin-notes-v1': 'id'/)
})

test('the Margin Notes extension code is not in this public repo', () => {
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'margin-notes')))
})
