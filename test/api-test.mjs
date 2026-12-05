// End-to-end check of the server against `npm run dev` with MOCK_AI=1 in .dev.vars.
// Run: npm test   (uses http://127.0.0.1:8787 and the ADMIN_CODE from .dev.vars)
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const vars = Object.fromEntries(fs.readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const ADMIN = vars.ADMIN_CODE;
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const call = (path, code, opts = {}) => fetch(BASE + '/api' + path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers: { authorization: 'Bearer ' + code, 'content-type': 'application/json' }, body: opts.raw ?? (opts.body ? JSON.stringify(opts.body) : undefined) });
async function stream(path, code, body) {
  const r = await call(path, code, { body });
  const text = await r.text();
  const events = text.split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { status: r.status, events, done: events.find((e) => e.t === 'done'), error: events.find((e) => e.t === 'error') };
}

const page = await fetch(BASE + '/');
const pageHtml = await page.text();
ok('app page is served', page.ok && pageHtml.includes('id="login-form"'));
// A single typo in the page's script blanks the whole app, so check it compiles.
let scriptOk = true, scriptErr = '';
try { new Function(pageHtml.slice(pageHtml.indexOf('<script>') + 8, pageHtml.lastIndexOf('</script>'))); } catch (e) { scriptOk = false; scriptErr = e.message; }
ok("the app's script has no syntax errors", scriptOk, scriptErr);
ok('wrong code is refused', (await call('/login', 'GDW-NOPE-NOPE-NOPE', { body: {} })).status === 401);
const reg = await (await call('/register', '', { body: {} })).json();
ok('opening the app makes an account with no code', /^DEV-[0-9A-F]{32}$/.test(reg.token || ''), reg);
const regMe = await (await call('/login', reg.token, { body: {} })).json();
ok('that new account works straight away', regMe.admin === false && regMe.limits && regMe.limits.chat > 0, regMe);
const ver = await (await fetch(BASE + '/api/version')).json();
ok('live version is readable without a code (for auto-update)', typeof ver.version === 'string' && ver.version.length > 0, ver);

const adminLogin = await (await call('/login', ADMIN, { body: {} })).json();
ok('owner signs in as admin in test mode', adminLogin.admin === true && adminLogin.ai === 'test', adminLogin);

const made = await (await call('/admin/users', ADMIN, { body: { name: 'Test friend' } })).json();
ok('owner creates an invite code', /^GDW-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(made.code || ''), made);
const FRIEND = made.code.toLowerCase().replace(/-/g, ' '); // codes work in any case, with spaces

const friendLogin = await (await call('/login', FRIEND, { body: {} })).json();
ok('friend signs in with the code', friendLogin.admin === false && friendLogin.name === 'Test friend', friendLogin);
ok('friend cannot use owner tools', (await call('/admin/users', FRIEND)).status === 403);

const core = { v: 1, profile: { name: 'Friend', lang: 'ar' }, lessons: [{ id: 'l1', subject: 'فيزياء', day: 6, start: '16:00', end: '18:00' }], subjects: [], habits: [], events: [] };
const put1 = await (await call('/docs/core', FRIEND, { method: 'PUT', raw: JSON.stringify(core) })).json();
const put2 = await (await call('/docs/core', FRIEND, { method: 'PUT', raw: JSON.stringify(core) })).json();
ok('saving bumps the version', put1.version >= 1 && put2.version === put1.version + 1, [put1, put2]);
const vers = await (await call('/versions', FRIEND)).json();
ok('versions list the saved doc', vers.versions.core === put2.version, vers);
const docs = await (await call('/docs?names=core,plan', FRIEND)).json();
ok('saved doc reads back intact (Arabic included)', docs.docs.core && docs.docs.core.body.lessons[0].subject === 'فيزياء', docs);
const adminDocs = await (await call('/docs?names=core', ADMIN)).json();
ok("owner cannot see a friend's data", !adminDocs.docs.core || adminDocs.docs.core.body.profile.name !== 'Friend', adminDocs);
ok('bad doc name is refused', (await call('/docs/secrets', FRIEND, { method: 'PUT', raw: '{}' })).status === 404);
ok('non-object doc is refused', (await call('/docs/core', FRIEND, { method: 'PUT', raw: '[1,2]' })).status === 400);
ok('huge doc is refused', (await call('/docs/core', FRIEND, { method: 'PUT', raw: JSON.stringify({ x: 'a'.repeat(310000) }) })).status === 413);

