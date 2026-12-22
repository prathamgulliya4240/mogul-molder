// Every thing the dashboard, the command line and an AI agent can do, in one place.
import { existsSync } from 'node:fs';
import { analyse, draftCv, finish, readCv, saveCv, setSkill } from './onboarding.mjs';
import { addResume, removeResume } from './resumes.mjs';
import { askJson, PROVIDERS } from './ai.mjs';
import { cleanDomain, isBoard } from './contacts.mjs';
import { deliver, mailBlockers, testMail, validEmail } from './mailer.mjs';
import { addJob, applySkillAnswer, findJob, isRunning, lookUpContact, openQuestions, processJob, runDaily, STATUSES, tailor } from './pipeline.mjs';
import { engineReady } from './engine.mjs';
import { inWorkspace } from './paths.mjs';
import { bool, obj } from './schema.mjs';
import { getSecret, getState, merge, note, save, SECRET_NAMES, setSecrets, used, DEFAULTS } from './store.mjs';

const text = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const strings = (v) => (Array.isArray(v) ? v : []).map((x) => text(x, 120)).filter(Boolean).slice(0, 60);
const whole = (v, min, max, label) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
  return n;
};

// What the browser may see. Keys and passwords are reported only as set or not set.
export function view() {
  const s = getState();
  return {
    ...s, cvText: readCv(), running: isRunning(), engineReady: engineReady(), statuses: STATUSES, providers: PROVIDERS,
    secrets: Object.fromEntries(SECRET_NAMES.map((n) => [n, Boolean(getSecret(n))])),
    usedToday: { emails: used('emails'), contactCredits: used('contactCredits') },
    jobs: s.jobs.map((j) => ({ ...j, open: openQuestions(j).map((k) => k.name), blockers: j.status === 'review' ? reviewBlockers(j) : [] })),
  };
}

function reviewBlockers(job) {
  const reasons = [];
  if (job.problems?.length) reasons.push('Fix the fact check first.');
  if (!job.pdf || !existsSync(inWorkspace(job.pdf))) reasons.push('The CV file is missing. Make it again.');
  return reasons;
}

