import test from 'node:test';
import assert from 'node:assert/strict';
import { matchBachelors, matchMbas, mbas } from '../catalog/index.js';
import { listNotes } from '../catalog/match.js';
import { matchPrograms } from '../catalog/program-list.js';
import { schoolsWith } from '../catalog/data.js';
import { es, fr, pt, he, ar, zh } from '../../src/i18n/catalog.js';

// Twenty made-up people. The first is like a user whose list was far too weak.
const grad = (degree, extra) => ({ category: 'Graduate', degree, targetCountries: ['USA'], ...extra });
const teen = extra => ({ category: 'Undergraduate', degree: 'Undergraduate', grade: '12', countries: ['USA'], ...extra });
const mba = extra => matchMbas(grad('MBA', extra)).programs;
const held = new Map(mbas().map(school => [school.name, school]));
const has = (list, pattern) => list.some(item => pattern.test(item.name));
const count = (list, label) => list.filter(item => item.tierLabel === label).length;
const blank = item => !item.admitRate && !held.get(item.name).gmat && !held.get(item.name).gre && !held.get(item.name).gpa && !/^(?:Selective|Target|Reach)$/.test(item.tierLabel);

test('strong MBA candidates get leading programs, and a mix', () => {
  const people = [{ gpa: '91.6/100', gmat: 750, workYears: 6, leadershipEvidence: 'Led a team of 11' }, { gpa: '91.6/100', gmat: 750, workYears: 11 }, { gpa: 3.8, gmat: 750, workYears: 6 }, { gpa: 3.8, gre: 330, workYears: 5 }];
  for (const person of people) {
    const list = mba(person); const told = JSON.stringify(person);
    assert.equal(list.length, 12, told);
    assert.ok(has(list, /Harvard/) && has(list, /Stanford/), told);
    assert.ok(list.filter(item => /Kellogg|Booth|Yale|Tuck|Stern|Sloan|Columbia|Wharton|Haas/.test(item.name)).length >= 4, told);
    assert.ok(!has(list, /Presidio|Florida|Rochester|Babson/), told);
    assert.ok(count(list, 'Reach') >= 2 && count(list, 'Reach') <= 4, told);
    assert.ok(list.filter(blank).length <= 1, told);
  }
  assert.ok(count(mba(people[0]), 'Target') >= 5);
});

test('an MBA candidate without a test still gets leading programs, and no level is made up', () => {
  const list = mba({ gpa: 3.7, workYears: 6 });
  assert.ok(list.filter(item => /Kellogg|Booth|Yale|Tuck|Stern|Wharton|Haas/.test(item.name)).length >= 4);
  assert.equal(count(list, 'Target'), 0);
});

test('a middle or weak MBA candidate gets other programs, most of them near', () => {
  const middle = mba({ gpa: 3.4, gmat: 680, workYears: 5 }); const weak = mba({ gpa: 3, gmat: 580, workYears: 3 });
  assert.ok(count(middle, 'Target') >= 5 && !has(middle, /Harvard|Stanford/));
  assert.ok(!has(weak, /Harvard|Stanford|Wharton|Sloan|Booth|Haas|Columbia/));
});

test('a budget still holds, and price leads only when one is given', () => {
  const budget = { amount: 70000, currency: 'EUR', per: 'total' };
  const profile = grad('MBA', { gpa: 3.5, gmat: 680, workYears: 5, targetCountries: ['Europe'], studyBudget: budget });
  assert.ok(matchMbas(profile).programs.length && matchMbas(profile).programs.every(item => !item.overBudget));
  const notes = extra => listNotes(matchMbas(grad('MBA', extra))).join(' ');
  assert.match(notes({}), /Lower prices come first/);
  const near = 'Schools close to your strength come first. Tell me your goal after the MBA and I will sort by that too.';
  assert.ok(notes({ gpa: 3.5, gmat: 680, workYears: 5 }).includes(near));
  for (const say of [es, fr, pt, he, ar, zh]) for (const line of near.split(/(?<=\.) /)) assert.ok(say.words[line] && say.words[line] !== line, line);
});

test('bachelor lists follow the student: harder colleges for stronger ones', () => {
  const people = [{ gpa: 3.95, satScore: 1550 }, { gpa: 3.7, satScore: 1400 }, { gpa: 3.3, satScore: 1200 }, { gpa: 2.5, satScore: 950 }];
  const rates = people.map((person) => {
    const list = matchBachelors(teen({ intendedMajor: 'Business', ...person })).programs.map(item => item.admitRate).filter(Boolean);
    return list.reduce((sum, rate) => sum + rate, 0) / list.length;
  });
  assert.deepEqual(rates, [...rates].sort((a, b) => a - b));
  const uk = matchBachelors(teen({ gpa: 'AAA', intendedMajor: 'Economics', countries: ['UK'] })).programs;
  assert.ok(has(uk, /Cambridge|London School of Economics/) && has(uk, /Warwick|Bristol|Manchester/));
});

test('master’s, law and doctoral lists follow the student too', () => {
  const ranks = new Map(schoolsWith('mplrj').map(school => [`${school.name}|${school.country}`, school.rank]));
  const leading = (profile) => {
    const { programs } = matchPrograms(profile); assert.equal(programs.length, 12);
    return programs.filter(item => { const rank = ranks.get(`${item.name}|${/UK$/.test(item.location) ? 'UK' : 'USA'}`); return rank && rank <= (/UK$/.test(item.location) ? 12 : 40); }).length;
  };
  const pairs = [
    [grad('MSc', { gpa: 3.9, specialism: 'Computer science' }), grad('MSc', { gpa: 2.9, specialism: 'Computer science' })],
    [grad('LLM', { gpa: 3.8, workYears: 3 }), grad('LLM', { gpa: 2.8 })],
    [grad('MSc', { gpa: 'First', specialism: 'Economics', targetCountries: ['UK'] }), grad('MSc', { gpa: '2:2', specialism: 'Economics', targetCountries: ['UK'] })],
    [grad('PhD', { gpa: 3.9, researchField: 'Biology', research: 'Two years in a lab', publications: ['Published journal paper'] }), grad('PhD', { gpa: 3, researchField: 'Biology' })],
  ];
  for (const [strong, weak] of pairs) assert.ok(leading(strong) >= leading(weak) + 3, `${strong.degree} ${leading(strong)} ${leading(weak)}`);
});
