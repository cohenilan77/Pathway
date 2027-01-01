import test from 'node:test';
import assert from 'node:assert/strict';
import { bachelors, matchBachelors, matchMbas } from '../catalog/index.js';
import { listNotes } from '../catalog/match.js';
import { matchPrograms, programNotes } from '../catalog/program-list.js';
import { ASKS_NOTE, PART_NAMES, STRENGTH, closeness, readinessNotes, readinessOf } from '../catalog/readiness.js';
import { subjectsOf } from '../catalog/subjects.js';
import { asksForNewList } from '../candidate-facts.js';
import { schoolLevel } from '../level.js';
import { shownFromAdvisor } from '../shown-text.js';
import { es, fr, pt, he, ar, zh } from '../../src/i18n/catalog.js';

const RICH = { courseDifficulty: 'The hardest classes', activities: ['Robotics club, 3 years', 'Debate, 2 years'], strongestActivity: 'Robotics club, 3 years', leadership: 'Founder and president of the robotics club', recommenders: 'A teacher who knows my work well', serviceAwards: 'National science award' };
const NONE = { courseDifficulty: 'Regular classes', activities: 'None', leadership: 'None', recommenders: 'None', serviceAwards: 'None' };
const student = extra => ({ category: 'Undergraduate', degree: 'Undergraduate', grade: '12', gpa: 3.3, sat: 1250, intendedMajor: 'Business', countries: ['USA'], ...extra });
const names = profile => matchBachelors(profile).programs.map(item => item.name);

test('the other parts never change a level', () => {
  const colleges = bachelors().filter(school => school.rate != null).filter((school, at) => at % 9 === 0);
  for (const gpa of [2.3, 3.3, 3.9]) for (const school of colleges) {
    const program = { name: school.name, sourceTag: 'school_catalog', admitRate: school.rate, medianSAT: school.sat };
    const level = extra => schoolLevel(program, student({ gpa, ...extra })).level;
    assert.equal(level(RICH), level({}), school.name);
    assert.equal(level(NONE), level({}), school.name);
  }
});

test('they do move the list: unknown sits between a confirmed none and strong', () => {
  const ready = extra => readinessOf(student(extra)).ready;
  assert.ok(ready(NONE) < ready({}) && ready({}) < ready(RICH));
  const rate = extra => { const rates = matchBachelors(student(extra)).programs.map(item => item.admitRate).filter(Boolean); return rates.reduce((sum, item) => sum + item, 0) / rates.length; };
  assert.ok(rate(RICH) < rate({}) && rate({}) < rate(NONE));
});

test('one tapped answer counts for little', () => {
  const ready = extra => readinessOf(student(extra)).ready;
  assert.ok(Math.abs(ready({ recommenders: 'A teacher who knows my work well' }) - ready({})) < 2);
  assert.equal(ready({ recommenders: 'Not sure yet' }), ready({}));
});

test('a lower average is never read as readier, and weak grades stay weak with strong extras', () => {
  const ready = [1.9, 2, 2.1, 2.2, 2.3, 2.5, 3, 3.5, 4].map(gpa => readinessOf(student({ gpa })).ready);
  assert.deepEqual(ready, [...ready].sort((a, b) => a - b));
  const weak = matchBachelors(student({ gpa: 2.3, sat: 950, ...RICH })).programs;
  assert.ok(weak.every(item => item.tierLabel !== 'Likely' && !(item.admitRate < 30)));
  assert.ok(weak.filter(item => item.tierLabel === 'Reach').length <= 2);
});

test('a missing must-have is asked for, and until then the order is a first guess', () => {
  const missing = student({ sat: undefined });
  const found = matchBachelors(missing);
  assert.ok(found.readiness.ready > 0);
  assert.ok(listNotes(found, missing).includes('Add this first, it counts most: test score.'));
  assert.doesNotMatch(listNotes(found, missing).join(' '), /set the (?:levels|order)|To sort your list better/);
  assert.equal(readinessOf(student({ gpa: undefined })).ready, null);
});

test('subject and limits still come first', () => {
  const [subject] = subjectsOf('Nursing');
  const profile = student({ intendedMajor: 'Nursing', studyBudget: { amount: 45000, currency: 'USD', per: 'year' }, ...RICH });
  const colleges = new Map(bachelors().map(school => [school.name, school]));
  const { programs } = matchBachelors(profile);
  assert.ok(programs.length);
  for (const item of programs) assert.ok(colleges.get(item.name).subjects[subject] && !item.overBudget, item.name);
});