export const actions = {
  saveProfile(input) {
    const s = getState();
    const fields = ['name', 'email', 'phone', 'city', 'country', 'timezone', 'linkedin', 'github', 'website', 'workPermit', 'sponsorship', 'startDate', 'salary', 'languages'];
    for (const f of fields) if (f in input) s.profile[f] = text(input[f]);
    if (s.profile.email && !validEmail(s.profile.email)) throw new Error('Check your email address.');
    save();
  },
  addResume,
  removeResume,
  async analyse() { await analyse(); },
  saveAnswers({ answers }) {
    const s = getState();
    for (const q of s.analysis?.questions || []) if (typeof answers?.[q.id] === 'string') s.answers[q.id] = text(answers[q.id], 2000);
    save();
  },
  setSkill(input) { setSkill(input); applySkillAnswer(text(input.name, 80), input.level); },
  async draftCv() { await draftCv(); },
  saveCv({ cv }) {
    if (text(cv, 100_000).length < 50) throw new Error('The master CV is empty.');
    saveCv(cv);
  },
  saveTargets(input) {
    const t = getState().targets;
    for (const f of ['roles', 'keywords', 'exclude', 'countries', 'cities', 'remoteRegions', 'types']) if (f in input) t[f] = strings(input[f]);
    save();
  },
  saveSettings({ settings = {}, secrets = {} }) {
    const s = getState();
    // Keep only settings we know, then check the ones with limits.
    const next = structuredClone(s.settings);
    for (const [group, values] of Object.entries(settings)) {
      if (!(group in DEFAULTS.settings)) continue;
      for (const [key, value] of Object.entries(values || {})) if (key in DEFAULTS.settings[group]) next[group][key] = typeof value === 'string' ? text(value, 4000) : value;
    }
    if (next.ai.provider && !(next.ai.provider in PROVIDERS)) throw new Error('Choose an AI from the list.');
    if (next.ai.baseUrl && !/^https?:\/\//.test(next.ai.baseUrl)) throw new Error('The AI address must start with http:// or https://.');
    if (!['none', 'apollo', 'hunter'].includes(next.contacts.provider)) throw new Error('Choose a contact service from the list.');
    if (!['draft', 'smtp'].includes(next.mail.mode)) throw new Error('Choose how emails leave.');
    next.contacts.dailyCredits = whole(next.contacts.dailyCredits, 0, 500, 'Contact credits a day');
    next.mail.port = whole(next.mail.port, 1, 65535, 'The mail port');
    next.mail.dailyLimit = whole(next.mail.dailyLimit, 0, 100, 'Emails a day');
    next.rules.perDay = whole(next.rules.perDay, 1, 50, 'Jobs a day');
    next.rules.minScore = whole(next.rules.minScore, 0, 100, 'The lowest match');
    next.rules.sinceDays = whole(next.rules.sinceDays, 1, 90, 'Posting age');
    if (next.rules.runAt && !/^([01]\d|2[0-3]):[0-5]\d$/.test(next.rules.runAt)) throw new Error('Write the daily time as HH:MM.');
    s.settings = next;
    setSecrets(secrets);
    save();
  },
  async testAi() {
    await askJson({ system: 'You are a connection test.', prompt: 'Return {"ok": true}.', schema: obj({ ok: bool }) });
    return { message: 'The AI answered. It is connected.' };
  },
  testMail,
  finish,
  run({ search = true } = {}) { runDaily({ search: Boolean(search) }); },
  async addJob(input) {
    const job = addJob({ url: input.url, company: text(input.company, 120), title: text(input.title, 160), text: text(input.text, 60_000) });
    if (getState().onboarded && !isRunning()) await processJob(job);
    return { id: job.id };
  },
  async retryJob({ id, text: pasted }) {
    const job = findJob(id);
    if (isRunning()) throw new Error('Wait until the current run has finished.');
    if (openQuestions(job).length) throw new Error('Answer the open skill questions first.');
    if (['applied', 'interview', 'offer'].includes(job.status)) throw new Error('This application is already out.');
    if (pasted?.trim()) {
      const { mkdirSync, writeFileSync } = await import('node:fs');
      mkdirSync(inWorkspace('jds'), { recursive: true });
      writeFileSync(inWorkspace('jds', `${job.id}.txt`), text(pasted, 60_000));
      delete job.needsText;
    }
    job.status = 'found';
    await processJob(job);
  },
  // For a job below the match limit that the user wants anyway.
  async prepareAnyway({ id }) {
    const job = findJob(id);
    if (isRunning()) throw new Error('Wait until the current run has finished.');
    if (job.status !== 'low') throw new Error('This job does not need that.');
    if (openQuestions(job).length) { job.status = 'questions'; save(); return; }
    await tailor(job);
    if (!job.contact) await lookUpContact(job);
  },
  editJob({ id, email, coverLetter, contact, domain, notes }) {
    const job = findJob(id);
    if (email && job.email) job.email = { subject: text(email.subject, 200), body: text(email.body, 8000) };
    if (coverLetter !== undefined) job.coverLetter = text(coverLetter, 12_000);
    if (notes !== undefined) job.notes = text(notes, 4000);
    if (contact) {
      const address = text(contact.email, 200);
      if (address && !validEmail(address)) throw new Error('Check the email address of the contact.');
      job.contact = address ? { name: text(contact.name, 120), title: text(contact.title, 120), email: address, source: 'added by you' } : null;
    }
    if (domain !== undefined) {
      const clean = cleanDomain(domain);
      if (domain && (!clean || isBoard(clean))) throw new Error("Enter the company's own website, for example company.com.");
      job.domain = clean;
    }
    save();
  },
  async findContact({ id }) {
    const job = findJob(id);
    await lookUpContact(job);
    return { message: job.contact ? `Found ${job.contact.name || job.contact.email}.` : job.contactNote };
  },
  setStatus({ id, status }) {
    const job = findJob(id);
    if (!STATUSES.includes(status)) throw new Error('Unknown status.');
    job.status = status;
    job.changedAt = new Date().toISOString();
    if (status === 'applied') job.appliedAt ||= job.changedAt;
    save();
  },
  // The one action that contacts another person. The command line cannot call it.
  async approveEmail({ id }) {
    const job = findJob(id);
    if (job.status !== 'review' && job.status !== 'applied') throw new Error('This job is not ready.');
    if (job.emailedAt) throw new Error('An email for this job was already sent.');
    if (sending.has(id)) throw new Error('This email is being sent.');
    const reasons = [...reviewBlockers(job), ...mailBlockers(job)];
    if (reasons.length) throw new Error(reasons.join(' '));
    sending.add(id);
    try {
      const result = await deliver(job);
      if (result.sent) { job.emailedAt = new Date().toISOString(); note(`Email sent for ${job.title} at ${job.company}.`); } else job.draft = result.file;
      save();
      return { message: result.sent ? 'Email sent.' : 'Draft saved. Download it and open it in your mail program.' };
    } finally { sending.delete(id); }
  },
};
const sending = new Set();

// An agent or script may prepare work, but only the person at the dashboard may approve a message.
export const CLI_BLOCKED = new Set(['approveEmail', 'saveSettings']);
export { merge };
