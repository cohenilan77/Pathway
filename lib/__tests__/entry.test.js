import test from 'node:test';
import assert from 'node:assert/strict';
import { schoolsWith } from '../catalog/data.js';
import { matchBachelors, matchMbas, mbas } from '../catalog/index.js';
import { programList } from '../catalog/program-list.js';
import { schoolLevel } from '../level.js';
import { normalizeProgramList } from '../program-normalizer.js';
import { schoolRows } from '../platform-view.js';
import { entryOf } from '../../scripts/catalog/entry.mjs';
import { pack, unpack, withEntry } from '../../scripts/catalog/build.mjs';
import { translator } from '../../src/i18n/translate.js';
import es from '../../src/i18n/es.js'; import fr from '../../src/i18n/fr.js'; import pt from '../../src/i18n/pt.js';
import he from '../../src/i18n/he.js'; import ar from '../../src/i18n/ar.js'; import zh from '../../src/i18n/zh.js';

test('a degree class is read only next to an entry heading', () => {
  const reads = [
    ['Entry requirements A UK 2:1 honours degree, or its equivalent', '2:1'], ['Typical offer Lower second-class UK honours degree (2:2)', '2:2'],
    ['Entry requirements A first or 2.1 (Honours) undergraduate degree', '2:1'], ['Minimum entry standard First-Class Honours with a substantial Computing component', 'First'],
    ['UK Degree requirements A 2:2 or above at undergraduate level', '2:2'], ['Entry requirements hold a good first-class UK degree (a minimum 2:1 or equivalent)', '2:1'],
    // Not a requirement.
    ['Study in our first-class facilities. 2:1 tutorials every week', ''], ['Entry requirements See below. Modules CONTEXTUAL STUDIES 2.12 and more', ''],
    ['Entry requirements are listed using UK classes i.e. first-class honours, upper second-class honours and lower second-class honours.', ''],
    ['Entry requirements In your first year you will study', ''],
  ];
  for (const [text, want] of reads) assert.equal(entryOf(text, 'm'), want, text);
});

test('A-level grades are read as the usual offer, not the lowered one', () => {
  const reads = [['Typical offer A-level standard offer: AAA A-level contextual offer: ABB', 'AAA'], ['Entry requirements A-level: BBB-CCC BTEC: DDM-DMM', 'BBB-CCC'], ['A level Typical offer A*AA A*AA in three A levels', 'A*AA'],
    ['Entry requirements A level: BBC View full requirements', 'BBC'], ['Entry requirements As seen on the BBC and CBBC', ''], ['Entry requirements Contextual offer BBB', ''], ['Entry requirements BTEC DDD', ''], ['Highers 1st sitting: AABB', '']];
  for (const [text, want] of reads) assert.equal(entryOf(text, 'b'), want, text);
});

test('what a program asks for survives a rebuild that did not read its page', () => {
  const school = entry => [{ id: 'a', name: 'A', country: 'UK', location: 'A, UK', home: 'https://a.test', rank: 1, programs: [{ title: 'Law', kind: 'l', degree: 'LLM', fields: ['law'], lang: 'en', source: 'site', years: 0, graduates: 0, url: 'https://a.test/law', ...(entry ? { entry } : {}) }] }];
  assert.deepEqual(unpack(pack(school('2:1'))), school('2:1'));
  assert.deepEqual(withEntry(school(), {}, school('2:1')), school('2:1'));
  assert.deepEqual(withEntry(school('2:1'), { 'https://a.test/law': '2:2' }, school('2:1')), school('2:2'));
  assert.deepEqual(withEntry(school('2:1'), { 'https://a.test/law': '' }, school('2:1')), school());
});

test('the school file holds what most UK programs ask for, in the forms the matcher reads', () => {
  for (const [kinds, form, least] of [['ml', /^(?:First|2:1|2:2)$/, 0.5], ['b', /^(?:A\*|[A-E]){3}(?:-(?:A\*|[A-E]){3})?$/, 0.35]]) {
    const all = schoolsWith(kinds).filter(school => school.country === 'UK').flatMap(school => school.programs);
    const asked = all.filter(item => item.entry);
    assert.ok(asked.length / all.length > least, `${kinds}: ${asked.length} of ${all.length}`);
    for (const item of asked) assert.match(item.entry, form);
  }
});

const uk = asks => ({ name: 'A', location: 'A, UK', programGroup: 'MSc', sourceTag: 'school_catalog', asks });
const grad = extra => ({ category: 'Graduate', degree: 'MSc', ...extra });
test('under the class asked for is a Reach, and meeting it sets no level', () => {
  assert.equal(schoolLevel(uk('2:1'), grad({ gpa: '2:2' })).level, 'stretch');
  for (const gpa of ['2:1', 'First class']) { const made = schoolLevel(uk('2:1'), grad({ gpa })); assert.equal(made.level, null); assert.match(made.reason, /^Your grades meet the 2:1/); }
  // A converted GPA is not a UK class.
  for (const gpa of [2.2, 2.1, 3.9]) { const made = schoolLevel(uk('2:1'), grad({ gpa })); assert.equal(made.level, null); assert.match(made.reason, /We cannot compare your grades with that/); }
  // An AI answer cannot bring its own requirement.
  assert.doesNotMatch(schoolLevel({ ...uk('2:1'), sourceTag: 'ai' }, grad({ gpa: '2:2' })).reason, /they ask for/);
});

