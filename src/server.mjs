import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { basename, extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { actions, CLI_BLOCKED, view } from './actions.mjs';
import { inWorkspace, ROOT } from './paths.mjs';
import { findJob, isRunning, runDaily } from './pipeline.mjs';
import { getState, note, readLock, takeLock, today } from './store.mjs';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const MAX_BODY = 22 * 1024 * 1024;
const same = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error('This is too large.'), { status: 413 });
    chunks.push(chunk);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

export function createApp({ pageToken, cliToken }) {
  return createServer(async (req, res) => {
    const send = (status, body, headers = {}) => {
      const json = !(typeof body === 'string' || Buffer.isBuffer(body));
      res.writeHead(status, {
        'content-type': json ? 'application/json' : 'text/plain; charset=utf-8',
        'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'SAMEORIGIN',
        'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
        ...headers,
      });
      res.end(json ? JSON.stringify(body) : body);
    };
    try {
      // Another website could point its own name at 127.0.0.1. Only our own address may talk to us.
      const host = String(req.headers.host || '').replace(/:\d+$/, '');
      if (!['127.0.0.1', 'localhost'].includes(host)) return send(403, 'Forbidden');
      const url = new URL(req.url, 'http://localhost');

      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/file/')) {
        const token = req.headers['x-mogulmoulder-token'] || url.searchParams.get('t') || '';
        const page = same(token, pageToken);
        if (!page && !same(token, cliToken)) return send(403, { error: 'Reload the page: this session has ended.' });

        if (req.method === 'GET' && url.pathname === '/api/state') return send(200, view());
        if (req.method === 'GET' && url.pathname.startsWith('/file/')) {
          const [, , kind, id] = url.pathname.split('/');
          const job = findJob(id);
          const file = { pdf: job.pdf, draft: job.draft }[kind];
          if (!file || !existsSync(inWorkspace(file))) return send(404, 'This file does not exist yet.');
          const headers = kind === 'pdf'
            ? { 'content-type': 'application/pdf', 'content-disposition': 'inline; filename="CV.pdf"' }
            : { 'content-type': 'message/rfc822', 'content-disposition': `attachment; filename="${basename(file)}"` };
          return send(200, readFileSync(inWorkspace(file)), headers);
        }
        if (req.method === 'POST') {
          const name = url.pathname.slice('/api/'.length);
          if (!Object.hasOwn(actions, name)) return send(404, { error: 'Unknown action.' });
          if (!page && CLI_BLOCKED.has(name)) return send(403, { error: 'Only the person at the dashboard can do this.' });
          const result = await actions[name](await readBody(req));
          return send(200, { result: result ?? null, state: view() });
        }
        return send(405, { error: 'Not allowed.' });
      }

      if (req.method !== 'GET') return send(405, 'Not allowed');
      const publicDir = join(ROOT, 'public');
      const file = resolve(publicDir, `.${url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)}`);
      if (!file.startsWith(publicDir + sep) || !existsSync(file) || !MIME[extname(file)]) return send(404, 'Not found');
      let content = readFileSync(file);
      if (basename(file) === 'index.html') content = content.toString('utf8').replace('__TOKEN__', pageToken);
      return send(200, content, { 'content-type': MIME[extname(file)] });
    } catch (error) {
      if (!res.headersSent) send(error.status || 400, { error: error.message || 'Something went wrong.' });
    }
  });
}

// While the dashboard is open it also keeps the daily time.
export function dueNow(state, now = new Date()) {
  const { runAt } = state.settings.rules;
  if (!state.onboarded || !runAt) return false;
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const ranToday = state.lastRun && today(new Date(state.lastRun.startedAt)) === today(now);
  return time >= runAt && !ranToday;
}

export async function start({ port = Number(process.env.PORT) || 4321 } = {}) {
  const pageToken = randomBytes(24).toString('hex');
  const lock = takeLock({ port });
  if (!lock) {
    const other = readLock();
    throw new Error(other?.port ? `MogulMoulder is already running: http://localhost:${other.port}` : 'A daily run is in progress. Try again when it has finished.');
  }
  getState();
  const server = createApp({ pageToken, cliToken: lock.token });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ok); });
  setInterval(() => {
    if (isRunning() || !dueNow(getState())) return;
    note('Daily run started by the schedule.');
    runDaily();
  }, 30_000).unref();
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const server = await start();
    console.log(`MogulMoulder is ready: http://localhost:${server.address().port}\nYour data stays in ${inWorkspace()}\nPress Ctrl+C to stop.`);
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? 'This port is in use. Try another one, for example: PORT=4400 npm start' : error.message);
    process.exit(1);
  }
}
