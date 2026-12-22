const TOKEN = document.querySelector('meta[name=mogulmoulder-token]').content;
const app = document.getElementById('app');
let S = null;
let page = 'today';
let step = 0;
let filter = { status: '', q: '' };
const open = new Set();
let busy = '';

// All text goes in as text nodes, so nothing from a job posting can run as code.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  el.append(...children.flat(9).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  return el;
}
const link = (url) => (/^https?:\/\//.test(url) ? url : '#');
const btn = (label, onclick, props = {}) => h('button', { type: 'button', class: `btn ${props.pri ? 'pri' : ''} ${props.sm ? 'sm' : ''}`, onclick, disabled: Boolean(busy) || props.disabled }, label);

let toastTimer;
function toast(message) {
  const t = document.getElementById('toast');
  t.textContent = message;
  t.className = 'on';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, Math.max(4000, message.length * 70));
}
async function call(name, input = {}, { working = '', done = '' } = {}) {
  if (working) { busy = working; render(); }
  try {
    const r = await fetch(`/api/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-mogulmoulder-token': TOKEN }, body: JSON.stringify(input) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error);
    S = data.state;
    const message = data.result?.message || done;
    if (message) toast(message);
    return data.result ?? true;
  } catch (error) { toast(error.message === 'Failed to fetch' ? 'MogulMoulder is not running. Start it again with npm start.' : error.message); return null; } finally { busy = ''; render(); }
}
async function load() {
  const r = await fetch('/api/state', { headers: { 'x-mogulmoulder-token': TOKEN } });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error);
  S = data;
}

const LABEL = { found: 'Found', questions: 'Question for you', review: 'Ready for review', manual: 'Needs you', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', low: 'Poor match', closed: 'Closed', skipped: 'Skipped' };
const TONE = { review: 'good', offer: 'good', interview: 'good', questions: 'warn', manual: 'warn', rejected: 'bad' };
const date = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

/* Forms: fields keep what was typed because values are read only on save. */
function field(name, label, value = '', { hint, type = 'text', full, area, options, ...rest } = {}) {
  const input = options
    ? h('select', { name }, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)))
    : h(area ? 'textarea' : 'input', { name, value, ...(area ? { class: area === 'tall' ? 'tall' : '' } : { type }), ...rest });
  return h('label', { class: full || area ? 'full' : '' }, label, hint && h('small', {}, hint), input);
}
const values = (form) => Object.fromEntries([...form.querySelectorAll('[name]')].map((i) => [i.name, i.value]));
const commas = (v) => String(v).split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

/* Job card */
function levelPicker(name, current) {
  return h('div', { class: 'pick', role: 'group', 'aria-label': `Do you have ${name}?` }, [['yes', 'I have it'], ['learning', 'Learning'], ['no', 'No']].map(([level, label]) =>
    h('button', { type: 'button', 'aria-pressed': String(current === level), onclick: () => call('setSkill', { name, level }) }, label)));
}
function jobCard(j) {
  const card = h('details', { class: 'job', open: open.has(j.id), ontoggle: (e) => { if (e.target !== card) return; if (card.open) { open.add(j.id); if (!card.dataset.full) { card.dataset.full = '1'; card.append(jobBody(j)); } } else open.delete(j.id); } },
    h('summary', {},
      h('div', { class: 'score' }, j.fit ? String(j.fit.score) : '-', h('small', {}, 'match')),
      h('div', {}, h('div', { class: 't' }, j.title || j.url), h('div', { class: 'm' }, [j.company, j.location, j.appliedAt && `applied ${date(j.appliedAt)}`, j.emailedAt && `emailed ${date(j.emailedAt)}`].filter(Boolean).join(' · '))),
      h('span', { class: `tag ${TONE[j.status] || ''}` }, LABEL[j.status])));
  if (open.has(j.id)) { card.dataset.full = '1'; card.append(jobBody(j)); }
  return card;
}
function jobBody(j) {
  const f = j.fit;
  const mark = { confirmed: '✓', learning: '~ learning:', denied: '✕', unknown: '?' };
  const body = h('div', { class: 'body' });
  const add = (...x) => body.append(...x.flat().filter(Boolean));
  if (j.reason) add(h('div', { class: 'box warn' }, j.reason));
  if (f) {
    add(h('p', {}, f.summary));
    const facts = [f.hours && `Hours: ${f.hours}`, f.pay && `Pay: ${f.pay}`, f.deadline && `Deadline: ${f.deadline}`].filter(Boolean).join(' · ');
    if (facts) add(h('p', { class: 'hint' }, facts));
    if (f.reasons.length || f.concerns.length) {
      add(h('div', { class: 'cols' },
        f.reasons.length > 0 && h('div', {}, h('strong', {}, 'Why it fits'), h('ul', {}, f.reasons.map((r) => h('li', {}, r)))),
        f.concerns.length > 0 && h('div', {}, h('strong', {}, 'What to know'), h('ul', {}, f.concerns.map((r) => h('li', {}, r))))));
    }
    add(h('div', { class: 'skills' }, f.skills.map((k) => h('span', { class: `tag ${k.status === 'confirmed' ? 'good' : k.required && k.status !== 'learning' ? 'warn' : ''}` }, `${mark[k.status]} ${k.name}${k.required ? '' : ' (optional)'}`))));
  }
  if (j.status === 'questions') {
    add(h('div', { class: 'box' }, h('strong', {}, j.open.length ? 'Do you have these skills?' : 'All answered.'),
      j.open.map((name) => h('div', { class: 'ask' }, h('div', {}, name), levelPicker(name))),
      !j.open.length && h('div', { class: 'acts' }, btn('Continue with this job', () => call('retryJob', { id: j.id }, { working: 'Preparing the application' }), { pri: true }))));
  }
  if (j.needsText) {
    const area = h('textarea', { 'aria-label': 'Job posting text' });
    add(h('div', {}, area, h('div', { class: 'acts' }, btn('Use this text', () => call('retryJob', { id: j.id, text: area.value }, { working: 'Reading the job' }), { pri: true }))));
  }
  if (j.problems?.length) {
    add(h('div', { class: 'box bad' }, h('strong', {}, 'The fact check stopped this CV'), h('ul', {}, j.problems.map((p) => h('li', {}, p))),
      h('p', { class: 'hint' }, 'If a point is true, add it to your master CV or skills. Then make the CV again.')));
  }
  if (j.email) {
    const editor = h('div', { class: 'form' },
      field('to', 'Send to', j.contact?.email || '', { type: 'email', hint: j.contact ? [j.contact.name, j.contact.title, `from ${j.contact.source}`].filter(Boolean).join(', ') : j.contactNote }),
      field('domain', 'Company website', j.domain || '', { hint: 'Used to find a hiring contact' }),
      field('subject', 'Email subject', j.email.subject, { full: true }),
      field('body', 'Email text', j.email.body, { area: true, rows: 9 }),
      field('letter', 'Cover letter', j.coverLetter, { area: true, rows: 9, hint: 'Copy this into the application form if it asks for one' }));
    const saveEdits = () => {
      const v = values(editor);
      const contact = v.to === (j.contact?.email || '') ? undefined : { email: v.to };
      return call('editJob', { id: j.id, email: { subject: v.subject, body: v.body }, coverLetter: v.letter, domain: v.domain, ...(contact ? { contact } : {}) });
    };
    add(editor, h('div', { class: 'acts' },
      btn('Save changes', async () => { if (await saveEdits()) toast('Saved.'); }),
      !j.emailedAt && btn('Find a contact', async () => { if (await saveEdits()) call('findContact', { id: j.id }, { working: 'Looking for a contact' }); })));
    if (j.blockers.length) add(h('p', { class: 'hint' }, j.blockers.join(' ')));
    const smtp = S.settings.mail.mode === 'smtp';
    add(h('div', { class: 'acts' },
      j.pdf && h('a', { class: 'btn', href: `/file/pdf/${j.id}?t=${TOKEN}`, target: '_blank', rel: 'noopener' }, 'Read the CV'),
      !j.emailedAt && !['rejected', 'closed'].includes(j.status) && btn(smtp ? 'Approve and send email' : 'Approve and make email draft', async () => {
        const saved = await saveEdits();
        const now = S.jobs.find((x) => x.id === j.id);
        if (!saved) return;
        if (!now.contact) return toast('Add an email address first.');
        if (smtp && !confirm(`Send this email with your CV to ${now.contact.email}?`)) return;
        call('approveEmail', { id: j.id }, { working: smtp ? 'Sending' : 'Making the draft' });
      }, { pri: true, disabled: j.blockers.length > 0 }),
      j.draft && !j.emailedAt && h('a', { class: 'btn', href: `/file/draft/${j.id}?t=${TOKEN}` }, 'Download draft')));
  }
  const set = (status, label) => btn(label, () => call('setStatus', { id: j.id, status }, { done: `Moved to ${LABEL[status]}.` }), { sm: true });
  add(h('div', { class: 'acts' },
    h('a', { class: 'btn sm', href: link(j.url), target: '_blank', rel: 'noopener noreferrer' }, 'Open the posting'),
    ['found', 'manual', 'review', 'questions', 'low'].includes(j.status) && [set('applied', 'I applied'), set('skipped', 'Skip')],
    ['applied', 'interview'].includes(j.status) && [j.status === 'applied' && set('interview', 'Interview'), set('offer', 'Offer'), set('rejected', 'Rejected')],
    ['skipped', 'closed'].includes(j.status) && set('found', 'Bring back'),
    j.status === 'low' && btn('Prepare it anyway', () => call('prepareAnyway', { id: j.id }, { working: 'Preparing the application' }), { sm: true }),
    ((j.status === 'manual' && !j.fit?.aiRule) || j.status === 'review' || j.status === 'found') && btn(j.status === 'review' ? 'Make the CV again' : 'Try again', () => call('retryJob', { id: j.id }, { working: 'Preparing the application' }), { sm: true })));
  return body;
}

/* Pages */
const by = (...s) => S.jobs.filter((j) => s.includes(j.status)).sort((a, b) => (b.fit?.score ?? -1) - (a.fit?.score ?? -1));
const group = (title, sub, jobs, empty) => h('section', {}, h('h2', {}, title), h('p', { class: 'sub' }, sub), jobs.length ? jobs.map(jobCard) : h('p', { class: 'empty', style: 'margin-top:12px' }, empty));
function today() {
  const n = (...s) => by(...s).length;
  const go = (status) => () => { filter = { status, q: '' }; page = 'jobs'; render(); };
  const review = by('review');
  const questions = by('questions');
  const manual = by('manual');
  return [
    h('div', { class: 'kpis' }, [['review', 'ready for review'], ['questions', 'questions for you'], ['applied', 'applied'], ['interview', 'interviews'], ['offer', 'offers']].map(([s, label]) => h('button', { type: 'button', onclick: go(s) }, h('b', {}, String(n(s))), h('span', {}, label)))),
    S.lastRun?.error && h('div', { class: 'box bad', style: 'margin-bottom:32px' }, `The last run had a problem: ${S.lastRun.error}`),
    group('Ready for your review', 'Read the CV and the email. No email goes out until you approve it.', review, 'Nothing is waiting. Press "Find jobs" to search.'),
    questions.length > 0 && group('Questions for you', 'These jobs ask for skills that are not on your list. No CV is made until you answer.', questions, ''),
    manual.length > 0 && group('Needs you', 'These could not be finished automatically, or the employer wants no AI.', manual, ''),
    h('section', { class: 'log' }, h('h3', {}, 'What happened'), S.log.length ? h('ul', { class: 'list' }, S.log.slice(-6).reverse().map((l) => h('li', {}, l.text, h('span', {}, date(l.at))))) : h('p', { class: 'sub' }, 'Nothing yet.')),
  ];
}
function jobs() {
  const results = h('div');
  const draw = () => {
    const q = filter.q.toLowerCase();
    const list = S.jobs.filter((j) => (!filter.status || j.status === filter.status) && `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(q)).sort((a, b) => b.foundAt.localeCompare(a.foundAt));
    results.replaceChildren(...(list.length ? list.slice(0, 200).map(jobCard) : [h('p', { class: 'empty', style: 'margin-top:12px' }, 'No jobs here.')]), ...(list.length > 200 ? [h('p', { class: 'sub' }, `Showing 200 of ${list.length}. Search to narrow the list.`)] : []));
  };
  const url = h('input', { type: 'url', placeholder: 'https://', 'aria-label': 'Link to a job posting', style: 'flex:1 1 280px;width:auto;margin:0' });
  draw();
  return [
    h('div', { class: 'head' }, h('h2', {}, 'All jobs'), h('div', { class: 'filters' },
      h('input', { type: 'search', placeholder: 'Search title or company', 'aria-label': 'Search jobs', value: filter.q, oninput: (e) => { filter.q = e.target.value; draw(); } }),
      h('select', { 'aria-label': 'Status', onchange: (e) => { filter.status = e.target.value; draw(); } }, h('option', { value: '' }, 'Every status'), S.statuses.map((s) => h('option', { value: s, selected: filter.status === s }, `${LABEL[s]} (${by(s).length})`))))),
    h('form', { class: 'acts', onsubmit: (e) => { e.preventDefault(); if (url.value) call('addJob', { url: url.value }, { working: 'Reading the job', done: 'Job added.' }); } }, url, h('button', { class: 'btn', disabled: Boolean(busy) }, 'Add this job')),
    results,
  ];
}

