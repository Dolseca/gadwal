// Rebuilds a track's syllabus (units, lessons, removed parts) on the live app now, instead of waiting
// for the monthly scheduled run. Uses OWNER-CODE.txt; costs roughly $0.50-1.50 of API credit.
// Run: node tools/refresh-curriculum.mjs [g12|g11|g10] [science|math|literary|general] [--show]
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://gadwal.dot-wars-cloudflare.workers.dev';
const code = (fs.readFileSync(new URL('../OWNER-CODE.txt', import.meta.url), 'utf8').match(/OWNER-[0-9A-F]{24}/) || [])[0];
if (!code) { console.log('No owner code found in OWNER-CODE.txt'); process.exit(1); }
const stage = process.argv.find((a) => /^g1[012]$/.test(a)) || 'g12';
const track = process.argv.find((a) => /^(science|math|literary|general)$/.test(a)) || 'science';
const headers = { authorization: 'Bearer ' + code, 'content-type': 'application/json' };

console.log('Looking up the ' + stage + ' ' + track + ' syllabus (this takes 2-5 minutes)...');
const t0 = Date.now();
const r = await fetch(BASE + '/api/admin/curriculum', { method: 'POST', headers, body: JSON.stringify({ stage, track }) });
const j = await r.json().catch(() => ({}));
console.log('HTTP ' + r.status + ' after ' + Math.round((Date.now() - t0) / 1000) + ' s:', JSON.stringify(j));
if (!r.ok) process.exit(1);
if (process.argv.includes('--show')) {
  const k = await (await fetch(BASE + '/api/curriculum?stage=' + stage + '&track=' + track, { headers })).json();
  console.log(JSON.stringify(k, null, 2));
}