const chat = await stream('/ai/chat', FRIEND, { history: [{ role: 'assistant', content: 'hi' }, { role: 'user', content: 'earlier' }], message: 'I have physics on Saturday, make my plan', data: 'Today is Tuesday 2026-12-01.' });
const chatJson = chat.done && JSON.parse(chat.done.text);
ok('coach chat streams and ends with JSON actions', chat.status === 200 && chatJson && chatJson.actions.some((a) => a.type === 'add_lesson') && chatJson.actions.some((a) => a.type === 'make_plan'), chat);
ok('coach chat streamed pieces add up to the final text', chat.events.filter((e) => e.t === 'd').map((e) => e.d).join('') === (chat.done && chat.done.text));

const planData = 'STUDENT: {"language":"English"}\nDATES:\n{"date":"2026-12-01","day":"Tuesday","fixed":[],"maxTasks":3}\n{"date":"2026-12-02","day":"Wednesday","fixed":[],"maxTasks":0}';
const plan = await stream('/ai/plan', FRIEND, { data: planData });
const planJson = plan.done && JSON.parse(plan.done.text);
ok('plan streams a to-do list per date, with no times', planJson && planJson.days.length === 2 && planJson.days[0].tasks.length === 2 && !('start' in planJson.days[0].tasks[0]), plan);

const exam = await (await call('/exam-date?stage=g12&track=science', FRIEND)).json();
ok('first exam day is found for 3rd secondary', exam.found === true && /^\d{4}-\d{2}-\d{2}$/.test(exam.date), exam);
const exam2 = await (await call('/exam-date?stage=g12&track=science', FRIEND)).json();
ok('exam day is cached for everyone', exam2.date === exam.date);
ok('exam day needs a known stage', (await call('/exam-date?stage=uni', FRIEND)).status === 400);

const img = fs.readFileSync(new URL('../public/icon-192.png', import.meta.url)).toString('base64');
const study = await stream('/ai/study', FRIEND, { message: 'What is this?', images: [{ type: 'image/png', data: img }], data: 'SUBJECTS: none' });
ok('study help accepts a photo', study.done && /1 photo/.test(study.done.text), study);
const tip = await stream('/ai/tip', FRIEND, { habit: 'Scrolling', why: 'time', swap: 'push-ups', lang: 'en' });
ok('urge tip streams', !!tip.done, tip);
ok('empty chat message is refused', (await call('/ai/chat', FRIEND, { body: { message: '' } })).status === 400);

const me = await (await call('/login', FRIEND, { body: {} })).json();
ok('usage is counted per day', me.used.chat === 2 && me.used.plan === 1 && me.used.study === 1, me.used);
const list = await (await call('/admin/users', ADMIN)).json();
const row = list.users.find((u) => u.id === made.id);
ok('owner sees friend usage, not their data', row && row.used.chat === 2 && !('docs' in row), row);