/* Setup steps, also used as the Profile and Settings pages */
const ABOUT = () => ({
  title: 'About you', sub: 'These details go on your CV. They are stored on this computer.',
  body: () => { const p = S.profile; return h('div', { class: 'form' },
    field('name', 'Full name', p.name, { autocomplete: 'name' }), field('email', 'Email', p.email, { type: 'email', autocomplete: 'email' }),
    field('phone', 'Phone', p.phone, { type: 'tel' }), field('city', 'City', p.city), field('country', 'Country', p.country),
    field('languages', 'Languages and levels', p.languages, { placeholder: 'English C1, German B1' }),
    field('linkedin', 'LinkedIn', p.linkedin), field('github', 'GitHub', p.github), field('website', 'Website', p.website),
    field('workPermit', 'Work permit', p.workPermit, { hint: 'For example: citizen, student permit' }),
    field('sponsorship', 'Do you need visa sponsorship?', p.sponsorship || '', { options: [['', 'Choose'], ['no', 'No'], ['yes', 'Yes'], ['later', 'Not now, but later']] }),
    field('startDate', 'When can you start?', p.startDate), field('salary', 'Pay you want', p.salary, { hint: 'With the currency, for example 45000 EUR' })); },
  save: (v) => call('saveProfile', { ...v, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
});
const AI = () => ({
  title: 'Connect an AI', sub: 'The AI reads your resumes and the job postings. You choose which one gets them.',
  body: () => { const a = S.settings.ai; return h('div', { class: 'form' },
    field('provider', 'AI', a.provider, { full: true, options: [['', 'Choose'], ...Object.entries(S.providers).map(([k, v]) => [k, v.label])] }),
    field('model', 'Model', a.model, { hint: `Empty uses ${S.providers.anthropic.model} for the Claude API. OpenAI-compatible services need a name.` }),
    field('baseUrl', 'Address', a.baseUrl, { hint: 'Only for OpenAI-compatible. Ollama: http://localhost:11434/v1' }),
    field('anthropicKey', 'Claude API key', '', { type: 'password', autocomplete: 'off', hint: S.secrets.anthropicKey ? 'Saved. Leave empty to keep it.' : 'Not needed for Claude Code' }),
    field('openaiKey', 'OpenAI-compatible key', '', { type: 'password', autocomplete: 'off', hint: S.secrets.openaiKey ? 'Saved. Leave empty to keep it.' : 'Not needed for Ollama' })); },
  save: ({ provider, model, baseUrl, ...secrets }) => call('saveSettings', { settings: { ai: { provider, model, baseUrl } }, secrets }),
  extra: () => btn('Test the AI', async () => { if (await current.save(values(document.querySelector('.form')))) call('testAi', {}, { working: 'Asking the AI' }); }),
});
const toBase64 = (file) => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1] || ''); r.onerror = () => fail(r.error); r.readAsDataURL(file); });
const RESUMES = () => ({
  title: 'Your resumes', sub: 'Add every version you have, of any length. Different versions show different facts, and the AI merges them.',
  body: () => h('div', {},
    h('label', {}, 'Add files', h('small', {}, 'PDF, DOCX, MD or TXT. You can choose several at once.'), h('input', { type: 'file', multiple: true, accept: '.pdf,.docx,.md,.txt', disabled: Boolean(busy), onchange: async (e) => {
      for (const file of [...e.target.files]) await call('addResume', { name: file.name, data: await toBase64(file) }, { working: `Reading ${file.name}`, done: `${file.name} added.` });
    } })),
    S.resumes.length ? h('ul', { class: 'list' }, S.resumes.map((r) => h('li', {}, h('div', {}, r.name, h('div', { class: 'hint' }, [r.pages && `${r.pages} page${r.pages > 1 ? 's' : ''}`, `${r.words} words`].filter(Boolean).join(', '))), btn('Remove', () => call('removeResume', { id: r.id }), { sm: true })))) : h('p', { class: 'empty', style: 'margin-top:16px' }, 'No resumes yet.'),
    h('div', { class: 'foot' }, btn(S.analysis ? 'Read them again' : 'Read my resumes', () => call('analyse', {}, { working: 'The AI is reading your resumes. This can take a few minutes', done: 'Done. Continue to the questions.' }), { pri: !S.analysis, disabled: !S.resumes.length }))),
});
const SKILLS = () => ({
  title: 'Skills and questions', sub: 'Say what is true. Only skills you mark "I have it" or "Learning" can appear in an application.',
  body: () => { const add = h('input', { 'aria-label': 'Another skill', style: 'flex:1 1 220px;width:auto;margin:0' }); return h('div', {},
    S.skills.map((k) => h('div', { class: 'ask' }, h('div', {}, h('strong', {}, k.name), h('div', { class: 'hint' }, k.evidence)), levelPicker(k.name, k.level))),
    !S.skills.length && h('p', { class: 'empty' }, 'No skills yet. Read your resumes first, or add skills here.'),
    h('div', { class: 'acts', style: 'margin-top:16px' }, add, btn('Add skill', () => add.value.trim() && call('setSkill', { name: add.value, level: 'yes' }))),
    S.analysis?.questions.length > 0 && h('div', { class: 'form answers', style: 'margin-top:36px' }, h('h3', { class: 'full' }, 'Questions about your resumes'),
      S.analysis.questions.map((q) => field(q.id, q.question, S.answers[q.id] || '', { area: true, rows: 2, hint: q.conflict ? `Your resumes disagree. ${q.why}` : q.why })))); },
  save: (v) => call('saveAnswers', { answers: v }),
});
const CV = () => ({
  title: 'Your master CV', sub: 'Every application is built from this text and nothing else. Read it and correct anything that is not exactly right.',
  body: () => h('div', {}, h('div', { class: 'acts' }, btn(S.cvText ? 'Write it again from my resumes' : 'Write it from my resumes and answers', () => { if (!S.cvText || confirm('This replaces the text below. Continue?')) call('draftCv', {}, { working: 'The AI is writing your master CV', done: 'Written. Please read it.' }); }, { pri: !S.cvText, disabled: !S.analysis })),
    h('div', { style: 'margin-top:16px' }, field('cv', 'Master CV', S.cvText, { area: 'tall', hint: 'Markdown. You can also paste your own.' }))),
  save: (v) => (v.cv.trim() ? call('saveCv', v) : (toast('The master CV is empty.'), null)),
});
const ROLES = () => ({
  title: 'Jobs you want', sub: 'This decides what is searched. Separate entries with commas.',
  body: () => { const t = S.targets; const j = (k) => t[k].join(', '); return h('div', {},
    S.analysis?.suggestedRoles.length > 0 && h('div', { class: 'box', style: 'margin-bottom:20px' }, h('strong', {}, 'Your resumes support these roles'), h('div', { class: 'acts', style: 'margin-top:8px' }, S.analysis.suggestedRoles.map((r) => btn(r, () => { const i = document.querySelector('[name=roles]'); if (!commas(i.value).includes(r)) i.value = [...commas(i.value), r].join(', '); }, { sm: true })))),
    h('div', { class: 'form' },
      field('roles', 'Roles', j('roles'), { area: true, rows: 2, hint: 'For example: Data Analyst, Operations Intern' }),
      field('keywords', 'Words in the job title', j('keywords'), { hint: 'Empty uses the roles' }), field('exclude', 'Never show titles with', j('exclude'), { hint: 'For example: Senior, Sales' }),
      field('countries', 'Countries', j('countries'), { hint: 'In English, for example Germany' }), field('cities', 'Cities', j('cities')),
      field('remoteRegions', 'Remote regions', j('remoteRegions'), { hint: 'For example: Europe, EMEA' }), field('types', 'Type of work', j('types'), { hint: 'For example: internship, full-time' }))); },
  save: (v) => call('saveTargets', Object.fromEntries(Object.entries(v).map(([k, x]) => [k, commas(x)]))),
});
const CONNECT = () => ({
  title: 'Contacts and email', sub: 'Both are optional. Without them you can still apply through each company\'s form.',
  body: () => { const { contacts: c, mail: m } = S.settings; return h('div', { class: 'form' },
    field('provider', 'Find recruiters with', c.provider, { options: [['none', 'Nothing, I add contacts myself'], ['apollo', 'Apollo'], ['hunter', 'Hunter']] }),
    field('dailyCredits', 'Contact credits a day', String(c.dailyCredits), { type: 'number', min: 0, max: 500 }),
    field('apolloKey', 'Apollo API key', '', { type: 'password', autocomplete: 'off', hint: S.secrets.apolloKey ? 'Saved. Leave empty to keep it.' : '' }),
    field('hunterKey', 'Hunter API key', '', { type: 'password', autocomplete: 'off', hint: S.secrets.hunterKey ? 'Saved. Leave empty to keep it.' : '' }),
    field('mode', 'When I approve an email', m.mode, { options: [['draft', 'Make a draft file I send myself'], ['smtp', 'Send it from my mail account']] }),
    field('dailyLimit', 'Emails a day at most', String(m.dailyLimit), { type: 'number', min: 0, max: 100 }),
    field('host', 'Mail server', m.host), field('port', 'Port', String(m.port), { type: 'number', min: 1, max: 65535 }),
    field('user', 'Mail user name', m.user, { autocomplete: 'off' }),
    field('mailPassword', 'App password', '', { type: 'password', autocomplete: 'off', hint: S.secrets.mailPassword ? 'Saved. Leave empty to keep it.' : 'Gmail needs an app password, not your normal one' })); },
  save: (v) => call('saveSettings', { settings: { contacts: { provider: v.provider, dailyCredits: v.dailyCredits }, mail: { mode: v.mode, dailyLimit: v.dailyLimit, host: v.host, port: v.port, user: v.user } }, secrets: { apolloKey: v.apolloKey, hunterKey: v.hunterKey, mailPassword: v.mailPassword } }),
  extra: () => btn('Test the mail login', async () => { if (await current.save(values(document.querySelector('.form')))) call('testMail', {}, { working: 'Checking the mail server' }); }),
});
const RULES = () => ({
  title: 'Your rules', sub: 'Limits for each run, and anything the AI should always do.',
  body: () => { const r = S.settings.rules; return h('div', { class: 'form' },
    field('perDay', 'Applications to prepare in a run', String(r.perDay), { type: 'number', min: 1, max: 50 }), field('minScore', 'Lowest match to prepare', String(r.minScore), { type: 'number', min: 0, max: 100 }),
    field('sinceDays', 'Postings not older than (days)', String(r.sinceDays), { type: 'number', min: 1, max: 90 }),
    field('runAt', 'Run every day at', r.runAt, { type: 'time', hint: 'Works while MogulMoulder is open' }),
    field('format', 'Paper size', r.format, { options: [['a4', 'A4'], ['letter', 'US Letter']] }),
    field('houseRules', 'Always follow', r.houseRules, { area: true, rows: 5, hint: 'For example: never mention my grade. Use formal German for German companies.' })); },
  save: (v) => call('saveSettings', { settings: { rules: v } }),
});
const STEPS = [ABOUT, AI, RESUMES, SKILLS, CV, ROLES, CONNECT, RULES];
let current = null;
function setup(steps, wizard) {
  step = Math.min(step, steps.length - 1);
  current = steps[step]();
  const form = h('div', {}, current.body());
  const saveStep = async (then) => { if (!current.save || await current.save(values(form))) { if (then) await then(); else toast('Saved.'); } };
  const move = (i) => { step = i; render(); scrollTo(0, 0); };
  const last = step === steps.length - 1;
  return [
    h('ol', { class: 'steps' }, steps.map((s, i) => h('li', {}, h('button', { type: 'button', 'aria-current': i === step ? 'step' : null, onclick: () => (wizard && current.save && i > step ? saveStep(() => move(i)) : move(i)) }, `${wizard ? `${i + 1}. ` : ''}${s().title}`)))),
    h('div', { class: 'head' }, h('div', {}, h('h2', {}, current.title), h('p', { class: 'sub' }, current.sub))),
    form,
    h('div', { class: 'foot' },
      wizard && step > 0 && btn('Back', () => move(step - 1)),
      wizard && !last && btn('Save and continue', () => saveStep(() => move(step + 1)), { pri: true }),
      wizard && last && btn('Finish setup', () => saveStep(async () => { if (await call('finish', {}, { working: 'Preparing your search', done: 'Setup finished. Press "Find jobs" to start.' })) { page = 'today'; step = 0; render(); } }), { pri: true }),
      !wizard && current.save && btn('Save', () => saveStep(async () => { if (S.onboarded && [ABOUT, ROLES, RULES].includes(steps[step])) await call('finish'); toast('Saved.'); }), { pri: true }),
      current.extra?.()),
  ];
}

