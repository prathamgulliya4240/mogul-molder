// Opens the dashboard with an invented person and invented companies. Nothing real is read or sent.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Set before the app is loaded, so the demo can never open the real workspace.
const folder = resolve(fileURLToPath(new URL('../demo-workspace', import.meta.url)));
process.env.MOGULMOULDER_WORKSPACE = folder;
rmSync(folder, { recursive: true, force: true });
for (const sub of ['output', 'jds']) mkdirSync(join(folder, sub), { recursive: true });

const day = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const cv = (headline) => ({
  language: 'en', headline, summary: 'Industrial engineering student who builds small tools that remove manual work.',
  skills: [{ group: 'Tools', items: ['SQL', 'Python', 'Excel', 'Power BI (learning)'] }],
  experience: [{ company: 'Birch Logistics', title: 'Operations Intern', location: 'Hamburg', period: '03/2025 - 09/2025', bullets: ['Built a weekly SQL report used by 4 depots.', 'Cut manual order checks from 6 hours to 2 hours a week.'] }],
  projects: [], education: [{ school: 'Example University', degree: 'B.Eng. Industrial Engineering', period: '2022 - 2026', details: '' }], certifications: [], languages: ['English C1', 'German B1'],
});
const skill = (name, status, required = true) => ({ name, status, required });
const fit = (score, summary, skills, reasons, concerns = []) => ({ score, summary, skills, reasons, concerns, aiRule: '', hours: '', pay: '', deadline: '', language: 'en', website: '' });
const job = (n, company, title, location, status, more = {}) => ({ id: `demo${n}`, url: `https://jobs.example.com/${n}`, company, title, location, status, foundAt: day(n % 9), ...more });
const letter = (company, title) => ({
  coverLetter: `Dear ${company} team,\n\nI would like to join you as ${title}. At Birch Logistics I built a weekly SQL report used by 4 depots and cut manual order checks from 6 hours to 2 hours a week.\n\nKind regards\nAlex Example`,
  email: { subject: `Application: ${title}`, body: `Hello Sam,\n\nI am applying for the ${title} role. At Birch Logistics I built a weekly SQL report used by 4 depots, and I cut manual order checks from 6 hours to 2 hours a week. I would like to bring the same way of working to ${company}.\n\nMy CV is attached.\n\nKind regards\nAlex Example` },
});
const ready = (n, company, title, location, score, skills, more = {}) => job(n, company, title, location, 'review', {
  fit: fit(score, 'Close to your internship: reports, data checks and work with several sites.', skills, ['You built SQL reports in a similar team', 'The job is open to students'], ['German B2 is a plus, you have B1']),
  cv: cv(title), problems: [], pdf: `output/demo${n}.pdf`, ...letter(company, title), contact: { name: 'Sam Sample', title: 'Recruiter', email: `sam${n}@example.com`, source: 'demo' }, ...more,
});
const jobs = [
  ready(1, 'Northlight Energy', 'Working Student Data Analytics', 'Berlin, hybrid', 91, [skill('SQL', 'confirmed'), skill('Excel', 'confirmed'), skill('Power BI', 'learning', false)]),
  ready(2, 'Harbour Robotics', 'Operations Intern', 'Hamburg', 84, [skill('Python', 'confirmed'), skill('SQL', 'confirmed')]),
  ready(3, 'Kite Mobility', 'Junior Business Analyst', 'Remote, Germany', 78, [skill('SQL', 'confirmed'), skill('Tableau', 'denied', false)], { contact: null, contactNote: 'No verified hiring contact was found.' }),
  job(4, 'Fernway Foods', 'Supply Chain Working Student', 'Berlin', 'questions', { fit: fit(80, 'Good match. Two required skills are not on your list yet.', [skill('Excel', 'confirmed'), skill('SAP', 'unknown'), skill('Power Query', 'unknown')], ['Same kind of tasks as your internship']) }),
  job(5, 'Plainspoken Press', 'Data Editor', 'Remote', 'manual', { reason: 'This employer has a rule about AI: "Please write your application yourself, without AI tools." Write this application yourself.', fit: fit(72, 'Interesting, but you must write it yourself.', [skill('SQL', 'confirmed')], []) }),
  ...['Juniper Health', 'Atlas Rail', 'Copper & Pine', 'Seaglass Studio', 'Tandem Bikes', 'Mosaic Bank'].map((c, i) => job(10 + i, c, ['Data Analyst Intern', 'Process Improvement Student', 'BI Working Student'][i % 3], ['Berlin', 'Munich', 'Remote'][i % 3], 'applied', { appliedAt: day(i + 1), emailedAt: i % 2 ? day(i + 1) : undefined, fit: fit(75 + i * 2, 'Good match.', [skill('SQL', 'confirmed')], ['SQL and reporting']) })),
  job(20, 'Lantern Labs', 'Operations Analyst Intern', 'Berlin', 'interview', { appliedAt: day(8), fit: fit(88, 'Strong match.', [skill('SQL', 'confirmed'), skill('Python', 'confirmed')], ['Reports and automation']) }),
  job(21, 'Quarry Tech', 'Junior Data Analyst', 'Cologne', 'rejected', { appliedAt: day(9), fit: fit(70, 'Fair match.', [skill('SQL', 'confirmed')], []) }),
  job(22, 'Summit Tax', 'Tax Assistant', 'Frankfurt', 'low', { fit: fit(31, 'The job needs fluent German and tax training.', [skill('DATEV', 'denied')], [], ['German C1 is required']) }),
];
const skills = [['SQL', 'yes'], ['Python', 'yes'], ['Excel', 'yes'], ['Power BI', 'learning'], ['Tableau', 'no'], ['DATEV', 'no']].map(([name, level]) => ({ name, level, evidence: 'Operations Intern, Birch Logistics' }));
writeFileSync(join(folder, 'state.json'), JSON.stringify({
  onboarded: true, demo: true, jobs, skills,
  profile: { name: 'Alex Example', email: 'alex@example.com', city: 'Berlin', country: 'Germany', workPermit: 'EU citizen', languages: 'English C1, German B1' },
  targets: { roles: ['Data Analyst', 'Operations Intern'], countries: ['Germany'], cities: ['Berlin'] },
  settings: { ai: { provider: '' }, mail: { mode: 'draft' } },
  log: [{ at: day(0), text: 'Searched 64 job boards: 17 new job(s).' }, { at: day(0), text: 'Run finished: 11 job(s) read, 3 ready for your review.' }],
}, null, 2));
writeFileSync(join(folder, 'cv.md'), '# Alex Example\n\n## Experience\n\n### Birch Logistics — Hamburg\n**Operations Intern**\n03/2025 - 09/2025\n- Built a weekly SQL report used by 4 depots.\n- Cut manual order checks from 6 hours to 2 hours a week.\n\n## Education\n\n### Example University\nB.Eng. Industrial Engineering, 2022 - 2026\n');
// A very small valid PDF, so the CV link works without the engine.
const text = 'BT /F1 20 Tf 72 760 Td (Alex Example - demo CV) Tj ET';
for (const n of [1, 2, 3]) {
  const parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${text.length}>>stream\n${text}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let pdf = '%PDF-1.4\n';
  const at = parts.map((p, i) => { const pos = pdf.length; pdf += `${i + 1} 0 obj${p}endobj\n`; return pos; });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  writeFileSync(join(folder, 'output', `demo${n}.pdf`), pdf);
}
const { start } = await import('../src/server.mjs');
const server = await start({ port: Number(process.env.PORT) || 4322 });
console.log(`Demo with invented data: http://localhost:${server.address().port}\nPress Ctrl+C to stop.`);
