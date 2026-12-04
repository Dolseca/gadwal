// Draws Gadwal's Android launcher icons and splash screens (highlighter-yellow notebook tile, navy tick).
// Run: node tools/make-android-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const RES = new URL('../android/app/src/main/res/', import.meta.url);
const LIME = [0xe6, 0xf4, 0x5a], INK = [0x14, 0x22, 0x3d], PAPER = [0xf4, 0xf6, 0xfa];
const TICK = [[0.27, 0.53], [0.43, 0.69], [0.74, 0.33]];

function crc32(buf) {
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    let c = (crc ^ buf[n]) & 0xff;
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
function encode(w, h, px) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, t = clamp01(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}
function roundRectDist(px, py, x, y, w, h, r) { // < 0 inside
  const qx = Math.abs(px - (x + w / 2)) - (w / 2 - r), qy = Math.abs(py - (y + h / 2)) - (h / 2 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
const over = (dst, src, a) => { for (let i = 0; i < 3; i++) dst[i] = dst[i] * (1 - a) + src[i] * a; dst[3] = dst[3] + (1 - dst[3]) * a; };

// A tile: lime with notebook grid and the tick, inside box (bx,by,bs). shape: 'square' | 'circle' | 'none' (full bleed)
function drawTile(w, h, opts) {
  const { bx, by, bs, shape, bg, tickScale = 1 } = opts;
  const px = Buffer.alloc(w * h * 4);
  const cell = bs / 8, line = Math.max(1, bs / 192), half = bs * 0.058 * tickScale;
  const cx = bx + bs / 2, cy = by + bs / 2;
  const tick = TICK.map(([x, y]) => [cx + (x - 0.5) * bs * tickScale, cy + (y - 0.5) * bs * tickScale]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x + 0.5, Y = y + 0.5, c = bg ? [...bg, 1] : [0, 0, 0, 0];
    let a = 1;
    if (shape === 'square') a = clamp01(0.5 - roundRectDist(X, Y, bx, by, bs, bs, bs * 0.22));
    else if (shape === 'circle') a = clamp01(0.5 - (Math.hypot(X - cx, Y - cy) - bs / 2));
    if (a > 0) {
      const tile = [...LIME];
      const gx = (X - bx) % cell, gy = (Y - by) % cell;
      if (shape !== 'none' && (gx < line || gy < line)) for (let i = 0; i < 3; i++) tile[i] = tile[i] * 0.86 + INK[i] * 0.14;
      over(c, tile, a);
    }
    let d = Infinity;
    for (let i = 0; i < tick.length - 1; i++) d = Math.min(d, segDist(X, Y, tick[i][0], tick[i][1], tick[i + 1][0], tick[i + 1][1]));
    const ta = clamp01(half - d + 0.5) * (shape === 'none' ? 1 : a);
    if (ta > 0) over(c, INK, ta);
    const o = (y * w + x) * 4;
    px[o] = Math.round(c[0]); px[o + 1] = Math.round(c[1]); px[o + 2] = Math.round(c[2]); px[o + 3] = Math.round(c[3] * 255);
  }
  return encode(w, h, px);
}
function pngSize(file) { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }
const out = (rel, buf) => fs.writeFileSync(new URL(rel, RES), buf);

const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, k] of Object.entries(DENS)) {
  const s = Math.round(48 * k), f = Math.round(108 * k);
  out(`mipmap-${name}/ic_launcher.png`, drawTile(s, s, { bx: s * 0.04, by: s * 0.04, bs: s * 0.92, shape: 'square' }));
  out(`mipmap-${name}/ic_launcher_round.png`, drawTile(s, s, { bx: 0, by: 0, bs: s, shape: 'circle', tickScale: 0.86 }));
  // Adaptive icon foreground: transparent 108dp canvas, tick kept inside the 66dp safe zone.
  out(`mipmap-${name}/ic_launcher_foreground.png`, drawTile(f, f, { bx: 0, by: 0, bs: f, shape: 'none', tickScale: 0.6 }));
}
fs.writeFileSync(new URL('values/ic_launcher_background.xml', RES), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#E6F45A</color>\n</resources>\n');

// Splash screens: replace every splash.png at its own size.
const resDir = new URL('.', RES).pathname.replace(/^\/([A-Za-z]:)/, '$1');
let splashes = 0;
for (const dir of fs.readdirSync(resDir)) {
  const p = path.join(resDir, dir, 'splash.png');
  if (!fs.existsSync(p)) continue;
  const [w, h] = pngSize(p), bs = Math.round(Math.min(w, h) * 0.28);
  fs.writeFileSync(p, drawTile(w, h, { bx: Math.round((w - bs) / 2), by: Math.round((h - bs) / 2), bs, shape: 'square', bg: PAPER }));
  splashes++;
}
console.log('android icons written; splash screens:', splashes);
