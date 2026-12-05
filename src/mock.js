// Stand-in AI for testing without an API key: set MOCK_AI=1 in .dev.vars.
// It never calls Claude and costs nothing; replies are clearly marked as test replies.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function mockExam(y, stage) {
  return {
    found: true, date: (y + 1) + (stage === 'g12' ? '-06-13' : '-01-10'), official: false, firstSubject: '',
    source: '', note_en: 'Test mode: a stand-in date.', note_ar: 'وضع التجربة: تاريخ تجريبي.', checked: new Date().toISOString().slice(0, 10)
  };
}

export function mockKnowledge(todayIso) {
  const at = (n) => new Date(Date.parse(todayIso + 'T00:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
  return {
    system: [
      { en: 'Test mode: each track has 5 subjects that count toward a 320-mark total.', ar: 'وضع التجربة: كل شعبة ليها ٥ مواد بتتحسب في المجموع من ٣٢٠.' },
      { en: 'Test mode: exams are half multiple choice and half essay.', ar: 'وضع التجربة: الامتحان نصه اختيار من متعدد ونصه مقالي.' }
    ],
    dates: [
      { date: at(10), en: 'Test mode: last day to register the exam form', ar: 'وضع التجربة: آخر يوم لتسجيل استمارة الامتحان', official: true },
      { date: at(-3), en: 'An old date that should be hidden', ar: 'تاريخ قديم لازم يختفي', official: true }
    ],
    news: [{ date: todayIso, en: 'Test mode: a stand-in news item.', ar: 'وضع التجربة: خبر تجريبي.', source: 'https://moe.gov.eg/' }],
    links: [{ en: 'Ministry of Education', ar: 'وزارة التربية والتعليم', url: 'https://moe.gov.eg/' }, { en: 'Bad link', ar: 'لينك غلط', url: 'javascript:alert(1)' }]
  };
}

export function mockCurriculum() {
  return { subjects: [
    { name_ar: 'فيزياء', name_en: 'Physics', counts: true, units: [{ title: 'الفصل الأول: التيار الكهربي وقانون أوم', lessons: ['شدة التيار', 'قانون أوم'] }, { title: 'الفصل الثاني: التأثير المغناطيسي للتيار', lessons: [] }, { title: 'الفصل الثالث: الحث الكهرومغناطيسي', lessons: [] }], removed: [], note: 'Test mode' },
    { name_ar: 'كيمياء', name_en: 'Chemistry', counts: true, units: [{ title: 'الباب الأول: العناصر الانتقالية', lessons: [] }, { title: 'الباب الثاني: التحليل الكيميائي', lessons: [] }], removed: [], note: '' }
  ], sources: ['https://moe.gov.eg/'] };
}

export async function mockStream(kind, params, send) {
  const facts = (params.system || []).some((b) => /CURRENT FACTS about/.test(b.text || ''));
  const interview = (params.system || []).some((b) => /GETTING-TO-KNOW-YOU/.test(b.text || ''));
  const curr = (params.system || []).some((b) => /CURRICULUM: the official/.test(b.text || ''));
  const arabic = /Egyptian Arabic/.test(JSON.stringify(params.system || '') + JSON.stringify(params.messages));
  let out;
  if (kind === 'chat') {
    const lastUser = params.messages.filter((m) => m.role === 'user').pop();
    const msg = typeof lastUser.content === 'string' ? lastUser.content : '';
    const actions = [];
    if (/physics|فيزي/i.test(msg)) actions.push({ type: 'add_lesson', subject: arabic ? 'فيزياء' : 'Physics', day: 'sat', start: '16:00', end: '18:00', travel: 30, where: '' });
    if (/chapter|topic|فصل/i.test(msg)) actions.push({ type: 'add_items', subject: arabic ? 'فيزياء' : 'Physics', items: arabic ? ['الفصل ٣: التأثير المغناطيسي', 'الفصل ٤: الحث'] : ['Ch.3 Magnetic effect', 'Ch.4 Induction'] });
    if (/remember|افتكر/i.test(msg)) actions.push({ type: 'remember', note: arabic ? 'بيركز أكتر الصبح (ملاحظة تجريبية)' : 'Focuses best in the morning (test note)' });
    if (/plan|خطة|خطتي/i.test(msg)) actions.push({ type: 'make_plan' });
    if (/wake|بصحى/i.test(msg)) actions.push({ type: 'set_profile', changes: [{ field: 'wakeNote', value: arabic ? 'حوالي ٩ الصبح' : 'around 9 am' }] }, { type: 'set_setting', key: 'morningReminder', value: '09:30' });
    if (/add a task|زوّد مهمة/i.test(msg)) actions.push({ type: 'add_task', date: new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10), taskType: 'study', subject: '', title: arabic ? 'مهمة تجريبية من المساعد' : 'Test task from the coach' });
    if (interview && /enough|كفاية/i.test(msg)) actions.push({ type: 'interview_done' }, { type: 'make_plan' });
    out = JSON.stringify({ reply: (arabic ? 'وضع التجربة: ده رد تجريبي مش المساعد الحقيقي. إنت كتبت: ' : 'Test mode: this is a stand-in reply, not the real coach. You wrote: ') + msg.slice(0, 80) + (facts ? ' [facts]' : '') + (interview ? ' [interview]' : '') + (curr ? ' [curriculum]' : ''), actions });
  } else if (kind === 'plan') {
    const data = params.messages[0].content;
    const days = [];
    for (const line of data.split('\n')) {
      if (!line.startsWith('{"date"')) continue;
      try {
        const d = JSON.parse(line);
        const tasks = [];
        for (let i = 0; i < Math.min(2, d.maxTasks || 0); i++) tasks.push({ type: 'study', subject: '', item: '', title: (arabic ? 'مهمة تجريبية ' : 'Test task ') + (i + 1) });
        days.push({ date: d.date, tasks });
      } catch {}
    }
    out = JSON.stringify({ summary: (arabic ? 'وضع التجربة: خطة تجريبية.' : 'Test mode: a stand-in plan.') + (facts ? ' [facts]' : ''), tips: [arabic ? 'حط مفتاح الـ API علشان خطة حقيقية.' : 'Add your API key to get a real plan.'], days });
  } else if (kind === 'insights') {
    out = JSON.stringify({ summary: (arabic ? 'وضع التجربة: ملخص تجريبي.' : 'Test mode: a stand-in summary.') + (facts ? ' [facts]' : ''), insights: [{ text: arabic ? 'وضع التجربة: بيخلّص أكتر بالليل' : 'Test mode: finishes more at night', kind: 'pattern', confidence: 'medium' }], adjust: { tasksPerDay: 3, taskSize: 'smaller', bestTime: arabic ? 'بالليل' : 'at night', hardestFirst: false, planNotes: [arabic ? 'ابدأ بحاجة سهلة' : 'start with something easy'] }, tip: arabic ? 'وضع التجربة: نصيحة.' : 'Test mode: a tip.' });
  } else if (kind === 'roadmap') {
    const data = params.messages[0].content, weeks = [];
    const ids = [...data.matchAll(/\[([a-z0-9]+)\]/g)].map((m) => m[1]);
    for (const line of data.split('\n')) {
      if (!line.startsWith('{"week"')) continue;
      try { const w = JSON.parse(line); weeks.push({ start: w.week, title: (arabic ? 'أسبوع تجريبي ' : 'Test week ') + (weeks.length + 1), revision: !!w.revision, items: ids.length ? [{ subject: '', item: ids[weeks.length % ids.length], what: arabic ? 'افهمه وحل' : 'learn and solve' }] : [], note: '' }); } catch {}
    }
    out = JSON.stringify({ summary: (arabic ? 'وضع التجربة: خطة تجريبية لحد الامتحان.' : 'Test mode: a stand-in roadmap.') + (facts ? ' [facts]' : ''), weeks });
  } else if (kind === 'study') {
    const n = params.messages.at(-1).content.filter((c) => c.type === 'image').length;
    out = 'Test mode: the real study helper is off, so this is a stand-in answer.' + (n ? ' I received ' + n + ' photo(s).' : '') + (facts ? ' [facts]' : '') + '\n\n1. Step one.\n2. Step two.';
  } else {
    out = 'Test mode tip: breathe slowly and wait ten minutes before deciding.';
  }
  for (let i = 0; i < out.length; i += 30) { await send({ t: 'd', d: out.slice(i, i + 30) }); await sleep(10); }
  await send({ t: 'done', text: out, stop: 'end_turn' });
}
