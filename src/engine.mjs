// Runs career-ops scripts with their data folder pointed at our workspace.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE, WORKSPACE } from './paths.mjs';

export const engineReady = () => existsSync(join(ENGINE, 'scan.mjs')) && existsSync(join(ENGINE, 'node_modules'));

export function runEngine(script, args = [], { timeout = 120_000, ok = [0] } = {}) {
  if (!engineReady()) return Promise.reject(new Error('The job engine is not installed. Run: npm run setup'));
  // The engine reads job sites. It has no use for our keys, so it does not get them.
  const env = { ...process.env, CAREER_OPS_ROOT: WORKSPACE };
  for (const name of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'APOLLO_API_KEY', 'HUNTER_API_KEY', 'SMTP_PASSWORD']) delete env[name];
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(ENGINE, script), ...args], { cwd: ENGINE, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeout);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) return reject(new Error(`${script} took longer than ${Math.round(timeout / 1000)} seconds and was stopped`));
      if (!ok.includes(code)) return reject(new Error(`${script} failed: ${(stderr || stdout).trim().slice(-500) || `exit code ${code}`}`));
      resolve({ code, stdout, stderr });
    });
  });
}
