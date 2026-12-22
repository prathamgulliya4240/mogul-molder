// Finds one hiring contact at a company. An address is used only if the service verified it.
import { addUse, getSecret, getState, used } from './store.mjs';

const TITLES = ['recruiter', 'talent acquisition', 'talent partner', 'people operations', 'human resources', 'hiring manager'];

export function cleanDomain(value) {
  const host = String(value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0];
  return /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(host) ? host : '';
}
// Job boards host postings for thousands of employers, so their domain says nothing about the employer.
const BOARDS = /(?:greenhouse|lever|ashbyhq|smartrecruiters|personio|workable|myworkdayjobs|workdayjobs|join|indeed|linkedin|glassdoor|stepstone|xing|recruitee|teamtailor|breezy|bamboohr|jobvite|icims)\.(?:io|com|co|de)$/;
export const isBoard = (domain) => BOARDS.test(domain);

async function call(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30_000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = body.error || body.message || body.errors?.[0]?.details || '';
    throw new Error(`the contact service answered ${response.status}${reason ? `: ${String(reason).slice(0, 200)}` : ''}`);
  }
  return { body, headers: response.headers };
}

async function apollo(domain, key) {
  const headers = { 'x-api-key': key, accept: 'application/json', 'content-type': 'application/json' };
  const query = new URLSearchParams({ per_page: '5', page: '1' });
  query.append('q_organization_domains_list[]', domain);
  query.append('contact_email_status[]', 'verified');
  for (const title of TITLES) query.append('person_titles[]', title);
  const { body } = await call(`https://api.apollo.io/api/v1/mixed_people/api_search?${query}`, { method: 'POST', headers }); // free
  const person = body.people?.[0];
  if (!person) return null;
  // This lookup is the step that costs a credit.
  const { body: match } = await call(`https://api.apollo.io/api/v1/people/match?${new URLSearchParams({ id: person.id })}`, { method: 'POST', headers });
  addUse('contactCredits');
  const p = match.person;
  if (!p?.email || p.email_status !== 'verified') return null;
  return { name: p.name || '', title: p.title || '', email: p.email, source: 'Apollo' };
}

async function hunter(domain, key) {
  const query = new URLSearchParams({ domain, department: 'hr', limit: '10' });
  const { body, headers } = await call(`https://api.hunter.io/v2/domain-search?${query}`, { headers: { 'x-api-key': key } });
  addUse('contactCredits', Number(headers.get('x-credits-used') ?? 1) || 0);
  const found = (body.data?.emails || []).filter((e) => e.verification?.status === 'valid');
  const best = found.find((e) => TITLES.some((t) => (e.position || '').toLowerCase().includes(t))) || found[0];
  return best ? { name: [best.first_name, best.last_name].filter(Boolean).join(' '), title: best.position || '', email: best.value, source: 'Hunter' } : null;
}

export async function findContact(domain) {
  const { provider, dailyCredits } = getState().settings.contacts;
  if (provider === 'none') return { contact: null, reason: 'No contact service is connected.' };
  if (!domain) return { contact: null, reason: 'The company website is not known. Add it to search for a contact.' };
  const key = getSecret(provider === 'apollo' ? 'apolloKey' : 'hunterKey');
  if (!key) return { contact: null, reason: `Add your ${provider} API key in Settings.` };
  if (used('contactCredits') >= Number(dailyCredits)) return { contact: null, reason: `Your daily limit of ${dailyCredits} contact credits is used up.` };
  try {
    const contact = await (provider === 'apollo' ? apollo : hunter)(domain, key);
    return { contact, reason: contact ? '' : 'No verified hiring contact was found.' };
  } catch (error) { return { contact: null, reason: `Contact search failed: ${error.message}` }; }
}
