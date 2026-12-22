import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanUp, goodCv, MASTER, workspace } from './helpers.mjs';
const { actions, view } = await import('../src/actions.mjs');
const { setAiForTests } = await import('../src/ai.mjs');
const { runDaily, cleanUrl, parsePipeline } = await import('../src/pipeline.mjs');
const { getState, save } = await import('../src/store.mjs');
const { mailBlockers } = await import('../src/mailer.mjs');
const { cvHtml } = await import('../src/cv-html.mjs');
after(cleanUp);

const analysis = {
  person: { name: 'Alex Example', email: 'alex@example.com', phone: '', city: 'Berlin', country: 'Germany', linkedin: '', github: '', website: '' },
  summary: '', experience: [], projects: [], education: [], certifications: [], languages: [],
  skills: [{ name: 'SQL', evidence: 'Birch Logistics' }], questions: [{ id: 'x', question: 'Which end date is right?', why: 'Two versions', conflict: true }], suggestedRoles: ['Data Analyst'],
};
let aiRule = '';
let invent = false;
const fake = ({ schema, prompt }) => {
  const has = schema.properties;
  if (has.person) { assert.match(prompt, /resume number="2"/); return analysis; }
  if (has.cv && !has.email) return { cv: MASTER };
  if (has.score) return { company: 'Acme', title: 'Data Analyst', location: 'Berlin', language: 'en', website: 'acme.example.com', score: 90, summary: 'Good', reasons: [], concerns: [], skills: [{ name: 'SQL', required: true, status: 'unknown' }, { name: 'Tableau', required: true, status: 'unknown' }], aiRule, hours: '', pay: '', deadline: '' };
  const cv = goodCv();
  if (invent) cv.experience[0].company = 'Invented Ltd';
  return { cv, coverLetter: 'Dear team', email: { subject: 'Application', body: 'Hello,\n\nI built a report for 4 depots.' } };
};
setAiForTests(async (request) => JSON.stringify(fake(request)));

test('setup: several resumes, questions, master CV, roles', async () => {
  const resume = Buffer.from(`Alex Example. Operations Intern at Birch Logistics. ${'SQL reports. '.repeat(10)}`).toString('base64');
  await actions.addResume({ name: 'one.txt', data: resume });
  await actions.addResume({ name: '../../two.md', data: resume });
  await assert.rejects(actions.addResume({ name: 'x.exe', data: resume }), /PDF/);
  await actions.analyse();
  assert.equal(getState().profile.name, 'Alex Example');
  assert.equal(getState().skills[0].level, '', 'the AI must not confirm a skill');
  actions.setSkill({ name: 'SQL', level: 'yes' });
  actions.saveAnswers({ answers: { q1: '09/2025' } });
  await actions.draftCv();
  assert.match(view().cvText, /\*\*Confirmed:\*\* SQL/);
  await assert.rejects(actions.finish(), /role/);
  actions.saveTargets({ roles: ['Data Analyst'], countries: ['Germany'] });
  await actions.finish();
  assert.ok(getState().onboarded);
});

test('a run stops for unknown skills, then prepares, and never sends', async () => {
  await runDaily();
  const job = getState().jobs.find((j) => j.company === 'Acme');
  assert.equal(getState().jobs.find((j) => j.company === 'Gone').status, 'closed');
  assert.equal(job.status, 'questions');
  assert.deepEqual(view().jobs.find((j) => j.id === job.id).open, ['Tableau']);
  actions.setSkill({ name: 'Tableau', level: 'no' });
  await runDaily({ search: false });
  assert.equal(job.status, 'review');
  assert.deepEqual(job.problems, []);
  assert.equal(job.emailedAt, undefined);
  await assert.rejects(actions.approveEmail({ id: job.id }), /email address/);
  actions.editJob({ id: job.id, contact: { email: 'sam@example.com' } });
  await actions.approveEmail({ id: job.id });
  const draft = readFileSync(join(workspace, job.draft), 'utf8');
  assert.match(draft, /X-Unsent: 1/);
  assert.match(draft, /To: sam@example\.com/);
  assert.match(draft, /Alex-Example-CV\.pdf/);
});

test('an invented fact blocks approval', async () => {
  invent = true;
  const { id } = await actions.addJob({ url: 'https://jobs.example.com/2', text: 'We need SQL. '.repeat(30) });
  invent = false;
  const job = getState().jobs.find((j) => j.id === id);
  assert.match(job.problems[0], /Invented Ltd/);
  actions.editJob({ id, contact: { email: 'kim@example.com' } });
  await assert.rejects(actions.approveEmail({ id }), /fact check/);
});

test('a posting that forbids AI is left to the person', async () => {
  aiRule = 'Do not use AI.';
  const { id } = await actions.addJob({ url: 'https://jobs.example.com/3', text: 'Do not use AI. '.repeat(30) });
  aiRule = '';
  const job = getState().jobs.find((j) => j.id === id);
  assert.equal(job.status, 'manual');
  assert.equal(job.cv, undefined);
});

test('mail limits: daily number and one mail a week per person', () => {
  const job = { id: 'new', contact: { email: 'Pat@example.com' } };
  assert.deepEqual(mailBlockers(job), []);
  getState().jobs.push({ id: 'old', status: 'applied', emailedAt: new Date().toISOString(), contact: { email: 'pat@example.com' } });
  assert.match(mailBlockers(job)[0], /7 days/);
  getState().jobs.pop();
  getState().settings.mail.dailyLimit = 0;
  assert.match(mailBlockers(job)[0], /limit/);
  getState().settings.mail.dailyLimit = 20;
  save();
});

test('keys never reach the browser', () => {
  actions.saveSettings({ secrets: { apolloKey: 'very-secret-value' } });
  assert.equal(view().secrets.apolloKey, true);
  assert.ok(!JSON.stringify(view()).includes('very-secret-value'));
});

test('links and engine rows are read safely; CV text is escaped', () => {
  assert.throws(() => cleanUrl('javascript:alert(1)'), /http/);
  assert.equal(cleanUrl('https://a.example.com/x?utm_source=b&id=3#top'), 'https://a.example.com/x?id=3');
  assert.deepEqual(parsePipeline('- [ ] https://a.example.com | A | B | posted: 2026-01-01\n- [x] https://b.example.com | A | B'), [{ url: 'https://a.example.com', company: 'A', title: 'B', location: '' }]);
  const cv = goodCv();
  cv.summary = '<img src=x onerror=alert(1)>';
  assert.ok(!cvHtml(cv, { name: 'A' }).includes('<img'));
});
