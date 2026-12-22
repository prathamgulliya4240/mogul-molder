// One JSON file holds the state, one holds the secrets. Both stay in workspace/.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { inWorkspace } from './paths.mjs';

export const DEFAULTS = {
  version: 1,
  onboarded: false,
  profile: {},
  resumes: [],
  analysis: null,
  answers: {},
  skills: [],
  targets: { roles: [], keywords: [], exclude: [], countries: [], cities: [], remoteRegions: [], types: [], companies: '' },
  settings: {
    ai: { provider: '', model: '', baseUrl: '' },
    contacts: { provider: 'none', dailyCredits: 10 },
    mail: { mode: 'draft', host: 'smtp.gmail.com', port: 465, user: '', dailyLimit: 20 },
    rules: { perDay: 10, minScore: 65, sinceDays: 14, runAt: '', format: 'a4', houseRules: '' },
  },
  jobs: [],
  log: [],
  usage: {},
  lastRun: null,
};

const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
export function merge(base, extra) {
  if (!isObject(base) || !isObject(extra)) return extra === undefined ? base : extra;
  const out = { ...base };
  for (const [k, v] of Object.entries(extra)) {
    if (k === '__proto__' || k === 'constructor') continue;
    out[k] = k in base ? merge(base[k], v) : v;
  }
  return out;
}

function readJson(file, fallback) {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    // Never start over silently on top of a damaged file.
    throw new Error(`${file} is not valid JSON (${error.message}). Fix it or restore a copy before starting.`);
  }
}

export function writeAtomic(file, content, options = {}) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, content, options);
  renameSync(temp, file);
}

let state = null;
export function getState() {
  state ??= merge(structuredClone(DEFAULTS), readJson(inWorkspace('state.json'), {}));
  return state;
}
export function save() {
  writeAtomic(inWorkspace('state.json'), JSON.stringify(getState(), null, 2));
}
export function resetCache() { state = null; }

export function note(text) {
  const s = getState();
  s.log.push({ at: new Date().toISOString(), text });
  s.log = s.log.slice(-300);
  save();
}

const ENV_SECRETS = {
  anthropicKey: 'ANTHROPIC_API_KEY', openaiKey: 'OPENAI_API_KEY',
  apolloKey: 'APOLLO_API_KEY', hunterKey: 'HUNTER_API_KEY', mailPassword: 'SMTP_PASSWORD',
};
export const SECRET_NAMES = Object.keys(ENV_SECRETS);
export function getSecret(name) {
  return process.env[ENV_SECRETS[name]] || readJson(inWorkspace('secrets.json'), {})[name] || '';
}
export function setSecrets(values) {
  const all = readJson(inWorkspace('secrets.json'), {});
  for (const name of SECRET_NAMES) {
    if (typeof values[name] === 'string' && values[name].trim()) all[name] = values[name].trim();
    if (values[name] === null) delete all[name];
  }
  writeAtomic(inWorkspace('secrets.json'), JSON.stringify(all, null, 2), { mode: 0o600 });
}

// Local calendar day, so daily limits reset at the user's midnight.
export function today(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export function used(kind) { return getState().usage[today()]?.[kind] || 0; }
export function addUse(kind, amount = 1) {
  const s = getState();
  const day = (s.usage[today()] ??= {});
  day[kind] = (day[kind] || 0) + amount;
  save();
}

// Only one process may write the state. The lock says which one, and how to reach it.
const LOCK = () => inWorkspace('.lock');
export function readLock() {
  const lock = readJson(LOCK(), null);
  if (!lock) return null;
  try { process.kill(lock.pid, 0); return lock; } catch (error) { return error.code === 'EPERM' ? lock : null; }
}
export function takeLock(info = {}) {
  mkdirSync(inWorkspace(), { recursive: true });
  if (readLock()) return null;
  if (existsSync(LOCK())) unlinkSync(LOCK()); // left behind by a process that no longer runs
  const lock = { pid: process.pid, token: randomBytes(24).toString('hex'), ...info };
  let fd;
  try { fd = openSync(LOCK(), 'wx', 0o600); } catch (error) { if (error.code === 'EEXIST') return null; throw error; }
  writeFileSync(fd, JSON.stringify(lock));
  closeSync(fd);
  const release = () => { try { if (readJson(LOCK(), {}).pid === process.pid) unlinkSync(LOCK()); } catch { /* already gone */ } };
  process.once('exit', release);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(0));
  return lock;
}
