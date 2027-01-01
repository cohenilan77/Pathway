import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, COUNTRIES_HELD, heldIn, schoolsWith } from '../catalog/data.js';
import { matchBachelors } from '../catalog/index.js';
import { FIELD_QUESTION, matchPrograms, programList, programNotes } from '../catalog/program-list.js';
import { searchPrograms } from '../agents/tools/search.js';
import { allowedPrograms, placeOf } from '../exclusions.js';
import { normalizeProgramList } from '../program-normalizer.js';
import { schoolRows } from '../platform-view.js';
import { keepWhatIsMissing, pack, pageKind, unpack } from '../../scripts/catalog/build.mjs';
import { readAddress, readLink } from '../../scripts/catalog/titles.mjs';
import { translator } from '../../src/i18n/translate.js';
import es from '../../src/i18n/es.js'; import fr from '../../src/i18n/fr.js'; import pt from '../../src/i18n/pt.js';
import he from '../../src/i18n/he.js'; import ar from '../../src/i18n/ar.js'; import zh from '../../src/i18n/zh.js';

const grad = (degree, specialism, targetCountries, more = {}) => ({ category: 'Graduate', degree, specialism, targetCountries, ...more });

test('the school file holds every country and every kind of degree', () => {
  const { schools, titles, degrees, fields, langs, sources } = catalog();
  assert.deepEqual([...new Set(schools.map(school => school.c))].sort(), [...COUNTRIES_HELD].sort());
  for (const country of COUNTRIES_HELD.filter(name => name !== 'USA')) assert.ok(schools.filter(school => school.c === country).length <= 100, country);
  assert.equal(new Set(schools.map(school => school.id)).size, schools.length);
  for (const kind of 'bmaeljpdr') assert.ok(schoolsWith(kind).length >= 20, kind);
  assert.ok(heldIn('USA', 'r') > 7000 && heldIn('UK', 'm') > 4000 && heldIn('Germany', 'm') > 2000);
  for (const school of schools) for (const [title, kind, degree, about, lang, source] of school.p) {
    assert.ok(titles[title] && 'bmaeljpdr'.includes(kind) && degrees[degree] != null && langs[lang] && sources[source] && about.length && about.every(at => fields[at]), school.n);
  }
});

test('each graduate degree gets a list of that degree, in the places asked for', () => {
  const asks = [[grad('LLM', 'Human rights', ['UK']), /LLM/], [grad('JD', '', ['USA']), /JD/], [grad('MD', '', ['Italy']), /Medicine/], [grad('MPP', '', ['USA']), /./], [grad('PhD', 'Neuroscience', ['USA']), /PhD/],
    [grad('MSc', 'Data science', ['Germany']), /^M/], [grad('MA', 'Journalism', ['UK']), /^M/], [grad('Executive MBA', '', ['UK']), /Executive MBA/]];
  for (const [profile, group] of asks) {
    const { programs } = programList(profile);
    assert.ok(programs.length >= 6, profile.degree);
    assert.equal(new Set(programs.map(item => item.name)).size, programs.length);
    for (const item of programs) {
      assert.match(item.programGroup, group, `${item.name}: ${item.program}`);
      assert.equal(placeOf(item, profile.targetCountries), 'inside', item.name);
      assert.ok(item.levelUnset || item.tier); assert.equal(item.fit, null);
      assert.match(item.costLine, /^Cost not known yet/);
    }
  }
});

test('the subject decides, and a close one says it is only close', () => {
  for (const item of programList(grad('MSc', 'Artificial intelligence', ['UK'])).programs.slice(0, 6)) assert.match(item.program, /Artificial Intelligence|\bAI\b/i);
  const names = subject => programList(grad('PhD', subject, ['USA'])).programs.map(item => item.program).join();
  assert.notEqual(names('Economics'), names('Chemistry'));
  for (const item of programList(grad('MA', 'International relations', ['France']))?.programs || []) assert.ok(/international|politi/i.test(item.program) || /closest program/.test(item.notes), item.program);
});

