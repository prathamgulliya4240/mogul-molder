// Runs the daily search even when the dashboard is closed. Nothing is ever sent by it.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from '../src/paths.mjs';

const time = process.argv[2];
const cli = join(ROOT, 'src', 'cli.mjs');
const windows = process.platform === 'win32';
if (time === 'off') {
  if (windows) process.exit(spawnSync('schtasks', ['/Delete', '/TN', 'MogulMoulder', '/F'], { stdio: 'inherit' }).status ?? 1);
  console.log('Run "crontab -e" and remove the line that ends with "# MogulMoulder".');
} else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) {
  console.error('Give a time, for example: npm run schedule -- 09:00\nStop it with: npm run schedule -- off');
  process.exit(1);
} else if (windows) {
  const result = spawnSync('schtasks', ['/Create', '/SC', 'DAILY', '/TN', 'MogulMoulder', '/ST', time, '/TR', `"${process.execPath}" "${cli}" daily`, '/F'], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
} else {
  const [hour, minute] = time.split(':').map(Number);
  console.log(`Run "crontab -e" and add this line:\n\n${minute} ${hour} * * * "${process.execPath}" "${cli}" daily # MogulMoulder`);
}
