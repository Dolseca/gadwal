// One real request to each AI part of the live app, signed in with OWNER-CODE.txt.
// Costs a few cents of API credit. Run: node test/live-check.mjs [chat|plan|study]...
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://gadwal.dot-wars-cloudflare.workers.dev';
const code = (fs.readFileSync(new URL('../OWNER-CODE.txt', import.meta.url), 'utf8').match(/OWNER-[0-9A-F]{24}/) || [])[0];
if (!code) { console.log('No owner code found in OWNER-CODE.txt'); process.exit(1); }

async function ask(path, body) {
  const t0 = Date.now();
  const r = await fetch(BASE + '/api/ai/' + path, { method: 'POST', headers: { authorization: 'Bearer ' + code, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) return { status: r.status, error: await r.text() };
  const lines = (await r.text()).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const done = lines.find((e) => e.t === 'done'), err = lines.find((e) => e.t === 'error');
  return { status: r.status, seconds: ((Date.now() - t0) / 1000).toFixed(1), pieces: lines.filter((e) => e.t === 'd').length, done, err };
}

const which = process.argv.slice(2).length ? process.argv.slice(2) : ['chat', 'plan', 'study'];
const today = new Date().toISOString().slice(0, 10);

if (which.includes('chat')) {
  const res = await ask('chat', {
    history: [],
    message: 'عندي درس فيزياء كل سبت من ٤ لـ ٦ العصر، وفاضلي الفصل التالت والرابع. وأنا بركز أكتر الصبح.',
    data: 'Today is ' + today + ', time 17:00. The app is set to Egyptian Arabic.\nSTUDENT DATA: {"profile":{"stage":"g12","track":"science","wake":"07:30","sleep":"23:30"},"lessons":[],"subjects":[],"habits":[],"events":[]}\nLAST 7 DAYS: {}\nTODAY\'S PLAN: empty\nWHAT YOU REMEMBER ABOUT THE STUDENT:\n(nothing yet)'
  });
  let parsed = null; try { parsed = JSON.parse(res.done.text); } catch {}
  console.log('CHAT', res.status, res.seconds + 's', 'pieces:', res.pieces, res.err ? 'ERROR ' + res.err.code : '');
  if (parsed) { console.log('  reply:', parsed.reply); console.log('  actions:', JSON.stringify(parsed.actions)); }
  else console.log('  raw:', res.done ? res.done.text.slice(0, 300) : res.error);
}

if (which.includes('plan')) {
  const data = [
    'STUDENT: {"stage":"g12","track":"science","examDate":"2027-06-15","wake":"07:30","sleep":"23:30","blockMinutes":50,"breakMinutes":10,"language":"English","notes":""}',
    'DATES:',
    '{"date":"' + today + '","day":"Today","free":[["09:00","15:30"],["18:40","23:00"]],"fixed":["16:00-18:00 lesson: Physics"],"studyCapMinutes":240}',
    'SUBJECTS (topics left, in order, as [id] title):',
    '- Physics (difficulty 3/3): [p1] Ch.3 Magnetic effect; [p2] Ch.4 Induction',
    '- Chemistry (difficulty 3/3): [c1] Ch.2 Chemical analysis',
    'PACE: 3 topics left; about 1 topics per week finishes them by 2027-05-25 (3 weeks before the exams).'
  ].join('\n');
  const res = await ask('plan', { data });
  let parsed = null; try { parsed = JSON.parse(res.done.text); } catch {}
  console.log('PLAN', res.status, res.seconds + 's', res.err ? 'ERROR ' + res.err.code : '');
  if (parsed) {
    console.log('  summary:', parsed.summary);
    for (const d of parsed.days) for (const b of d.blocks) console.log('  ', d.date, b.start + '-' + b.end, b.type, b.item || '-', b.title);
  } else console.log('  raw:', res.done ? res.done.text.slice(0, 300) : res.error);
}

if (which.includes('study')) {
  const res = await ask('study', { history: [], message: 'Explain Ohm\'s law in 3 short steps with one example.', images: [], data: 'SUBJECTS AND TOPICS LEFT:\n- Physics: Ch.2 Ohm\'s law' });
  console.log('STUDY', res.status, res.seconds + 's', res.err ? 'ERROR ' + res.err.code : '');
  console.log(res.done ? '  ' + res.done.text.replace(/\n/g, '\n  ') : '  ' + (res.error || ''));
}
