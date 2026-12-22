// Downloads the pinned career-ops version into engine/ and installs it.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE, WORKSPACE } from '../src/paths.mjs';

const REPO = 'https://github.com/career-ops-hq/career-ops.git';
export const PINNED = 'f6030fa5fc21ecf4a3a46475ad5eddabf6d0427c';
// The engine's own website, tests and translations are not needed here, so they are not downloaded.
const SPARSE = ['/*', '!/tests/', '!/test-fixtures/', '!/web/', '!/dashboard/', '!/evals/', '!/docs/', '!/README.*.md'];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd: ENGINE, ...options });
  if (result.error?.code === 'ENOENT') throw new Error(`${command} is not installed.`);
  if (result.status !== 0) throw new Error(`${command} ${args[0]} did not work. Read the message above and try again.`);
}
const read = (args) => spawnSync('git', args, { cwd: ENGINE, encoding: 'utf8' }).stdout?.trim();

try {
  mkdirSync(WORKSPACE, { recursive: true });
  mkdirSync(ENGINE, { recursive: true });
  if (existsSync(join(ENGINE, '.git')) && read(['rev-parse', 'HEAD']) === PINNED) console.log('1/2 The job engine is already downloaded.');
  else {
    console.log('1/2 Downloading the job engine (career-ops) ...');
    if (!existsSync(join(ENGINE, '.git'))) { run('git', ['init', '-q']); run('git', ['remote', 'add', 'origin', REPO]); }
    run('git', ['config', 'core.longpaths', 'true']);
    run('git', ['sparse-checkout', 'set', '--no-cone', ...SPARSE]);
    run('git', ['fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', PINNED]);
    run('git', ['checkout', '-q', '--detach', PINNED]);
  }
  console.log('2/2 Installing it, with the browser that makes the PDF files. This can take a few minutes ...');
  run('npm', ['install', '--omit=dev', '--no-fund', '--no-audit'], { shell: process.platform === 'win32' });
  console.log('\nReady. Start with: npm start');
} catch (error) {
  console.error(`\nSetup stopped: ${error.message}`);
  process.exit(1);
}
