// Rebuilds a stage's CURRENT FACTS (exam system, key dates, ministry news) on the live app now,
// instead of waiting for the scheduled run. Uses OWNER-CODE.txt; costs roughly $0.10-0.50 of API credit.
// Run: node tools/refresh-knowledge.mjs [g12|g11|g10] [--show]
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://gadwal.dot-wars-cloudflare.workers.dev';
const code = (fs.readFileSync(new URL('../OWNER-CODE.txt', import.meta.url), 'utf8').match(/OWNER-[0-9A-F]{24}/) || [])[0];
if (!code) { console.log('No owner code found in OWNER-CODE.txt'); process.exit(1); }
const stage = process.argv.find((a) => /^g1[012]$/.test(a)) || 'g12';
const headers = { authorization: 'Bearer ' + code, 'content-type': 'application/json' };

console.log('Looking up the latest facts for ' + stage + ' (this takes 1-3 minutes)...');
const t0 = Date.now();
const r = await fetch(BASE + '/api/admin/knowledge', { method: 'POST', headers, body: JSON.stringify({ stage }) });
const j = await r.json().catch(() => ({}));
console.log('HTTP ' + r.status + ' after ' + Math.round((Date.now() - t0) / 1000) + ' s:', JSON.stringify(j));
if (!r.ok) process.exit(1);
if (process.argv.includes('--show')) {
  const k = await (await fetch(BASE + '/api/knowledge?stage=' + stage, { headers })).json();
  console.log(JSON.stringify(k, null, 2));
}
