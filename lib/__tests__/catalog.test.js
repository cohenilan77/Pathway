import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { bachelors, matchBachelors, matchMbas, mbas } from '../catalog/index.js';
import { listNotes, matchSchools } from '../catalog/match.js';
import { mbaList } from '../catalog/mba-list.js';
import { inUsd } from '../catalog/money.js';
import { subjectsOf } from '../catalog/subjects.js';
import { placeOf } from '../exclusions.js';
import { fixedReply } from '../fixed-turns.js';
import { firstRows, schoolRows } from '../platform-view.js';
import { normalizeProgramList } from '../program-normalizer.js';
import { shownFromAdvisor } from '../shown-text.js';

const BACHELORS = bachelors(); const MBAS = mbas();
const DANA = { category: 'Graduate', degree: 'MBA', gmat: 745, gpa: 3.85, workYears: 6, targetCountries: ['Europe'], programYears: 1, studyBudget: { amount: 90000, currency: 'EUR', per: 'total' }, postMbaGoal: 'Build a climate finance company' };
const NOA = { category: 'Undergraduate', grade: '12', gpa: 3.95, satScore: 1530, intendedMajor: 'Environmental engineering and oceans', countries: ['UK', 'Netherlands', 'USA'], sizeTier: 'small', affordabilityPreference: 'financial aid', studyBudget: { amount: 25000, currency: 'USD', per: 'year' } };

