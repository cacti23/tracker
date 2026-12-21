// Draws the site blocker's icons (extension/icon-16.png … icon-128.png): a 🍅 tomato with a white lock.
// No image library: each pixel is sampled 4×4 times against a few shapes, then written as a PNG with zlib.
// Run after changing the drawing:  node scripts/build-extension-icons.js  (then build-extension-zip.js)
'use strict'
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const RED = [229, 72, 77], GREEN = [48, 164, 108], WHITE = [255, 255, 255]

// The colour at a point (x, y in 0..1), or null for transparent. Later shapes sit on top.
function paint(x, y, size) {
  let c = null
  const inCircle = (cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r
  if (inCircle(0.5, 0.57, 0.41)) c = RED
  if (((x - 0.5) / 0.2) ** 2 + ((y - 0.17) / 0.075) ** 2 <= 1) c = GREEN // leaf
  if (x > 0.47 && x < 0.53 && y > 0.06 && y < 0.2) c = GREEN // stem
  if (size >= 32) {
    if (x > 0.35 && x < 0.65 && y > 0.53 && y < 0.77) c = WHITE // lock body
    const d = Math.hypot(x - 0.5, y - 0.53)
    if (y < 0.53 && d < 0.115 && d > 0.065) c = WHITE // shackle
    if (inCircle(0.5, 0.64, 0.035)) c = RED // keyhole
  }
  return c
}

function png(size) {
  const N = 4, rows = []
  for (let py = 0; py < size; py++) {
    const row = Buffer.alloc(1 + size * 4) // filter byte 0, then RGBA
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < N; sy++) for (let sx = 0; sx < N; sx++) {
        const c = paint((px + (sx + 0.5) / N) / size, (py + (sy + 0.5) / N) / size, size)
        if (c) { r += c[0]; g += c[1]; b += c[2]; a++ }
      }
      const o = 1 + px * 4
      if (a) { row[o] = Math.round(r / a); row[o + 1] = Math.round(g / a); row[o + 2] = Math.round(b / a) }
      row[o + 3] = Math.round(a / (N * N) * 255)
    }
    rows.push(row)
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32 ? zlib.crc32(body) : crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6 // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}
function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) { c ^= byte; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1 }
  return (c ^ 0xffffffff) >>> 0
}

const SIZES = [16, 32, 48, 128]
if (require.main === module) {
  for (const s of SIZES) fs.writeFileSync(path.join(__dirname, '..', 'extension', 'icon-' + s + '.png'), png(s))
  console.log('wrote extension/icon-{' + SIZES.join(',') + '}.png')
}
module.exports = { png, SIZES }