test('A-levels are held against an A-level offer only', () => {
  const student = gpa => ({ category: 'Undergraduate', degree: 'Undergraduate', gpa });
  const course = { ...uk('AAB-ABB'), programGroup: 'Undergraduate' };
  assert.equal(schoolLevel(course, student('BBB at A level')).level, 'stretch');
  assert.match(schoolLevel(course, student('ABB')).reason, /^Your grades meet the AAB-ABB/);
  for (const gpa of [3.8, 'IB 36']) assert.match(schoolLevel(course, student(gpa)).reason, /cannot compare/);
  assert.doesNotMatch(schoolLevel({ ...course, asks: '112 UCAS points' }, student('ABB')).reason, /112/);
});

test('an MBA minimum is used only on the same test, and a missing score is not under it', () => {
  const program = { name: 'B', programGroup: 'MBA', sourceTag: 'school_catalog', minYears: 3, minGMAT: [600, 555] };
  const person = extra => ({ category: 'Graduate', degree: 'MBA', gpa: 3.5, workYears: 5, ...extra });
  const level = extra => schoolLevel(program, person(extra));
  assert.deepEqual([level({ workYears: 1 }).level, level({ workYears: 1 }).reason], ['stretch', 'They ask for at least 3 years of work.']);
  assert.equal(level({ gmat: 545 }).reason, 'Your GMAT is below the lowest they ask for.');
  for (const extra of [{ gmat: 560 - 5 }, { gmat: 600 }, {}, { gre: 290 }]) assert.notEqual(level(extra).reason, 'Your GMAT is below the lowest they ask for.');
});

test('MBA class figures are possible ones and name the page they are from', () => {
  const withFigures = mbas().filter(school => school.gmat || school.gre || school.gpa);
  assert.ok(withFigures.length >= 38, String(withFigures.length));
  for (const school of mbas()) {
    if (school.gmat) assert.ok(school.gmat >= 500 && school.gmat <= 760, school.name);
    if (school.gre) assert.ok(school.gre >= 300 && school.gre <= 335, school.name);
    if (school.gpa) assert.ok(school.gpa >= 3 && school.gpa <= 4, school.name);
    if (school.gre || school.gpa || school.minYears || school.minGmat) assert.match(school.entrySource, /^https:\/\//, school.name);
  }
  const rows = schoolRows({ programs: normalizeProgramList(matchMbas({ category: 'Graduate', degree: 'MBA', gpa: 3.5, workYears: 5, gmat: 700, targetCountries: ['USA'] }).programs), profile: grad({ degree: 'MBA', gpa: 3.5, workYears: 5, gmat: 700 }) });
  assert.ok(rows.some(row => row.entryPage) && rows.some(row => row.facts.some(fact => fact.startsWith('Class average: '))));
});

test('everything said about entry is there in every language', () => {
  const said = new Set(['See the class figures', 'Your GMAT is below the lowest they ask for.']);
  for (const asks of ['2:1', 'First']) for (const gpa of ['2:2', 'First class', 3.5]) said.add(schoolLevel(uk(asks), grad({ gpa })).reason);
  for (const gpa of ['BBB', 'AAA', 'predicted AAA', 3.5]) said.add(schoolLevel({ ...uk('AAB'), programGroup: 'Undergraduate' }, { category: 'Undergraduate', gpa }).reason);
  for (const item of programList(grad({ specialism: 'Computer science', targetCountries: ['UK'] })).programs) item.facts.forEach(fact => said.add(fact));
  for (const item of matchMbas(grad({ degree: 'MBA' })).programs) item.facts.filter(fact => /^(?:Class average|People here|They ask)/.test(fact)).forEach(fact => said.add(fact));
  assert.ok([...said].some(text => text.startsWith('Asks for a')) && [...said].some(text => text.startsWith('Class average')));
  for (const words of [es, fr, pt, he, ar, zh]) { const t = translator(words); for (const line of said) { const made = t(line) ?? line; assert.notEqual(made, line, line); assert.doesNotMatch(made, /undefined/); } }
});

test('UK bachelor’s and master’s lists show what is asked for', () => {
  const school = matchBachelors({ category: 'Undergraduate', grade: '12', gpa: 'AAB', intendedMajor: 'Economics', countries: ['UK'] }).programs;
  assert.ok(school.filter(item => item.asks).length >= 3);
  assert.ok(school.every(item => item.tierLabel !== 'Likely'));
  assert.ok(programList(grad({ gpa: '2:2', specialism: 'Economics', targetCountries: ['UK'] })).programs.some(item => item.asks));
});
