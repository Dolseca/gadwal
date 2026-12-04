// Draws Gadwal's icon (highlighter-yellow notebook square with a navy tick) as PNG and SVG.
// Run: node tools/make-icons.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';

const BG = [0xe6, 0xf4, 0x5a], INK = [0x14, 0x22, 0x3d];
const TICK = [[0.27, 0.53], [0.43, 0.69], [0.74, 0.33]];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const half = size * 0.058, cell = size / 8, line = Math.max(1, size / 192);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let [r, g, b] = BG;
      const gx = (x + 0.5) % cell, gy = (y + 0.5) % cell;
      if (gx < line || gy < line) { r = r * 0.86 + INK[0] * 0.14; g = g * 0.86 + INK[1] * 0.14; b = b * 0.86 + INK[2] * 0.14; }
      let d = Infinity;
      for (let i = 0; i < TICK.length - 1; i++) d = Math.min(d, segDist(x + 0.5, y + 0.5, TICK[i][0] * size, TICK[i][1] * size, TICK[i + 1][0] * size, TICK[i + 1][1] * size));
      const a = Math.max(0, Math.min(1, half - d + 0.5));
      r = r * (1 - a) + INK[0] * a; g = g * (1 - a) + INK[1] * a; b = b * (1 - a) + INK[2] * a;
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = Math.round(r); raw[o + 1] = Math.round(g); raw[o + 2] = Math.round(b); raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const out = new URL('../public/', import.meta.url);
for (const s of [180, 192, 512]) fs.writeFileSync(new URL('icon-' + s + '.png', out), png(s));
const lines = [];
for (let i = 1; i < 8; i++) lines.push(`<path d="M${i * 12} 0V96M0 ${i * 12}H96"/>`);
const pts = TICK.map(([x, y]) => (x * 96).toFixed(1) + ' ' + (y * 96).toFixed(1)).join(' L');
fs.writeFileSync(new URL('icon.svg', out), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="22" fill="#E6F45A"/><g stroke="#14223D" stroke-opacity=".14" stroke-width=".6">${lines.join('')}</g><path d="M${pts}" fill="none" stroke="#14223D" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`);
console.log('icons written');