// CURRENT FACTS: the stage's exam system, key dates and news, shared by everyone in the stage
ok('friend cannot rebuild the facts', (await call('/admin/knowledge', FRIEND, { body: { stage: 'g12' } })).status === 403);
ok('facts rebuild needs a known stage', (await call('/admin/knowledge', ADMIN, { body: { stage: 'uni' } })).status === 400);
const built = await (await call('/admin/knowledge', ADMIN, { body: { stage: 'g12' } })).json();
ok('owner rebuilds the facts now', built.ok === true && built.counts.system === 2 && built.counts.news === 1, built);
ok('past dates and non-https links are dropped when saved', built.counts.dates === 1 && built.counts.links === 1, built.counts);
const facts = await (await call('/knowledge?stage=g12', FRIEND)).json();
ok('everyone in the stage reads the facts', facts.found === true && facts.year && facts.system.length === 2 && facts.dates.every((d) => d.date >= facts.checked) && facts.links.every((l) => l.url.startsWith('https://')), facts);
ok('other stages have no facts until built', (await (await call('/knowledge?stage=uni', FRIEND)).json()).found === false);
const chatF = await stream('/ai/chat', FRIEND, { message: 'When do I register?', data: 'x', stage: 'g12' });
ok('coach gets the facts for the stage', chatF.done && JSON.parse(chatF.done.text).reply.includes('[facts]'), chatF.done);
const chatNo = await stream('/ai/chat', FRIEND, { message: 'hello', data: 'x', stage: 'uni' });
ok('no facts for a stage without them', chatNo.done && !JSON.parse(chatNo.done.text).reply.includes('[facts]'), chatNo.done);
const planF = await stream('/ai/plan', FRIEND, { data: planData, stage: 'g12' });
ok('planner gets the facts', planF.done && JSON.parse(planF.done.text).summary.includes('[facts]'), planF.done);
const studyF = await stream('/ai/study', FRIEND, { message: 'Exam format?', data: 'x', stage: 'g12' });
ok('study help gets the facts', studyF.done && studyF.done.text.includes('[facts]'), studyF.done);
// Friends: codes, requests, presence, proof photos
const A = (await (await call('/register', '', { body: {} })).json()).token;
const B = (await (await call('/register', '', { body: {} })).json()).token;
const C = (await (await call('/register', '', { body: {} })).json()).token;
const fa = await (await call('/friends', A)).json();
ok('everyone gets a 6-character friend code', /^[A-Z2-9]{6}$/.test(fa.code || '') && fa.friends.length === 0, fa);
ok('your own code is refused', (await call('/friends/add', A, { body: { code: fa.code } })).status === 400);
ok('a wrong code is refused', (await call('/friends/add', B, { body: { code: 'ZZZZZZ' } })).status === 404);
const req = await (await call('/friends/add', B, { body: { code: fa.code.toLowerCase() } })).json();
ok('adding a code sends a request', req.status === 'pending', req);
await call('/presence', B, { body: { name: 'Bee', state: 'online', stats: { done: 1, total: 3, streak: 4 } } });
const fa2 = await (await call('/friends', A)).json();
ok('the other side sees the request with a name', fa2.incoming.length === 1 && fa2.incoming[0].name === 'Bee', fa2);
const bId = fa2.incoming[0].id;
const fb0 = await (await call('/friends', B)).json();
ok('nothing is shared before they accept', fb0.friends.length === 0 && fb0.outgoing.length === 1, fb0);
await call('/friends/answer', A, { body: { id: bId, accept: true } });
await call('/presence', B, { body: { name: 'Bee', state: 'studying', detail: 'Physics: Ch.3', since: Date.now() - 600000, stats: { done: 2, total: 3, streak: 5, week: 9 } } });
const fa3 = await (await call('/friends', A)).json();
const bee = fa3.friends[0];
ok('friends see each other studying, with progress and streak', bee && bee.state === 'studying' && bee.detail === 'Physics: Ch.3' && bee.stats.streak === 5 && bee.stats.done === 2, fa3);
const proof = await (await call('/proofs', B, { body: { taskId: 't1', title: 'Physics: Ch.3 exercises', day: '2026-12-03', image: img.slice(0, 300000), lang: 'en' } })).json();
ok('a proof photo is saved and checked', /^p[a-f0-9]{16}$/.test(proof.id || '') && proof.ok === true, proof);
const fa4 = await (await call('/friends', A)).json();
ok('friends see the proof in the list', fa4.friends[0].proofs.length === 1 && fa4.friends[0].proofs[0].ok === true, fa4.friends[0]);
const pimg = await call('/proofs/' + proof.id, A);
ok('a friend can open the photo', pimg.status === 200 && pimg.headers.get('content-type') === 'image/jpeg');
ok('a stranger cannot open the photo', (await call('/proofs/' + proof.id, C)).status === 404);
ok('a bad photo is refused', (await call('/proofs', B, { body: { title: 'x', image: '<svg>' } })).status === 400);
const pb = await (await call('/proofs', B, { body: { taskId: 't2', title: 'Extra', day: '2026-12-03', image: img.slice(0, 300000), lang: 'en' } })).json();
await call('/proofs/clear', B, { body: {} });
ok('a full reset deletes your proof photos', (await call('/proofs/' + pb.id, B)).status === 404 && (await call('/proofs/' + proof.id, B)).status === 404);
await call('/presence', B, { body: { name: 'Bee', state: 'online', shared: false, stats: {} } });
const fa5 = await (await call('/friends', A)).json();
ok('hiding your status hides it from friends', fa5.friends[0].hidden === true && !fa5.friends[0].stats && fa5.friends[0].proofs.length === 0, fa5.friends[0]);
await call('/friends/remove', A, { body: { id: bId } });
ok('removing a friend works both ways', (await (await call('/friends', B)).json()).friends.length === 0);
const iv = await stream('/ai/chat', A, { message: 'I go to school sun to wed', data: 'x', mode: 'interview' });
ok('the getting-to-know-you interview has its own rules', iv.done && JSON.parse(iv.done.text).reply.includes('[interview]'), iv.done);
const ivEnd = await stream('/ai/chat', A, { message: "that's enough", data: 'x', mode: 'interview' });
ok('the interview can finish and plan', ivEnd.done && JSON.parse(ivEnd.done.text).actions.some((a) => a.type === 'interview_done'), ivEnd.done);
const addT = await stream('/ai/chat', A, { message: 'please add a task', data: 'x' });
ok('the coach can add a to-do directly', addT.done && JSON.parse(addT.done.text).actions.some((a) => a.type === 'add_task' && a.title), addT.done);