test('extras move an MBA list and never a level; a UK minimum is not used as demand', () => {
  const extras = { recommenders: 'My manager, who knows my work well', leadershipEvidence: 'Led a team of 12', internationalExposure: 'Worked in 3 countries' };
  const mba = { category: 'Graduate', degree: 'MBA', gpa: 3.4, workYears: 5, gmat: 680 };
  assert.ok(readinessOf({ ...mba, ...extras }).ready > readinessOf(mba).ready);
  for (const school of matchMbas({ ...mba, targetCountries: ['USA'] }).programs) assert.equal(schoolLevel(school, { ...mba, ...extras }).level, schoolLevel(school, mba).level, school.name);
  assert.equal(readinessOf({ ...mba, workYears: undefined, gmat: undefined }).ready, null);
  const uk = { category: 'Graduate', degree: 'MSc', field: 'Computer science', gpa: 3.4, targetCountries: ['UK'] };
  assert.ok(programNotes(matchPrograms(uk), uk).includes(ASKS_NOTE));
  const poland = { ...uk, targetCountries: ['Poland'] };
  assert.ok(programNotes(matchPrograms(poland), poland).some(text => text.startsWith('I hold no entry figures')));
  for (const degree of ['PhD', 'JD', 'LLM']) {
    const profile = { category: 'Graduate', degree, field: 'Law' };
    assert.doesNotMatch(programNotes(matchPrograms(profile), profile).join(' '), /Add this first/);
  }
});

test('each degree asks for its own must-haves', () => {
  const needs = (degree, extra = {}) => readinessOf({ category: 'Graduate', degree, ...extra }).needs;
  assert.deepEqual(needs('MBA'), ['grades', 'test score', 'years of work']);
  assert.deepEqual(needs('LLM'), ['grades']);
  assert.deepEqual(needs('PhD', { category: 'Postgraduate / Doctoral' }), ['grades', 'research']);
  assert.deepEqual(readinessOf({ category: 'Undergraduate', grade: '10', gpa: 3.5 }).needs, []);
});

test('closeness says nothing without figures', () => {
  assert.equal(closeness(60, null), 0);
  assert.equal(closeness(null, 50), 0);
  assert.ok(closeness(60, 62) > closeness(60, 30) && closeness(60, 62) > closeness(60, 97));
  assert.ok(closeness(60, 62, 'mba') > closeness(60, 62));
});

test('the notes are shown, in every language, and claim nothing about a school', () => {
  const notes = [
    ...readinessNotes({ needs: PART_NAMES.slice(0, 3), ready: null, unread: true }, [{ admitRate: 50 }]),
    ...readinessNotes({ needs: PART_NAMES.slice(0, 3) }, [{ avgGMAT: 680 }]),
    ...readinessNotes({ needs: ['grades'] }, [{}]),
    ...readinessNotes({ needs: [] }, [{ asks: 'AAB' }]),
    ...readinessNotes({ needs: [], ready: 60, known: 5, tested: true }, [{ admitRate: 50 }, {}]),
    ...readinessNotes({ needs: [], ready: 60, known: 2, tested: true, toAdd: PART_NAMES.slice(4) }, [{ admitRate: 50 }]),
  ];
  assert.equal(notes.length, 9);
  const shown = shownFromAdvisor(`Based on grade 12, here's a starting list: 2 Reach. ${notes.join(' ')}`);
  for (const note of notes.flatMap(text => text.split(/(?<=\.) /))) {
    assert.ok(shown.includes(note), note);
    assert.doesNotMatch(note, /%|chance/);
    for (const say of [es, fr, pt, he, ar, zh]) {
      const found = say.words[note] || say.patterns.map(([pattern, to]) => { const m = note.match(pattern); return m && to(text => text, ...m.slice(1)); }).find(Boolean);
      assert.ok(found && found !== note && !/undefined|test score|leadership and|awards/.test(found), `${note} → ${found}`);
    }
  }
});

test('each degree has its own weights, grades and tests first, that add up to 100', () => {
  for (const [degree, parts] of Object.entries(STRENGTH)) assert.equal(Object.values(parts).reduce((sum, weight) => sum + weight, 0), 100, degree);
  const mba = extra => readinessOf({ category: 'Graduate', degree: 'MBA', gpa: 3.5, gmat: 700, workYears: 5, ...extra }).ready;
  assert.ok(mba({ gmat: 750 }) > mba({}) && mba({ gpa: 3.9 }) > mba({}) && mba({ workYears: 7 }) > mba({}));
  const phd = extra => readinessOf({ category: 'Postgraduate / Doctoral', degree: 'PhD', gpa: 3.5, ...extra }).ready;
  assert.ok(phd({ research: 'Two years in a lab', publications: ['Published journal paper'] }) > phd({}));
});

test('only a plain request for a new list makes one again', () => {
  for (const text of ['Build a new list', 'make me another school list please', 'Update my list', 'Regenerate my school list']) assert.ok(asksForNewList(text), text);
  for (const text of ['Show my school list', 'Update my list with Harvard', 'Add a new school to my list', 'Is there a new activity list?', 'Generate my complete school list now. I cannot see any schools in Chat or Analysis.']) assert.ok(!asksForNewList(text), text);
});
