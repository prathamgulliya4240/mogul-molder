#!/usr/bin/env node
// Command line for schedules and AI agents. It can prepare work, never approve or send it.
import { actions, CLI_BLOCKED, view } from './actions.mjs';
import { runDaily } from './pipeline.mjs';
import { readLock, takeLock } from './store.mjs';

const HELP = `MogulMoulder commands
  status                     numbers and what is waiting for you
  jobs [status]              list jobs, for example: jobs review
  job <id>                   everything about one job
  daily                      search, read and prepare today's jobs
  add <url>                  add one posting
  skill <yes|learning|no> <name>
  set <id> <status>          for example: set 1a2b3c applied
  do <action> [json]         any other action of the dashboard

Emails can only be approved in the dashboard (npm start).`;

const [command, ...args] = process.argv.slice(2);
const lock = readLock();

async function act(name, input = {}) {
  if (!Object.hasOwn(actions, name)) throw new Error(`Unknown action: ${name}`);
  if (CLI_BLOCKED.has(name)) throw new Error('Only the person at the dashboard can do this. Run npm start.');
  if (lock?.port) return (await http('POST', name, input)).result;
  if (name === 'run') return runDaily(input);
  return actions[name](input);
}
async function http(method, path, body) {
  const response = await fetch(`http://127.0.0.1:${lock.port}/api/${path}`, {
    method, headers: { 'x-mogulmoulder-token': lock.token, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
const state = () => (lock?.port ? http('GET', 'state') : view());

try {
  if (!command || ['help', '--help', '-h'].includes(command)) { console.log(HELP); process.exit(0); }
  if (!lock && !takeLock()) throw new Error('MogulMoulder is busy. Try again in a moment.');
  if (lock && !lock.port) throw new Error('A daily run is in progress.');
  if (command === 'status') {
    const s = await state();
    const count = (x) => s.jobs.filter((j) => j.status === x).length;
    console.log(`Setup: ${s.onboarded ? 'finished' : 'not finished (npm start)'}\n${s.statuses.map((x) => `${x}: ${count(x)}`).join('\n')}\nEmails today: ${s.usedToday.emails} of ${s.settings.mail.dailyLimit}${s.running ? `\nRunning: ${s.lastRun.step}` : ''}`);
  } else if (command === 'jobs') {
    for (const j of (await state()).jobs) if (!args[0] || j.status === args[0]) console.log([j.id, j.status, j.fit?.score ?? '-', j.title, j.company, j.url].join(' | '));
  } else if (command === 'job') {
    const job = (await state()).jobs.find((j) => j.id === args[0]);
    if (!job) throw new Error('This job is not in the list.');
    console.log(JSON.stringify(job, null, 2));
  } else if (command === 'daily') {
    await act('run');
    const s = await state();
    if (lock) console.log('Started in the open dashboard.');
    else {
      console.log(`Finished. ${s.jobs.filter((j) => j.status === 'review').length} job(s) wait for your review: npm start`);
      if (s.lastRun.error) { console.error(s.lastRun.error); process.exitCode = 1; }
    }
  } else if (command === 'add') console.log(await act('addJob', { url: args[0] }));
  else if (command === 'skill') { await act('setSkill', { level: args[0], name: args.slice(1).join(' ') }); console.log('Saved.'); } else if (command === 'set') { await act('setStatus', { id: args[0], status: args[1] }); console.log('Saved.'); } else if (command === 'do') console.log((await act(args[0], args[1] ? JSON.parse(args[1]) : {})) ?? 'Done.');
  else throw new Error(`Unknown command: ${command}\n\n${HELP}`);
  process.exit();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