// Study groups with a chat
const g = await (await call('/groups', A, { body: { name: 'Physics squad' } })).json();
ok('anyone can make a study group with a join code', /^g[a-f0-9]{16}$/.test(g.id || '') && /^[A-Z2-9]{6}$/.test(g.code || ''), g);
const j = await (await call('/groups/join', B, { body: { code: g.code.toLowerCase() } })).json();
ok('a friend joins with the code', j.id === g.id, j);
ok('a wrong group code is refused', (await call('/groups/join', C, { body: { code: 'ZZZZZZ' } })).status === 404);
await call('/groups/' + g.id + '/msgs', A, { body: { text: 'Who is studying tonight?', name: 'Ay' } });
await call('/presence', B, { body: { name: 'Bee', state: 'studying', detail: 'Chemistry: Ch.1', since: Date.now(), stats: { done: 0, total: 2, streak: 1 } } });
const gm = await (await call('/groups/' + g.id + '/msgs?members=1', B)).json();
ok('the group chat has messages and automatic "started studying" lines', gm.msgs.some((x) => x.kind === 'text' && x.text === 'Who is studying tonight?') && gm.msgs.some((x) => x.kind === 'study' && x.text === 'Chemistry: Ch.1'), gm.msgs);
ok('the chat shows who is studying now', gm.members.length === 2 && gm.members.some((x) => x.state === 'studying'), gm.members);
const lastId = gm.msgs[gm.msgs.length - 1].id;
await call('/groups/' + g.id + '/msgs', B, { body: { text: 'me!' } });
const gm2 = await (await call('/groups/' + g.id + '/msgs?after=' + lastId, A)).json();
ok('polling gets only new messages', gm2.msgs.length === 1 && gm2.msgs[0].text === 'me!' && gm2.msgs[0].me === false, gm2);
ok('outsiders cannot read the group', (await call('/groups/' + g.id + '/msgs', C)).status === 404);
const gl = await (await call('/groups', A)).json();
ok('the group list shows members and the last message', gl.groups.length === 1 && gl.groups[0].members.length === 2 && gl.groups[0].last.text === 'me!', gl);
const media = await (await call('/groups/' + g.id + '/media', B, { body: { type: 'photo', mime: 'image/jpeg', data: img.slice(0, 300000), caption: 'my notes' } })).json();
const voice = await (await call('/groups/' + g.id + '/media', A, { body: { type: 'voice', mime: 'audio/webm', data: img.slice(0, 200000), secs: 7 } })).json();
ok('photos and voice notes can be sent to a group', /^m[a-f0-9]{16}$/.test(media.media || '') && /^m[a-f0-9]{16}$/.test(voice.media || ''), [media, voice]);
const gm3 = await (await call('/groups/' + g.id + '/msgs?after=' + gm2.msgs[0].id, A)).json();
ok('they show up in the chat', gm3.msgs.some((x) => x.kind === 'photo' && x.ref === media.media && x.text === 'my notes') && gm3.msgs.some((x) => x.kind === 'voice' && x.text === '7'), gm3.msgs);
const vget = await call('/media/' + voice.media, B);
ok('members can play the voice note', vget.status === 200 && vget.headers.get('content-type') === 'audio/webm');
ok('outsiders cannot open group media', (await call('/media/' + media.media, C)).status === 404);
ok('wrong media types are refused', (await call('/groups/' + g.id + '/media', A, { body: { type: 'voice', mime: 'text/html', data: img.slice(0, 2000) } })).status === 400);
await call('/groups/' + g.id + '/leave', B, { body: {} });
ok('leaving a group works', (await (await call('/groups', B)).json()).groups.length === 0);