const PAGES = { today: ['Today', today], jobs: ['All jobs', jobs], profile: ['Profile', () => setup([ABOUT, RESUMES, SKILLS, CV, ROLES], false)], settings: ['Settings', () => setup([AI, CONNECT, RULES], false)] };
function render() {
  if (!S) return;
  const scroll = scrollY;
  const running = S.running;
  app.replaceChildren(
    h('header', {}, h('div', { class: 'wrap bar' }, h('strong', {}, 'MogulMoulder'),
      S.onboarded ? h('nav', { 'aria-label': 'Pages' }, Object.entries(PAGES).map(([k, [label]]) => h('button', { type: 'button', 'aria-current': page === k ? 'page' : null, onclick: () => { page = k; step = 0; render(); scrollTo(0, 0); } }, label))) : h('span', { style: 'margin-right:auto' }, 'Setup'),
      S.demo && h('span', {}, 'Demo with invented data'),
      S.onboarded && h('button', { type: 'button', class: 'btn pri', disabled: running || Boolean(busy) || S.demo, onclick: () => call('run', {}, { done: 'Started. You can leave this page open.' }) }, running ? 'Working ...' : 'Find jobs'))),
    h('main', { class: 'wrap' },
      (busy || running) && h('div', { class: 'box', role: 'status', style: 'margin-bottom:24px' }, `${busy || S.lastRun?.step || 'Working'} ...`),
      !S.engineReady && !S.demo && h('div', { class: 'box warn', style: 'margin-bottom:24px' }, 'The job engine is not installed. Stop MogulMoulder, run "npm run setup", then start it again.'),
      ...(S.onboarded ? PAGES[page][1]() : setup(STEPS, true)).filter(Boolean)));
  scrollTo(0, scroll);
}

const typing = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
setInterval(async () => {
  if (!S?.running || busy) return;
  try { await load(); if (!typing() && !open.size) render(); } catch { /* the next try will tell */ }
}, 4000);
load().then(render).catch((error) => app.replaceChildren(h('p', { class: 'wrap loading' }, error.message)));