test('every school has a name, a place the app can read, and a page to check', () => {
  for (const school of [...BACHELORS, ...MBAS]) {
    assert.ok(school.name && school.location, school.name);
    assert.match(String(school.source || school.url || school.courses?.[0]?.source), /^https:\/\//, school.name);
    for (const cost of [school.cost, ...(school.courses || []).map(course => course.cost)].filter(Boolean)) assert.ok(inUsd(cost.amount, cost.currency) > 2000 && inUsd(cost.amount, cost.currency) < 300000, `${school.name} ${cost.amount}`);
  }
  assert.ok(BACHELORS.length > 850 && MBAS.length > 80);
  const names = BACHELORS.map(school => `${school.name}|${school.location}`);
  assert.equal(new Set(names).size, names.length);
});

test('an MBA list holds the place, the length and the budget', () => {
  const { programs } = matchMbas(DANA);
  assert.equal(programs.length, 12);
  for (const program of programs) {
    assert.equal(placeOf(program, ['Europe']), 'inside', program.name);
    const school = MBAS.find(item => item.name === program.name);
    assert.ok(!school.months || school.months <= 15, program.name);
    if (school.cost?.per === 'total') assert.ok(inUsd(school.cost.amount, school.cost.currency) <= inUsd(90000, 'EUR'), program.name);
    if (!school.cost) assert.match(program.costLine, /^Cost not known yet/);
  }
  assert.ok(programs.slice(0, 4).every(program => program.facts.some(fact => /finance|sustainability/i.test(fact))));
});

test('a school that costs too much is only shown when aid was asked for, and says so', () => {
  const withAid = matchBachelors(NOA);
  assert.ok(withAid.above > 0);
  for (const program of withAid.programs.filter(item => item.overBudget)) assert.match(program.facts[0], /Above your budget/);
  const without = matchBachelors({ ...NOA, affordabilityPreference: undefined });
  assert.ok(without.programs.every(item => !item.overBudget));
  for (const place of NOA.countries) assert.ok(withAid.programs.some(item => placeOf(item, [place]) === 'inside'), place);
});

test('different wishes give different lists', () => {
  const names = profile => matchBachelors({ category: 'Undergraduate', grade: '11', satScore: 1400, gpa: 3.7, ...profile }).programs.map(item => item.name);
  const lists = [names({ intendedMajor: 'Computer Science' }), names({ intendedMajor: 'Nursing' }), names({ intendedMajor: 'Film' }), names({ intendedMajor: 'Computer Science', sizeTier: 'small' })];
  for (const list of lists) assert.equal(list.length, 12);
  for (let a = 0; a < lists.length; a += 1) for (let b = a + 1; b < lists.length; b += 1) assert.ok(lists[a].filter(name => lists[b].includes(name)).length < 7);
});

test('an electrical course does not stand in for environmental engineering', () => {
  const course = (title, subject = 'engineering') => ({ name: title, location: 'Delft, Netherlands', source: 'https://a.test', courses: [{ title, subject }] });
  const { programs } = matchSchools([course('Electrical Engineering'), course('Civil Engineering')], { category: 'Undergraduate', intendedMajor: 'Environmental engineering' });
  assert.deepEqual(programs.map(item => item.name), ['Civil Engineering']);
  assert.deepEqual(subjectsOf('Environmental engineering and oceans'), ['environmental_engineering', 'marine']);
});

test('nursing is not answered with medicine, and a tight price comes before an unknown one', () => {
  const nursing = matchBachelors({ category: 'Undergraduate', grade: '12', intendedMajor: 'Nursing', countries: ['UK'] }).programs;
  assert.ok(nursing.length);
  for (const item of nursing) assert.match(item.facts.join(' '), /Nurs/, item.name);
  const uk = matchMbas({ category: 'Graduate', degree: 'MBA', targetCountries: ['UK'], studyBudget: { amount: 40000, currency: 'GBP', per: 'total' } }).programs;
  const priced = uk.map(item => !item.unknown.includes('cost'));
  assert.ok(priced[0] && priced.lastIndexOf(true) < priced.indexOf(false));
});

test('the limits hold for a whole degree, and what stands in the way is said', () => {
  const psychology = matchBachelors({ category: 'Undergraduate', grade: '12', intendedMajor: 'Psychology', countries: ['Europe'], studyBudget: { amount: 30000, currency: 'EUR', per: 'total' } });
  for (const item of psychology.programs) assert.match(item.costLine, /^Cost not known/, item.name);
  const profile = { category: 'Graduate', degree: 'MBA', targetCountries: ['UK'], studyBudget: { amount: 20000, currency: 'GBP', per: 'total' } };
  assert.match(listNotes(matchMbas(profile), profile).join(' '), /and 0 fit what you asked for\. \d+ more cost more than your budget\. The lowest price is £[\d,]+ at /);
  const weak = matchBachelors({ category: 'Undergraduate', grade: '12', intendedMajor: 'Business', gpa: 2.3 }).programs;
  assert.ok(weak.every(item => item.admitRate == null || item.admitRate >= 30));
  assert.deepEqual(subjectsOf('Law'), []);
  const law = matchBachelors({ category: 'Undergraduate', grade: '12', intendedMajor: 'Law', countries: ['Netherlands'] }).programs;
  for (const item of law) { assert.match(item.facts.join(' '), /Course: [^.]*Law/); assert.match(item.costLine, /^Tuition |^Cost not/); }
});

test('someone undecided gets room to choose, not famous names, and one school is listed once', () => {
  const { programs } = matchBachelors({ category: 'Undergraduate', grade: '12', intendedMajor: 'Undecided' });
  assert.ok(programs.every(item => /You can choose from \d+ of the \d+ subject areas/.test(item.facts.join(' '))));
  assert.ok(programs.filter(item => item.tier === 'stretch' || item.admitRate < 10).length <= 4);
  const us = matchMbas({ category: 'Graduate', degree: 'MBA', targetCountries: ['USA'] });
  const schools = us.programs.map(item => MBAS.find(school => school.name === item.name)).map(school => school.of || school.name);
  assert.equal(new Set(schools).size, schools.length);
  assert.match(listNotes(us).join(' '), /Lower prices come first\. Tell me your goal after the MBA/);
});

test('when nothing fits, the reason and the lowest price are said and no limit is loosened', () => {
  const profile = { ...DANA, targetCountries: ['Italy'], studyBudget: { amount: 5000, currency: 'EUR', per: 'total' } };
  const found = matchMbas(profile);
  assert.deepEqual(found.programs, []);
  assert.match(listNotes(found, profile).join(' '), /^None of the \d+ MBA programs I hold fits everything you asked for\. \d+ cost more than your budget\. .*The lowest price is €[\d,]+ at .+ MBA\. Tell me what can change/);
});

test('other formats, other degrees and places with too few schools are left to the advisor', () => {
  assert.equal(mbaList({ ...DANA, degree: 'Executive MBA' }), null);
  assert.equal(mbaList({ ...DANA, studyFormat: 'part-time' }), null);
  assert.equal(mbaList({ ...DANA, degree: 'MPP' }), null);
  assert.equal(mbaList({ ...DANA, targetCountries: ['Israel'] }), null);
  assert.ok(mbaList(DANA).programs.length);
});

test('the card keeps the match order however the list was saved: inside the budget first', () => {
  const { programs } = matchBachelors(NOA);
  const rows = schoolRows({ programs: normalizeProgramList([...programs].reverse()), profile: NOA });
  assert.deepEqual(rows.map(row => row.name), programs.map(program => program.name));
  assert.ok(rows.findIndex(row => row.overBudget) > rows.findLastIndex(row => !row.overBudget));
});

test('the card gets the reasons, the cost and the page', () => {
  const { programs } = matchMbas(DANA);
  const [row] = schoolRows({ programs, profile: DANA });
  assert.ok(row.facts.length && row.costLine && /^https:/.test(row.page));
});

test('each place asked for is among the first schools, and a question about it gets the count', () => {
  const profile = { ...NOA, studyBudget: undefined };
  const { programs } = matchBachelors(profile);
  const isIn = (row, place) => placeOf({ name: row.name, location: row.place }, [place]) === 'inside';
  const first = firstRows(schoolRows({ programs, profile }), isIn, NOA.countries);
  assert.equal(first.length, 6);
  for (const place of NOA.countries) assert.ok(first.some(row => isIn(row, place)), place);
  assert.match(fixedReply('I said UK and Netherlands too. Why are there no schools there?', [], { profile, programs }).reply, /^Your list has \d in the UK and \d in the Netherlands\. Tap See all/);
});

test('the chat keeps what the list could not do', () => {
  const found = matchBachelors(NOA);
  const said = shownFromAdvisor(`Based on grade 12, here's a starting list: 3 Reach. ${listNotes(found, NOA).join(' ')} Want to see why one is a Reach?`);
  for (const note of listNotes(found, NOA)) assert.ok(said.includes(note), note);
});

test('the big school data never reaches the browser', () => {
  const walk = dir => readdirSync(new URL(dir, import.meta.url), { withFileTypes: true }).flatMap(item => (item.isDirectory() ? walk(`${dir}${item.name}/`) : [`${dir}${item.name}`]));
  for (const file of walk('../../src/').filter(name => /\.jsx?$/.test(name))) assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /catalog\/(?:index|match|mba-list|program-list|data|us-colleges|europe|mbas)|catalog\.json/, file);
  // Nor through a file the browser shares with the server.
  const seen = new Set(); const queue = [new URL('../../src/main.jsx', import.meta.url).href];
  while (queue.length) {
    const file = queue.pop(); if (seen.has(file) || !/\.jsx?$/.test(file)) continue;
    seen.add(file);
    for (const [, next] of readFileSync(new URL(file), 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) queue.push(new URL(next, file).href);
  }
  assert.ok(seen.size > 50);
  assert.ok(![...seen].some(file => file.endsWith('lib/catalog/data.js')));
});

test('low grades get schools within reach, and strong ones keep their mix', () => {
  const list = (gpa, sat, extra = {}) => matchBachelors({ category: 'Undergraduate', degree: 'Undergraduate', grade: '12', gpa, ...(sat ? { sat } : {}), intendedMajor: 'Business', countries: ['USA'], ...extra }).programs;
  const safer = item => item.tier === 'safe' || (!item.tier && item.admitRate >= 80);
  for (const major of ['Business', 'Computer science', 'Psychology', 'Nursing', 'Biology']) for (const [gpa, sat] of [['2.3', ''], ['2.6', '950'], ['2.9', '1050'], ['3.3', '1200'], ['3.9', '1500']]) {
    const found = list(gpa, sat, { intendedMajor: major });
    assert.ok(found.filter(safer).length >= 3, `${major} ${gpa}`);
    if (Number(gpa) < 3) { assert.ok(found.filter(item => item.tier === 'stretch').length <= 2, `${major} ${gpa}`); assert.ok(found.every(item => item.admitRate == null || item.admitRate >= 30)); }
  }
  assert.ok(list('3.9', '1500').some(item => item.tier === 'stretch'));
});
