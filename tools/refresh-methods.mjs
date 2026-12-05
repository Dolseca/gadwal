// Rebuilds the study-methods guide (what works for Thanaweya Amma students, researched on the web)
// on the live app now. Uses OWNER-CODE.txt; costs roughly $0.50-1.50 of API credit.
// Run: node tools/refresh-methods.mjs [g12|g11|g10] [--show]
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://gadwal.dot-wars-cloudflare.workers.dev';
const code = (fs.readFileSync(new URL('../OWNER-CODE.txt', import.meta.url), 'utf8').match(/OWNER-[0-9A-F]{24}/) || [])[0];
if (!code) { console.log('No owner code found in OWNER-CODE.txt'); process.exit(1); }
const stage = process.argv.find((a) => /^g1[012]$/.test(a)) || 'g12';
const track = process.argv.find((a) => /^(science|math|literary|general)$/.test(a)) || 'science';
const headers = { authorization: 'Bearer ' + code, 'content-type': 'application/json' };

console.log('Researching study methods for ' + stage + ' (forums, top students, teachers, learning science; 3-6 minutes)...');
const t0 = Date.now();
const r = await fetch(BASE + '/api/admin/methods', { method: 'POST', headers, body: JSON.stringify({ stage }) });
const j = await r.json().catch(() => ({}));
console.log('HTTP ' + r.status + ' after ' + Math.round((Date.now() - t0) / 1000) + ' s:', JSON.stringify(j));
if (!r.ok) process.exit(1);
if (process.argv.includes('--show')) {
  const k = await (await fetch(BASE + '/api/methods?stage=' + stage, { headers })).json();
  console.log(JSON.stringify(k, null, 2));
}
