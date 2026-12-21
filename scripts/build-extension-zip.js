// Builds apps/pomodoro-site-blocker.zip from extension/, for the ⬇ Download button on the focus page.
// Run after any change in extension/:  node scripts/build-extension-zip.js
// The zip is byte-for-byte the same on every run (fixed dates, sorted files, no compression), so
// test/site-blocker.test.js can rebuild it and fail when the committed copy is out of date.
'use strict'
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const SRC = path.join(ROOT, 'extension')
const OUT = path.join(ROOT, 'apps', 'pomodoro-site-blocker.zip')
const FOLDER = 'pomodoro-site-blocker/' // unzipping gives one folder, ready for Load unpacked

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function build() {
  const DOS_TIME = 0, DOS_DATE = (2026 - 1980) << 9 | 12 << 5 | 21 // 2026-12-21 00:00
  const local = [], central = []
  let offset = 0
  for (const name of fs.readdirSync(SRC).sort()) {
    const data = fs.readFileSync(path.join(SRC, name)), file = Buffer.from(FOLDER + name)
    const crc = crc32(data)
    const head = Buffer.alloc(30)
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(10, 4); head.writeUInt16LE(0x0800, 6) // UTF-8 names
    head.writeUInt16LE(0, 8); head.writeUInt16LE(DOS_TIME, 10); head.writeUInt16LE(DOS_DATE, 12)
    head.writeUInt32LE(crc, 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22)
    head.writeUInt16LE(file.length, 26); head.writeUInt16LE(0, 28)
    local.push(head, file, data)
    const dir = Buffer.alloc(46)
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(20, 4); dir.writeUInt16LE(10, 6); dir.writeUInt16LE(0x0800, 8)
    dir.writeUInt16LE(0, 10); dir.writeUInt16LE(DOS_TIME, 12); dir.writeUInt16LE(DOS_DATE, 14)
    dir.writeUInt32LE(crc, 16); dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(data.length, 24)
    dir.writeUInt16LE(file.length, 28); dir.writeUInt32LE(offset, 42)
    central.push(dir, file)
    offset += head.length + file.length + data.length
  }
  const dirBuf = Buffer.concat(central), end = Buffer.alloc(22)
  const count = central.length / 2
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10)
  end.writeUInt32LE(dirBuf.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, dirBuf, end])
}

if (require.main === module) {
  fs.writeFileSync(OUT, build())
  console.log('wrote ' + path.relative(ROOT, OUT))
}
module.exports = { build, OUT }
