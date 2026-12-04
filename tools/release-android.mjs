// Builds a new Android app version and publishes it as a GitHub release (like Lock In).
// Every installed app checks the latest release and offers the update.
// Run: node tools/release-android.mjs "What's new in this version"
// Needs: JDK in .tools/jdk, the Android SDK, android-signing/ and the GitHub CLI signed in.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const notes = process.argv.slice(2).join(' ').trim() || 'Improvements and fixes.';
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32', ...opts });

// 1. next version: 1.2 -> 1.3, versionCode + 1
const gradleFile = path.join(root, 'android/app/build.gradle');
let gradle = fs.readFileSync(gradleFile, 'utf8');
const code = Number(gradle.match(/versionCode (\d+)/)[1]) + 1;
const [maj, min] = gradle.match(/versionName "(\d+)\.(\d+)"/).slice(1).map(Number);
const name = maj + '.' + (min + 1);
gradle = gradle.replace(/versionCode \d+/, 'versionCode ' + code).replace(/versionName "[^"]+"/, 'versionName "' + name + '"');
fs.writeFileSync(gradleFile, gradle);
// the web app reads the installed version from the user agent
const capFile = path.join(root, 'capacitor.config.json');
const cap = JSON.parse(fs.readFileSync(capFile, 'utf8'));
cap.android.appendUserAgent = 'GadwalApp/' + name;
fs.writeFileSync(capFile, JSON.stringify(cap, null, 2) + '\n');
console.log('Building Gadwal ' + name + ' (versionCode ' + code + ')');

// 2. build and sign
run('npx', ['cap', 'sync', 'android']);
const jdk = fs.readdirSync(path.join(root, '.tools/jdk')).map((d) => path.join(root, '.tools/jdk', d)).find((d) => fs.existsSync(path.join(d, 'bin')));
const env = { ...process.env, JAVA_HOME: jdk };
run(process.platform === 'win32' ? 'gradlew.bat' : './gradlew', ['assembleRelease', '--quiet'], { cwd: path.join(root, 'android'), env });
const apk = path.join(root, 'android/app/build/outputs/apk/release/app-release.apk');
const out = path.join(root, 'android/app/build/Gadwal.apk');
fs.copyFileSync(apk, out);
fs.copyFileSync(apk, path.join(root, 'public/gadwal.apk'));

// 3. commit the version bump and publish the release
const gh = fs.existsSync(path.join(process.env.LOCALAPPDATA || '', 'gh-cli/bin/gh.exe')) ? path.join(process.env.LOCALAPPDATA, 'gh-cli/bin/gh.exe') : 'gh';
run('git', ['add', 'android/app/build.gradle', 'capacitor.config.json']);
run('git', ['commit', '-m', 'Android app ' + name + '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>']);
run('git', ['push']);
run(gh, ['release', 'create', 'v' + name, out, '--title', 'Gadwal ' + name, '--notes', notes]);
console.log('Released Gadwal ' + name + '. Run "npm.cmd run deploy" so the website serves it too.');
