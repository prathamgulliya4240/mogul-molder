import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'node:http';
import { cleanUp } from './helpers.mjs';
const { findContact, cleanDomain, isBoard } = await import('../src/contacts.mjs');
const { getState, setSecrets, used, takeLock } = await import('../src/store.mjs');
const { createApp, dueNow } = await import('../src/server.mjs');
const { askJson, setAiForTests } = await import('../src/ai.mjs');
const { bool, obj } = await import('../src/schema.mjs');
const realFetch = globalThis.fetch;
after(() => { globalThis.fetch = realFetch; cleanUp(); });
const reply = (body, headers = {}) => new Response(JSON.stringify(body), { headers });

test('Apollo: free search, one paid lookup, verified only, daily limit', async () => {
  const s = getState();
  s.settings.contacts = { provider: 'apollo', dailyCredits: 2 };
  setSecrets({ apolloKey: 'k' });
  let status = 'verified';
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(String(url));
    assert.equal(options.headers['x-api-key'], 'k');
    return String(url).includes('api_search') ? reply({ people: [{ id: '1' }] }) : reply({ person: { name: 'Sam Sample', title: 'Recruiter', email: 'sam@acme.example.com', email_status: status } });
  };
  assert.equal((await findContact('acme.com')).contact.email, 'sam@acme.example.com');
  assert.ok(calls.every((u) => !u.includes('k=')));
  status = 'guessed';
  assert.equal((await findContact('acme.com')).contact, null);
  assert.equal(used('contactCredits'), 2);
  assert.match((await findContact('acme.com')).reason, /limit/);
  assert.equal(calls.length, 4);
});

test('Hunter: only valid addresses count', async () => {
  getState().settings.contacts = { provider: 'hunter', dailyCredits: 50 };
  setSecrets({ hunterKey: 'h' });
  globalThis.fetch = async () => reply({ data: { emails: [{ value: 'a@x.example.com', verification: { status: 'accept_all' } }, { value: 'b@x.example.com', position: 'Recruiter', verification: { status: 'valid' } }] } }, { 'x-credits-used': '1' });
  assert.equal((await findContact('x.com')).contact.email, 'b@x.example.com');
});

test('company websites', () => {
  assert.equal(cleanDomain('https://www.Acme.com/jobs'), 'acme.com');
  assert.equal(cleanDomain('not a site'), '');
  assert.ok(isBoard('jobs.ashbyhq.com') && !isBoard('acme.com'));
});

test('a broken AI answer is asked for once more, then refused', async () => {
  let n = 0;
  setAiForTests(async () => (++n === 1 ? 'sorry' : '```json\n{"ok":true}\n```'));
  assert.deepEqual(await askJson({ system: '', prompt: '', schema: obj({ ok: bool }) }), { ok: true });
  setAiForTests(async () => '{"ok":"yes"}');
  await assert.rejects(askJson({ system: '', prompt: '', schema: obj({ ok: bool }) }), /could not be used/);
  setAiForTests(null);
});

test('server: token, host, files and the approval barrier', async () => {
  globalThis.fetch = realFetch;
  const server = createApp({ pageToken: 'page', cliToken: 'cli' });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const post = (name, token) => fetch(`${base}/api/${name}`, { method: 'POST', headers: { 'x-mogulmoulder-token': token }, body: '{}' });
  assert.equal((await fetch(`${base}/api/state`)).status, 403);
  assert.equal((await fetch(`${base}/api/state`, { headers: { 'x-mogulmoulder-token': 'page' } })).status, 200);
  assert.equal((await post('approveEmail', 'cli')).status, 403);
  assert.match((await (await post('approveEmail', 'page')).json()).error, /not in the list/);
  assert.equal((await post('constructor', 'page')).status, 404);
  assert.equal((await fetch(`${base}/..%2fpackage.json`)).status, 404);
  assert.match(await (await fetch(base)).text(), /content="page"/);
  const foreign = await new Promise((ok) => get({ port, host: '127.0.0.1', headers: { host: 'evil.example.com' } }, (r) => { r.resume(); ok(r.statusCode); }));
  assert.equal(foreign, 403);
  server.closeAllConnections();
  await new Promise((ok) => server.close(ok));
});

test('daily time runs once a day', () => {
  const at = (h, startedAt) => dueNow({ onboarded: true, settings: { rules: { runAt: '09:00' } }, lastRun: startedAt ? { startedAt } : null }, new Date(2026, 0, 5, h));
  assert.equal(at(8), false);
  assert.equal(at(10), true);
  assert.equal(at(10, new Date(2026, 0, 5, 9).toISOString()), false);
  assert.equal(at(10, new Date(2026, 0, 4, 9).toISOString()), true);
});

test('only one process holds the workspace', () => {
  assert.ok(takeLock({ port: 1 }));
  assert.equal(takeLock({ port: 2 }), null);
});
