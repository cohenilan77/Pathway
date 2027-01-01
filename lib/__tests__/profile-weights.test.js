import test from 'node:test';
import assert from 'node:assert/strict';
import { getCandidateKpiWeights } from '../candidate-kpi-schemas.js';
import { gradesOf, readGrades } from '../grades.js';
import { allScores, comparableScore, scoreFromAnswer, scoresIn } from '../test-scores.js';

const weights = (category, degree) => getCandidateKpiWeights({ category, degree }, category === 'Undergraduate' ? category : undefined);
const cases = [
  ['Undergraduate', '', { academicStrength: 40, testing: 20, courseDifficulty: 10, recommenders: 10 }],
  ['Graduate', 'MBA', { academic: 25, testScore: 25, professional: 12, recommenders: 12 }],
  ['Graduate', 'LLM', { academic: 45, professional: 20, recommenders: 18, englishTest: 0 }],
  ['Graduate', 'MSc Data Science', { academic: 40, research: 13, recommenders: 12 }],
  ['Postgraduate / Doctoral', 'PhD', { research: 30, academic: 30, recommenders: 20 }],
];
for (const [category, degree, some] of cases) {
  test(`${degree || category}: the weights total 100, count recommenders and leave essays out`, () => {
    const all = weights(category, degree);
    assert.equal(Object.values(all).reduce((sum, value) => sum + value, 0), 100);
    for (const [key, value] of Object.entries(some)) assert.equal(all[key], value, key);
    for (const key of ['narrative', 'goalClarity', 'facultyFit', 'essays', 'narrativeSeeds']) assert.ok(!all[key], key);
  });
}

test('grades are read as they are written in different countries', () => {
  for (const [said, gpa] of [['2:1', 3.5], ['First', 3.8], ['Mostly A', 3.8], ['3.6/4.0', 3.6], [3.9, 3.9]]) assert.equal(readGrades(said).gpa, gpa, String(said));
  for (const said of ['IB 40', 'A*AA', '4.3 weighted']) assert.ok(readGrades(said).gpa >= 3.85, said);
  for (const [said, gpa] of [['91.6/100', 3.75], ['85/100', 3.4], ['96%', 3.9]]) assert.deepEqual([readGrades(said).gpa, readGrades(said).gpaEstimated, readGrades(said).gpaWritten], [gpa, true, said]);
  // A lower mark is a good one in some countries and a weak one in others.
  for (const said of ['17/20', '70/100', '58/100', '101/100']) assert.deepEqual([readGrades(said).gpa, readGrades(said).gpaWritten], [null, said]);
  assert.equal(gradesOf({ usualGrades: 'Skip' }).gpa, null);
});

test('test scores are found in any field, and a verb is not a test', () => {
  for (const profile of [{ satScore: 1450 }, { testScore: 'SAT 1450' }, { tests: 'SAT 1450' }]) assert.equal(allScores(profile).SAT.testScore, 1450);
  assert.deepEqual(scoresIn('We saw the impact 3 days later'), {});
  assert.equal(scoreFromAnswer('1350', ['SAT', 'ACT']).testType, 'SAT');
  assert.equal(scoreFromAnswer('31', ['SAT', 'ACT']).testType, 'ACT');
  const focus = scoreFromAnswer('GMAT Focus 655', ['GMAT']);
  assert.ok(comparableScore(focus) > 655, 'compared on the older scale');
});

test('a file’s own way of writing grades and scores is kept', async () => {
  const { parseScoreFacts } = await import('../candidate-facts.js');
  for (const written of ['17/20', '92/100']) assert.deepEqual([parseScoreFacts(`GPA ${written}`).gpa, parseScoreFacts(`GPA ${written}`).grades], [undefined, written]);
  assert.deepEqual([parseScoreFacts('My CGPA is 9.1/10').gpa, parseScoreFacts('My CGPA is 9.1/10').gpaScale], [9.1, 10]);
  assert.equal(gradesOf(parseScoreFacts('GPA: 4.5/5')).gpa, 3.6);
  assert.equal(parseScoreFacts('GPA of 3.6/4.0').gpa, 3.6);
  assert.equal(parseScoreFacts('GMAT Focus Edition: 655').testScore, 'GMAT Focus 655');
  assert.equal(parseScoreFacts('GRE V160 Q168').gre, 328);
  assert.deepEqual(parseScoreFacts('It had an impact 3 days later'), {});
});

test('each degree still asks about every part that matters, whatever it weighs', async () => {
  const { scoreCandidateKPIs } = await import('../kpi-engine.js');
  const { normalizeProfileFacts } = await import('../profile-facts.js');
  const asked = (profile) => scoreCandidateKPIs(normalizeProfileFacts(profile, {}, {}), profile).confirmationsNeeded;
  const mba = asked({ category: 'Graduate', degree: 'MBA' });
  for (const part of ['leadership', 'achievementsImpact', 'careerProgression', 'recommenders']) assert.ok(mba.includes(part), part);
  for (const part of ['community', 'internationalExposure']) assert.ok(!mba.includes(part), part);
  assert.ok(asked({ category: 'Graduate', degree: 'LLM' }).includes('englishTest'));
});

test('the dashboard score and the school order use the same weights', async () => {
  const { STRENGTH } = await import('../catalog/readiness.js');
  const values = all => Object.values(all).filter(Boolean).sort((a, b) => a - b);
  for (const [key, category, degree] of [['undergraduate', 'Undergraduate', ''], ['mba', 'Graduate', 'MBA'], ['llm', 'Graduate', 'LLM'], ['masters', 'Graduate', 'MSc'], ['phd', 'Postgraduate / Doctoral', 'PhD']]) {
    assert.deepEqual(values(STRENGTH[key]), values(weights(category, degree)), key);
  }
});
