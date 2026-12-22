import test from 'node:test';
import assert from 'node:assert/strict';
import { goodCv, MASTER } from './helpers.mjs';
import { checkFacts, checkLetter, numbers } from '../src/facts.mjs';

const skills = [{ name: 'SQL', level: 'yes' }, { name: 'Tableau', level: 'learning' }, { name: 'SAP', level: 'no' }];
const problems = (change) => { const cv = goodCv(); change(cv); return checkFacts({ cv }, skills, MASTER).problems; };

test('a true CV passes, also with other dashes', () => assert.deepEqual(problems(() => {}), []));
test('invented employer, title, dates, degree and number are caught', () => {
  assert.match(problems((c) => { c.experience[0].company = 'Google'; })[0], /Google/);
  assert.match(problems((c) => { c.experience[0].title = 'Head of Operations'; })[0], /Head of Operations/);
  assert.match(problems((c) => { c.experience[0].period = '01/2020 - 09/2025'; })[0], /Period/);
  assert.match(problems((c) => { c.education[0].degree = 'M.Sc. Physics'; })[0], /Degree/);
  assert.match(problems((c) => { c.experience[0].bullets = ['Saved 35% of costs.']; })[0], /35/);
});
test('only confirmed skills pass, and learning must be marked', () => {
  assert.match(problems((c) => { c.skills[0].items = ['SAP']; })[0], /SAP/);
  assert.match(problems((c) => { c.skills[0].items = ['Kubernetes']; })[0], /Kubernetes/);
  assert.match(problems((c) => { c.skills[0].items = ['Tableau']; })[0], /learning/);
  assert.deepEqual(problems((c) => { c.skills[0].items = ['Tableau (learning)']; }), []);
});
test('numbers in the letter must come from the CV or the posting', () => {
  assert.deepEqual(numbers('1,200 users in 2025.'), ['1200', '2025']);
  assert.equal(checkLetter('I led 12 people', new Set(['4'])).length, 1);
});
