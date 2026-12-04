// Creates the Android release signing key once (android-signing/), with random passwords that are never printed.
// Back up the whole android-signing folder: without it, updates can't be installed over the old app.
// Run: node tools/make-signing-key.mjs
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const dir = path.join(root, 'android-signing');
const props = path.join(dir, 'keystore.properties');
if (fs.existsSync(props)) { console.log('A signing key already exists in android-signing/. Not replacing it.'); process.exit(0); }
const jdk = fs.readdirSync(path.join(root, '.tools', 'jdk')).map((d) => path.join(root, '.tools', 'jdk', d)).find((d) => fs.existsSync(path.join(d, 'bin', 'keytool.exe')));
if (!jdk) { console.log('No JDK found in .tools/jdk'); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
const pass = randomBytes(18).toString('base64url');
execFileSync(path.join(jdk, 'bin', 'keytool.exe'), [
  '-genkeypair', '-keystore', path.join(dir, 'gadwal-release.jks'), '-alias', 'gadwal', '-keyalg', 'RSA', '-keysize', '2048',
  '-validity', '10000', '-storepass', pass, '-keypass', pass, '-dname', 'CN=Gadwal, O=Gadwal'
], { stdio: 'ignore' });
fs.writeFileSync(props, ['storeFile=gadwal-release.jks', 'keyAlias=gadwal', 'storePassword=' + pass, 'keyPassword=' + pass, ''].join('\n'));
console.log('Signing key created in android-signing/ (passwords saved there, not shown). Back this folder up.');
