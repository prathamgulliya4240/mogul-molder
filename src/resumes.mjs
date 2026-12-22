import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { getState, save } from './store.mjs';
import { inWorkspace } from './paths.mjs';

export const TYPES = ['.pdf', '.docx', '.md', '.txt'];
const MAX_BYTES = 15 * 1024 * 1024;

export async function extractText(buffer, type) {
  if (type === '.pdf') {
    const { extractText: pdfText, getDocumentProxy } = await import('unpdf');
    const { totalPages, text } = await pdfText(await getDocumentProxy(new Uint8Array(buffer)), { mergePages: false });
    return { text: text.join('\n\n'), pages: totalPages };
  }
  if (type === '.docx') {
    const { default: mammoth } = await import('mammoth');
    return { text: (await mammoth.extractRawText({ buffer })).value, pages: null };
  }
  return { text: buffer.toString('utf8'), pages: null };
}

export async function addResume({ name, data }) {
  const type = extname(String(name || '')).toLowerCase();
  if (!TYPES.includes(type)) throw new Error('Use a PDF, DOCX, MD or TXT file.');
  const buffer = Buffer.from(String(data || ''), 'base64');
  if (!buffer.length) throw new Error('The file is empty.');
  if (buffer.length > MAX_BYTES) throw new Error('The file is larger than 15 MB.');
  let result;
  try { result = await extractText(buffer, type); } catch (error) { throw new Error(`This file could not be read: ${error.message}`); }
  if (result.text.trim().length < 80) throw new Error('No text was found in this file. It may be a scan: export it again from Word or Google Docs.');
  // The stored name is ours, so a strange file name can never point outside the folder.
  const id = randomUUID().slice(0, 8);
  mkdirSync(inWorkspace('resumes'), { recursive: true });
  writeFileSync(inWorkspace('resumes', `${id}${type}`), buffer);
  writeFileSync(inWorkspace('resumes', `${id}.extracted.txt`), result.text);
  const resume = { id, type, name: String(name).split(/[\\/]/).pop().slice(0, 120), pages: result.pages, words: result.text.trim().split(/\s+/).length };
  getState().resumes.push(resume);
  save();
  return resume;
}

export function removeResume({ id }) {
  const s = getState();
  const resume = s.resumes.find((r) => r.id === id);
  if (!resume) throw new Error('This resume is not in the list.');
  rmSync(inWorkspace('resumes', `${resume.id}${resume.type}`), { force: true });
  rmSync(inWorkspace('resumes', `${resume.id}.extracted.txt`), { force: true });
  s.resumes = s.resumes.filter((r) => r !== resume);
  save();
}

export const resumeText = (resume) => readFileSync(inWorkspace('resumes', `${resume.id}.extracted.txt`), 'utf8');
