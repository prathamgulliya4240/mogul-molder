// A temporary workspace and a stand-in engine, so tests need no network, key or browser.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = mkdtempSync(join(tmpdir(), 'mogulmoulder-'));
export const workspace = join(base, 'workspace');
export const engine = join(base, 'engine');
process.env.MOGULMOULDER_WORKSPACE = workspace;
process.env.MOGULMOULDER_ENGINE = engine;
for (const name of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'APOLLO_API_KEY', 'HUNTER_API_KEY', 'SMTP_PASSWORD']) delete process.env[name];
for (const dir of [workspace, join(workspace, 'data'), engine, join(engine, 'node_modules')]) mkdirSync(dir, { recursive: true });
const script = (name, code) => writeFileSync(join(engine, name), `import fs from 'node:fs';import path from 'node:path';const root=process.env.CAREER_OPS_ROOT;const args=process.argv.slice(2);\n${code}`);
script('scan.mjs', `fs.writeFileSync(path.join(root,'data','pipeline.md'),'## Pending\\n- [ ] https://jobs.example.com/1 | Acme | Data Analyst | Berlin | posted: 2026-01-01\\n- [ ] https://jobs.example.com/closed | Gone | Data Analyst\\n');console.log(JSON.stringify({scanned:2,errors:[]}));`);
script('fetch-jd.mjs', `if(args[0].endsWith('closed')){console.log('CLOSED_POSTING');process.exit(3)}console.log('Acme needs a Data Analyst with SQL and Tableau. '.repeat(10));`);
script('generate-pdf.mjs', `fs.writeFileSync(args[1],'%PDF-1.4 '+fs.readFileSync(args[0],'utf8').length);`);
script('onboard-write.mjs', `JSON.parse(fs.readFileSync(args[1],'utf8'));fs.writeFileSync(path.join(root,'portals.yml'),'ok');`);
script('doctor.mjs', `console.log('{}');`);
export const cleanUp = () => rmSync(base, { recursive: true, force: true });

export const MASTER = `# Alex Example

## Experience

### Birch Logistics — Hamburg
**Operations Intern**
03/2025 – 09/2025
- Built a weekly SQL report used by 4 depots.

## Education

### Example University
B.Eng. Industrial Engineering
2022 – 2026
`;
export const goodCv = () => ({
  language: 'en', headline: 'Data Analyst', summary: 'Student who builds reports.', skills: [{ group: 'Tools', items: ['SQL'] }],
  experience: [{ company: 'Birch Logistics', title: 'Operations Intern', location: 'Hamburg', period: '03/2025 - 09/2025', bullets: ['Built a SQL report for 4 depots.'] }],
  projects: [], education: [{ school: 'Example University', degree: 'B.Eng. Industrial Engineering', period: '2022 - 2026', details: '' }], certifications: [], languages: [],
});
