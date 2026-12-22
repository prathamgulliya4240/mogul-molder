// Checks a generated CV or email against the user's own facts, without any AI.
const fold = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();
const compact = (s) => fold(s).replace(/[^\p{L}\p{N}+#]+/gu, '');
export const numbers = (text) => (fold(text).match(/\d[\d.,]*/g) || []).map((n) => n.replace(/[.,]+$/, '').replace(/,(?=\d{3}\b)/g, ''));

export function checkFacts({ cv, extra = '' }, skills, master) {
  const problems = [];
  const facts = compact(master);
  const known = new Set(numbers(master));
  const allowed = new Set([...known, ...numbers(extra)]);
  const confirmed = new Map(skills.map((k) => [compact(k.name), k.level]));

  for (const job of cv.experience) {
    if (!facts.includes(compact(job.company))) problems.push(`Employer "${job.company}" is not in your master CV.`);
    if (!facts.includes(compact(job.title))) problems.push(`Job title "${job.title}" is not in your master CV.`);
    if (job.period && !facts.includes(compact(job.period))) problems.push(`Period "${job.period}" for ${job.company} is not in your master CV.`);
  }
  for (const item of cv.education) {
    if (!facts.includes(compact(item.school))) problems.push(`School "${item.school}" is not in your master CV.`);
    if (!facts.includes(compact(item.degree))) problems.push(`Degree "${item.degree}" is not in your master CV.`);
  }
  for (const item of cv.projects) if (!facts.includes(compact(item.name))) problems.push(`Project "${item.name}" is not in your master CV.`);
  for (const group of cv.skills) {
    for (const skill of group.items) {
      const learning = /\s*\((?:currently )?learning\)$/i.test(skill);
      const level = confirmed.get(compact(skill.replace(/\s*\((?:currently )?learning\)$/i, '')));
      if (level === 'yes' || (level === 'learning' && learning)) continue;
      problems.push(level === 'learning' ? `"${skill}" must be marked as learning.` : `Skill "${skill}" is not one you confirmed.`);
    }
  }
  const written = [cv.headline, cv.summary, ...cv.experience.flatMap((j) => j.bullets), ...cv.projects.flatMap((j) => j.bullets), ...cv.education.map((e) => e.details)].join('\n');
  for (const n of new Set(numbers(written))) if (!known.has(n)) problems.push(`The number ${n} in the CV is not in your master CV.`);
  return { problems, allowed };
}

export function checkLetter(text, allowed) {
  return [...new Set(numbers(text))].filter((n) => !allowed.has(n)).map((n) => `The number ${n} in the letter or email is not in your master CV or the posting.`);
}
