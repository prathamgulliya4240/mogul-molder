// Plain black-and-white, single-column CV that applicant tracking systems can read.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bullets = (items) => (items?.length ? `<ul>${items.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : '');
const section = (title, body) => (body ? `<section><h2>${title}</h2>${body}</section>` : '');
const entry = (left, right, sub, body) => `<div class="entry"><div class="row"><strong>${esc(left)}</strong><span>${esc(right)}</span></div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}${body}</div>`;

export function cvHtml(cv, profile) {
  const contact = [[profile.city, profile.country].filter(Boolean).join(', '), profile.phone, profile.email, profile.linkedin, profile.github, profile.website].filter(Boolean);
  return `<!DOCTYPE html>
<html lang="${esc(cv.language || 'en')}"><head><meta charset="utf-8"><title>${esc(profile.name)} CV</title><style>
@page{margin:.6in}*{margin:0;padding:0;box-sizing:border-box;font-variant-ligatures:none}
body{font:11px/1.42 "Liberation Sans",Arial,Helvetica,sans-serif;color:#000;background:#fff}
h1{font-size:24px;text-align:center;font-weight:700}.head{text-align:center;font-size:12px;margin:2px 0}.contact{text-align:center;font-size:10px}
section{margin-top:10px}h2{font-size:11.5px;text-transform:uppercase;border-bottom:1px solid #000;margin-bottom:4px;break-after:avoid}
.entry{margin-bottom:6px}.row{display:flex;justify-content:space-between;gap:12px;break-after:avoid}.row span{white-space:nowrap}.sub{font-style:italic;break-after:avoid}
ul{padding-left:15px}li{margin-top:1px;break-inside:avoid}
</style></head><body><h1>${esc(profile.name)}</h1><p class="head">${esc(cv.headline)}</p><p class="contact">${contact.map(esc).join(' | ')}</p>
${section('Summary', cv.summary ? `<p>${esc(cv.summary)}</p>` : '')}
${section('Experience', cv.experience.map((j) => entry(j.company, j.period, [j.title, j.location].filter(Boolean).join(', '), bullets(j.bullets))).join(''))}
${section('Projects', cv.projects.map((p) => entry(p.name, p.period, '', bullets(p.bullets))).join(''))}
${section('Education', cv.education.map((e) => entry(e.school, e.period, e.degree, e.details ? `<p>${esc(e.details)}</p>` : '')).join(''))}
${section('Skills', cv.skills.filter((g) => g.items.length).map((g) => `<p><strong>${esc(g.group)}:</strong> ${esc(g.items.join(', '))}</p>`).join(''))}
${section('Certifications', cv.certifications.length ? `<p>${esc(cv.certifications.join(', '))}</p>` : '')}
${section('Languages', cv.languages.length ? `<p>${esc(cv.languages.join(', '))}</p>` : '')}
</body></html>`;
}