test('equal matches are not always the same schools', () => {
  const schools = subject => programList(grad('PhD', subject, ['USA'])).programs.map(item => item.name);
  const lists = ['Economics', 'Chemistry', 'History', 'Physics'].map(schools);
  assert.ok(new Set(lists.flat()).size > 24);
});

test('a missing subject is asked for once, and a place the file does not reach is left to the advisor', () => {
  assert.deepEqual(programList(grad('MSc', '', ['UK'])), { ask: true });
  assert.match(FIELD_QUESTION, /\?$/);
  assert.equal(programList(grad('MSc', 'Computer science', ['Israel'])), null);
  assert.equal(programList(grad('MSc', 'Computer science', ['Canada'])), null);
});

test('a country ruled out stays out, and Delaware is not Germany', () => {
  const { programs } = programList(grad('MSc', 'Public health', ['Europe'], { excludedCountries: ['UK'] }));
  assert.ok(programs.every(item => placeOf(item, ['UK']) !== 'inside'));
  assert.equal(allowedPrograms(programs, ['UK']).length, programs.length);
  assert.equal(placeOf({ location: 'Newark, DE' }, ['Germany']), 'outside');
  assert.equal(placeOf({ location: 'Berlin, DE' }, ['Germany']), 'inside');
});

test('the teaching language is always said outside English-speaking countries', () => {
  for (const country of ['Germany', 'France', 'Spain', 'Italy', 'Netherlands', 'Poland', 'Sweden']) {
    for (const item of matchPrograms(grad('MSc', 'Economics', [country])).programs) assert.match(item.notes, /Taught in [A-Z]|May be taught in [A-Z]/, `${country} ${item.name}`);
  }
});

test('undergraduates get European countries beyond the priced ones', () => {
  for (const [major, country] of [['Medicine', 'Poland'], ['Economics', 'Spain'], ['Computer science', 'Germany'], ['Architecture', 'Italy']]) {
    const { programs } = matchBachelors({ category: 'Undergraduate', grade: '12', gpa: 3.5, intendedMajor: major, countries: [country] });
    assert.ok(programs.length >= 5, country);
    for (const item of programs) { assert.equal(placeOf(item, [country]), 'inside'); assert.match(item.notes, /aught in/); }
  }
  for (const item of matchBachelors({ category: 'Undergraduate', grade: '12', intendedMajor: 'Medicine', countries: ['UK'] }).programs) assert.match(item.notes, /Medicine/, item.name);
});

test('the advisor’s own search reads the same file and makes up no numbers', async () => {
  const found = await searchPrograms({ keywords: ['robotics'], country: 'UK', degree: 'MSc', limit: 5 });
  assert.equal(found.length, 5);
  for (const item of found) { assert.match(item.name, /robot/i); assert.equal(item.country, 'UK'); assert.ok(!('avgGpa' in item) && !('ranking' in item)); }
  assert.ok((await searchPrograms({ keywords: ['Bocconi'], limit: 50 })).every(item => /Bocconi/.test(item.school)));
});

test('the card gets the program, the reasons and the page', () => {
  const profile = grad('LLM', 'Human rights', ['UK']);
  const rows = schoolRows({ programs: normalizeProgramList(programList(profile).programs), profile });
  assert.ok(rows.every(row => row.facts.some(fact => fact.startsWith('Program: ')) && /^https?:/.test(row.page)));
});

test('everything a list says is there in every language', () => {
  const said = new Set();
  for (const profile of [grad('LLM', 'Tax', ['USA']), grad('LLM', 'Human rights', ['UK']), grad('MSc', 'Physics', ['Spain', 'Belgium'], { studyBudget: { amount: 20000, currency: 'EUR', per: 'year' } }), grad('MD', '', ['Poland', 'Croatia']), grad('PhD', 'Physics', ['Spain']), grad('MA', 'International relations', ['France']), grad('MSc', 'Economics', ['Finland', 'Austria'])]) {
    const list = matchPrograms(profile); if (!list?.programs) continue;
    for (const line of ['Here are programs to start with. Add the ones you like.', ...programNotes(list, profile)]) said.add(line);
    for (const item of list.programs) { item.facts.forEach(fact => said.add(fact)); said.add(item.costLine); }
  }
  assert.ok(said.size > 30);
  for (const pack of [es, fr, pt, he, ar, zh]) { const t = translator(pack); for (const line of said) assert.notEqual(t(line) ?? line, line, line); }
});

