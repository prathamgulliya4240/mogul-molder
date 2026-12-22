// Stops personal data from being published. Run before every push; the GitHub workflow runs it too.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../src/paths.mjs';

const listed = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8' });
if (listed.status !== 0) { console.error('git could not list the files.'); process.exit(1); }
const files = listed.stdout.split('\0').filter((f) => f && existsSync(join(ROOT, f)));
const found = [];
for (const file of files) {
  if (/^(workspace|demo-workspace|engine|node_modules)\//.test(file) || /(^|\/)\.env$|secrets\.json$/.test(file) || /\.(pdf|docx|eml)$/i.test(file)) { found.push(`${file}: must not be in the project`); continue; }
  if (file === 'package-lock.json' || /\.(png|jpg|svg)$/.test(file)) continue;
  const text = readFileSync(join(ROOT, file), 'utf8');
  for (const email of text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []) {
    if (!/@(?:[\w-]+\.)*example\.(?:com|org)$|@users\.noreply\.github\.com$|^noreply@/i.test(email)) found.push(`${file}: email address ${email}`);
  }
  if (/sk-ant-[\w-]{20,}|sk-[A-Za-z0-9]{32,}|gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/.test(text)) found.push(`${file}: looks like a secret key`);
  if (/[A-Z]:[\\/]+Users[\\/]+\w+|\/(?:home|Users)\/[a-z]\w+/.test(text)) found.push(`${file}: contains a path from someone's computer`);
}
// Your own words to look for (name of your street, phone number), one per line. The file itself stays private.
const own = join(ROOT, 'workspace', 'private-words.txt');
if (existsSync(own)) {
  for (const word of readFileSync(own, 'utf8').split('\n').map((w) => w.trim().toLowerCase()).filter(Boolean)) {
    for (const file of files) if (readFileSync(join(ROOT, file), 'utf8').toLowerCase().includes(word)) found.push(`${file}: contains one of your private words`);
  }
}
if (found.length) { console.error(`Do not publish yet:\n${[...new Set(found)].join('\n')}`); process.exit(1); }
console.log(`${files.length} files checked. No personal data or keys found.`);
