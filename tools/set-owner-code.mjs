// Makes a random owner code, stores it on Cloudflare as the ADMIN_CODE secret,
// and saves it to OWNER-CODE.txt for you. The code is never printed.
// Run: node tools/set-owner-code.mjs        (add --new to replace an existing code)
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const file = new URL('../OWNER-CODE.txt', import.meta.url);
if (fs.existsSync(file) && !process.argv.includes('--new')) {
  console.log('OWNER-CODE.txt already exists. Run with --new to make a different code.');
  process.exit(1);
}
const code = 'OWNER-' + randomBytes(12).toString('hex').toUpperCase();
const child = spawn('npx wrangler secret put ADMIN_CODE', { shell: true, stdio: ['pipe', 'inherit', 'inherit'] });
child.stdin.end(code + '\n');
child.on('exit', (status) => {
  if (status !== 0) {
    console.log('Storing the code on Cloudflare failed, so nothing was saved. Try again.');
    process.exit(status || 1);
  }
  fs.writeFileSync(file, [
    'Your Gadwal owner code. It is your password: keep it secret.',
    '',
    code,
    '',
    'Sign in with it at https://gadwal.dot-wars-cloudflare.workers.dev',
    'Put it in a password manager or a safe note, then delete this file.',
    ''
  ].join('\r\n'));
  console.log('Done. Your owner code is saved in OWNER-CODE.txt in this folder (it was not shown here).');
});
