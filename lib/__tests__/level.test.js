import test from 'node:test';
import assert from 'node:assert/strict';
import { readGrades } from '../grades.js';
import { orderWithin, schoolLevel, studentFigures } from '../level.js';
import { lookupAdmitRate } from '../known-admit-rates.js';
import { UNDERGRAD_SCHOOLS } from '../undergrad/known-schools.js';
import { schoolRows } from '../platform-view.js';

const student = extra => ({ category: 'Undergraduate', grade: '12', gpa: 3.95, satScore: 1600, ...extra });
const at = (program, profile) => schoolLevel(program, profile, studentFigures(profile));
const PLACE = { stretch: 0, possible: 1, safe: 2 };

test('a school that admits under 15% is a Reach even with a perfect SAT', () => {
  const hard = UNDERGRAD_SCHOOLS.filter(school => school.admitRate < 0.15);
  assert.ok(hard.length > 15);
  for (const school of hard) assert.equal(at({ name: school.name }, student()).label, 'Reach', school.name);
});

test('a strong MBA applicant sees Stanford GSB as a Reach', () => {
  const profile = { category: 'Graduate', degree: 'MBA', gpa: 3.9, gmat: 770, workYears: 6 };
  assert.equal(at({ name: 'Stanford GSB MBA', avgGPA: 3.7, avgGMAT: 738 }, profile).label, 'Reach');
});

test('taking out a grade or a test never makes a level better', () => {
  for (const school of UNDERGRAD_SCHOOLS) for (const gpa of [2.8, 3.2, 3.6, 4]) for (const satScore of [1050, 1300, 1550]) {
    const full = at({ name: school.name }, student({ gpa, satScore })).level;
    for (const less of [{ gpa: null, satScore }, { gpa, satScore: null }]) {
      const level = at({ name: school.name }, student(less)).level;
      if (level) assert.ok(PLACE[level] <= PLACE[full], `${school.name} ${gpa} ${satScore}`);
    }
  }
});

test('low grades hold a level down whatever the test says', () => {
  for (const school of UNDERGRAD_SCHOOLS) {
    assert.notEqual(at({ name: school.name }, student({ gpa: 3.2 })).level, 'safe', school.name);
    if (school.admitRate < 0.4) assert.equal(at({ name: school.name }, student({ gpa: 2.9 })).level, 'stretch', school.name);
  }
});

test('strength orders schools inside a level and never lifts one out of it', () => {
  for (const [level, lower] of [['possible', 'stretch'], ['safe', 'possible']]) assert.ok(orderWithin(level, 0) >= orderWithin(lower, 100));
  assert.ok(orderWithin('possible', 80) > orderWithin('possible', 40));
});

test('a rate the AI supplied can lower a level and never makes one Likely', () => {
  const profile = { category: 'Graduate', degree: 'MBA', gpa: 3.9, gmat: 760, workYears: 6 };
  const school = { name: 'Example Business School MBA', avgGPA: 3.4, avgGMAT: 650 };
  assert.equal(at({ ...school, admitRate: 80 }, profile).level, 'possible');
  assert.equal(at({ ...school, admitRate: 8 }, profile).level, 'stretch');
});

test('a saved list is levelled again when the score changes', () => {
  const programs = [{ name: 'Purdue University', tier: 'safe', fit: 90 }];
  const level = satScore => schoolRows({ programs, profile: student({ gpa: 3.7, satScore }) })[0].tierLabel;
  assert.equal(level(1000), 'Reach');
  assert.notEqual(level(1550), 'Reach');
});

test('an admit rate belongs to the exact school and degree', () => {
  const rate = (...of) => lookupAdmitRate(...of)?.admitRate ?? null;
  assert.equal(rate('Smith School of Business', 'mba'), null);
  assert.equal(rate('Summit University', 'undergraduate'), null);
  assert.ok(rate('Penn State', 'undergraduate') > 30);
  assert.equal(rate('Harvard LLM', 'llm'), null);
  assert.equal(rate('MIT MSc', 'masters'), null);
  assert.ok(rate('Harvard University', 'undergraduate') < 5);
});

test('a college is found by its other names, with its scores', () => {
  for (const name of ['Penn State', 'Penn State University']) assert.ok(at({ name }, student({ gpa: 3.8, satScore: 1450 })).level, name);
});

test('a student with a GRE is not told to add a test score', () => {
  const profile = { category: 'Graduate', degree: 'MBA', gpa: 3.7, gre: 328, workYears: 5 };
  assert.match(at({ name: 'Example School MBA', avgGPA: 3.5, avgGMAT: 700, admitRate: 30 }, profile).reason, /typical GRE score/);
});

test('a college that admits nearly everyone is within reach of low grades', () => {
  const open = { name: 'Example State College', sourceTag: 'school_catalog', admitRate: 88, medianSAT: 1050 };
  const low = (gpa, satScore, school = open) => at(school, student({ gpa, satScore }));
  assert.equal(low(2.6, 1040).label, 'Likely');
  assert.equal(low(2.6, 900).label, 'Target');
  assert.equal(low(2.6, 850).label, 'Reach');
  // Nearly everyone gets in, but those who apply are strong.
  assert.equal(low(2.6, 1200, { ...open, medianSAT: 1210 }).label, 'Target');
  assert.equal(low(2.6, 950, { ...open, medianSAT: 1210 }).label, 'Reach');
  assert.equal(low(3.5, 1200, { ...open, medianSAT: 1210 }).label, 'Likely');
  assert.equal(low(2.2, 1100).label, 'Target');
  assert.equal(low(1.8, 900).label, 'Reach');
  assert.equal(low(2.6, 900, { ...open, admitRate: 60 }).label, 'Reach');
  assert.match(low(2.6, 900).reason, /^Admits about 88%, even with SAT scores below/);
  for (const gpa of [2.2, 2.8, 3.2, 3.8]) for (const score of [900, 1050, 1300]) {
    const less = low(null, score); assert.ok(!less.level || PLACE[less.level] <= PLACE[low(gpa, score).level]);
  }
});

test('a school student’s lower average never gets a better level', () => {
  const grades = [1.8, 1.9, 2, 2.1, 2.2, 2.3, 2.4, 2.5, 2.9, 3, 3.3, 3.5, 4];
  for (const admitRate of [25, 45, 60, 82, 95]) for (const medianSAT of [950, 1115, 1250]) for (const score of [900, 1100, 1300, 1500]) for (const as of [Number, String]) {
    const places = grades.map(gpa => PLACE[at({ name: 'Example State College', sourceTag: 'school_catalog', admitRate, medianSAT }, student({ gpa: as(gpa), satScore: score })).level]);
    places.forEach((place, i) => assert.ok(!i || place >= places[i - 1], `${grades[i]} ${admitRate} ${medianSAT} ${score}`));
  }
});

test('2.1 is a degree class for a graduate and a plain average at school', () => {
  assert.equal(readGrades('2.1').gpa, 3.5);
  assert.equal(readGrades('2:1', null, true).gpa, 3.5);
  assert.equal(readGrades('2.1', null, true).gpa, 2.1);
  assert.equal(readGrades('GPA 2.1').gpa, 2.1);
});