// Two devices saving the same document: the second one is told to merge instead of overwriting
const put = (tok, body, base) => fetch(BASE + '/api/docs/memory', { method: 'PUT', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json', 'x-base-version': String(base) }, body: JSON.stringify(body) });
const v1 = await (await put(C, { notes: [{ id: 'n1', t: 'one' }] }, 0)).json();
const v2 = await (await put(C, { notes: [{ id: 'n1', t: 'one' }, { id: 'n2', t: 'two' }] }, v1.version)).json();
const clash = await put(C, { notes: [{ id: 'n3', t: 'three' }] }, v1.version);
const cj = await clash.json();
ok('a stale save gets the newer copy back to merge', clash.status === 409 && cj.version === v2.version && cj.body.notes.length === 2, cj);

// The coach can change settings
const setT = await stream('/ai/chat', A, { message: 'I wake up at 9', data: 'x' });
const setA = setT.done && JSON.parse(setT.done.text).actions;
ok('the coach can change settings and your wake-up time', setA && setA.some((a) => a.type === 'set_setting' && a.key === 'morningReminder') && setA.some((a) => a.type === 'set_profile'), setA);

// This year's syllabus per track
ok('a syllabus needs a known stage and track', (await call('/admin/curriculum', ADMIN, { body: { stage: 'g12', track: 'nope' } })).status === 400);
const cb = await (await call('/admin/curriculum', ADMIN, { body: { stage: 'g12', track: 'science' } })).json();
ok('the owner can build a track syllabus', cb.ok === true && cb.subjects.length === 2, cb);
const cur = await (await call('/curriculum?stage=g12&track=science', A)).json();
ok('students read their track syllabus', cur.found === true && cur.subjects[0].units.length === 3 && cur.track === 'science', cur);
const cc = await stream('/ai/chat', A, { message: 'I finished physics chapter 1', data: 'x', stage: 'g12', track: 'science' });
ok('the coach gets the syllabus for the track', cc.done && JSON.parse(cc.done.text).reply.includes('[curriculum]'), cc.done);
const cn = await stream('/ai/chat', A, { message: 'hi', data: 'x', stage: 'uni', track: 'science' });
ok('no syllabus is sent for a stage without one', cn.done && !JSON.parse(cn.done.text).reply.includes('[curriculum]'), cn.done);

// Roadmap to the exams, and the Android update check (GitHub's latest release)
const rmData = 'STUDENT: {"language":"English"}\nREVISION_START: 2027-05-29\nWEEKS:\n{"week":"2026-12-05","revision":false,"notes":[]}\n{"week":"2026-12-12","revision":false,"notes":[]}\nSUBJECTS:\n- Physics: [abc123] Ch.4; [def456] Ch.5';
const rm = await stream('/ai/roadmap', A, { data: rmData, stage: 'g12', track: 'science' });
const rmJson = rm.done && JSON.parse(rm.done.text);
ok('the roadmap places units in every week', rmJson && rmJson.weeks.length === 2 && rmJson.weeks[0].items[0].item === 'abc123' && rmJson.summary.includes('[facts]'), rm.done || rm.error);
const latest = await (await fetch(BASE + '/api/app-latest')).json();
ok('the app can read the newest release from GitHub', /^\d+(\.\d+)+$/.test(latest.version || '') && /^https:\/\/github\.com\/Dolseca\/gadwal\//.test(latest.url || ''), latest);

// Study-methods library (forums + learning science) and learning the student
const mb = await (await call('/admin/methods', ADMIN, { body: { stage: 'g12' } })).json();
ok('the owner can build the study-methods guide', mb.ok === true && mb.sections.length >= 3, mb);
const mg = await (await call('/methods?stage=g12', A)).json();
ok('students read the study-methods guide', mg.found === true && mg.sections[0].points.length > 0, mg);
const ins = await stream('/ai/insights', A, { data: 'STUDENT: {"language":"English"}\nHISTORY:\n{"date":"2026-12-01","tasks":["study|Physics|done|22h"]}', stage: 'g12', track: 'science' });
const insJ = ins.done && JSON.parse(ins.done.text);
ok('Gadwal learns from the student history', insJ && insJ.insights.length > 0 && insJ.adjust && typeof insJ.adjust.tasksPerDay === 'number' && insJ.summary.includes('[facts]'), ins.done || ins.error);

const cron = await fetch(BASE + '/__scheduled?cron=23+*/3+*+*+*').catch(() => null);
ok('the scheduled refresh runs (needs wrangler dev --test-scheduled)', cron && cron.ok, cron && cron.status);

ok('owner removes the friend', (await call('/admin/users/' + made.id, ADMIN, { method: 'DELETE' })).ok);
ok("removed friend's code stops working", (await call('/login', FRIEND, { body: {} })).status === 401);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
