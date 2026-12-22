import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import nodemailer from 'nodemailer';
import { addUse, getSecret, getState, used } from './store.mjs';
import { inWorkspace } from './paths.mjs';

export const validEmail = (value) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/i.test(String(value || ''));

function transport() {
  const { host, port, user } = getState().settings.mail;
  const pass = getSecret('mailPassword');
  if (!host || !user || !pass) throw new Error('Enter your mail server, user name and app password in Settings.');
  // Port 465 is encrypted from the start; every other port must upgrade before the password is sent.
  return nodemailer.createTransport({ host, port: Number(port), secure: Number(port) === 465, requireTLS: true, auth: { user, pass } });
}

export async function testMail() {
  await transport().verify();
  return { message: 'The mail server accepted your login. Nothing was sent.' };
}

// Reasons not to send. Checked again at the moment of sending, not only when a job is shown.
export function mailBlockers(job) {
  const s = getState();
  const to = String(job.contact?.email || '').toLowerCase();
  const reasons = [];
  if (!validEmail(to)) reasons.push('There is no valid email address.');
  if (used('emails') >= Number(s.settings.mail.dailyLimit)) reasons.push(`Your daily limit of ${s.settings.mail.dailyLimit} emails is reached.`);
  const weekAgo = Date.now() - 7 * 86_400_000;
  if (s.jobs.some((j) => j.id !== job.id && j.emailedAt && Date.parse(j.emailedAt) > weekAgo && j.contact?.email?.toLowerCase() === to)) {
    reasons.push('You already wrote to this person in the last 7 days.');
  }
  return reasons;
}

export async function deliver(job) {
  const { profile, settings } = getState();
  const message = {
    from: { name: profile.name, address: settings.mail.mode === 'smtp' ? settings.mail.user : profile.email },
    replyTo: profile.email,
    to: job.contact.email, subject: job.email.subject.replace(/[\r\n]+/g, ' '), text: job.email.body,
    attachments: [{ filename: `${profile.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-CV.pdf`, path: inWorkspace(job.pdf) }],
  };
  if (settings.mail.mode === 'smtp') {
    const info = await transport().sendMail(message);
    if (info.rejected?.length) throw new Error('The mail server refused the address.');
    addUse('emails');
    return { sent: true };
  }
  // X-Unsent makes mail programs open the file as an editable draft.
  const built = await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail({ ...message, headers: { 'X-Unsent': '1' } });
  const file = join('drafts', `${job.id}.eml`);
  mkdirSync(inWorkspace('drafts'), { recursive: true });
  writeFileSync(inWorkspace(file), built.message);
  return { sent: false, file };
}