test('an update never loses a country that was not read properly', () => {
  const school = (name, country, count) => ({ id: name, name, country, location: country, home: `https://${name}.test`, rank: 1, programs: Array.from({ length: count }, (_, at) => ({ title: `Physics ${at}`, kind: 'm', degree: 'MSc', fields: ['physics'], lang: 'en', source: 'site', years: 2, graduates: 0, url: `https://${name}.test/p${at}` })) });
  const held = [school('a', 'Spain', 50), school('b', 'Italy', 50)];
  const { schools, kept } = keepWhatIsMissing([school('a2', 'Spain', 10), school('b2', 'Italy', 60)], held);
  assert.deepEqual(schools.map(item => item.id), ['b2', 'a'].sort((x, y) => schools.findIndex(s => s.id === x) - schools.findIndex(s => s.id === y)));
  assert.equal(kept.length, 1); assert.match(kept[0], /^Spain: kept 50/);
  assert.deepEqual(unpack(pack(held)), held);
});

test('a page is read as a program only when it plainly is one', () => {
  assert.deepEqual(readAddress('https://www.x.ac.uk/courses/msc-data-science'), { title: 'Data Science', level: 'm', degree: 'MSc', fields: ['data'] });
  assert.equal(readAddress('https://www.ku.dk/studies/masters/bioinformatics').level, 'm');
  assert.equal(readLink('https://www.ulisboa.pt/en/curso/licenciatura/economics', 'Economics').level, 'b');
  for (const page of ['https://www.x.ac.uk/news/msc-student-wins-prize', 'https://www.x.ac.uk/people/dina-dogan-mba', 'https://www.x.ac.uk/studies/masters/how-to-apply']) assert.equal(readAddress(page), null, page);
});

test('a degree taken straight from school is never shown as a master’s', () => {
  assert.equal(pageKind('/study/undergraduate/2026/computer-science/meng-computer-science/', 'Computer Science', 'm', 'gb'), 'b');
  assert.equal(pageKind('https://www.undergraduate.study.cam.ac.uk/courses/computer-science-ba-hons-meng', 'Computer Science', 'm', 'gb'), 'b');
  assert.equal(pageKind('/courses/computer-science-bsc-meng-hons', 'Computer Science', 'm', 'gb'), 'b');
  assert.equal(pageKind('/study/postgraduate/engineering-management-meng', 'Engineering Management', 'm', 'ie'), 'm');
  assert.equal(pageKind('/alle-opleidingen/bachelor-en-masteropleidingen/master-biologie', 'Biologie', 'm', 'be'), 'm');
  assert.equal(pageKind('/study/postgraduate-taught/courses/history-ma', 'History', 'm', 'gb'), 'm');
  for (const subject of ['Computer science', 'Physics', 'Chemistry', 'Mechanical engineering', 'Mathematics']) {
    const list = programList(grad('MSc', subject, ['UK']));
    for (const item of list.programs) assert.doesNotMatch(item.url, /undergrad|-hons|[-/](?:meng|msci|mmath|mphys)[-/]/i, `${item.name}: ${item.url}`);
  }
});

test('a page about a student or the news is not a program', () => {
  assert.equal(pageKind('/study/employability/msc-data-science-a-student', 'Data Science', 'm', 'gb'), null);
  assert.equal(pageKind('/law/postgraduate/testimonials/items/a-student-llm.html', 'Law', 'l', 'gb'), null);
  assert.equal(pageKind('https://courses.leeds.ac.uk/K308/history_ma', 'History', 'm', 'gb'), 'm');
  for (const school of catalog().schools) for (const row of school.p) assert.doesNotMatch(String(row[8] || ''), /\/(?:testimonials?|employability|newsroom|profiles|personen)\//i);
});

test('with a length asked for, an unknown length is said', () => {
  const list = programList(grad('MSc', 'Physics', ['UK'], { programYears: 1 }));
  assert.ok(list.programs.every(item => item.facts.some(fact => /long\.$|^Length not known yet\.$/.test(fact))));
});
