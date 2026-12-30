import test from 'node:test';
import assert from 'node:assert/strict';
import { analysisSummary } from '../analysis-summary.js';
import { buildCandidateFacts, buildComplementaryQuestion, roundOptions, workAnswer } from '../candidate-facts.js';
import { CV_QUESTION, firstWorkQuestion, inFirstVisit, nextWorkQuestion, openingChoice, openingQuestion, saysNoCv } from '../first-visit.js';

const talk = (...lines) => lines.map((text, i) => ({ role: i % 2 ? 'user' : 'ai', text }));
const noCv = () => {
  const work = firstWorkQuestion();
  const length = nextWorkQuestion(work);
  return talk(work, 'Product manager at a bank', length, '5 to 7 years', nextWorkQuestion(length), 'I launched a payments product');
};
const base = { category: 'Graduate', degree: 'MBA', firstVisit: true, noCv: true };
const facts = (profile, messages) => buildCandidateFacts({ candidateType: 'MBA', profile, messages });

test('the opening answers map to the right track, and only answers do', () => {
  assert.deepEqual(openingChoice('MBA'), { category: 'Graduate', degree: 'MBA' });
  assert.equal(openingChoice('Another master\'s degree').degree, 'Graduate');
  assert.equal(openingChoice('PhD or doctorate').category, 'Postgraduate / Doctoral');
  assert.equal(openingChoice('Undergraduate').category, 'Undergraduate');
  assert.equal(openingChoice('Career direction').category, 'Personal Development');
  assert.equal(openingChoice('Can you help me decide?'), null);
  assert.ok(saysNoCv('I don’t have a CV') && !saysNoCv('I have a CV'));
});

test('only a new account is shown the advisor alone', () => {
  const chat = [{ role: 'ai', text: openingQuestion('Dana Levi') }];
  assert.equal(inFirstVisit({ chat }), true);
  assert.equal(inFirstVisit({ profile: { category: 'Graduate', firstVisit: true }, chat }), true);
  assert.equal(inFirstVisit({ profile: { category: 'Graduate' }, chat: [{ role: 'ai', text: CV_QUESTION }] }), false);
  assert.equal(inFirstVisit({ profile: { firstVisit: true }, scores: { overall: 60 }, chat }), false);
  assert.equal(inFirstVisit({ chat: [{ role: 'ai', text: 'Welcome' }] }), false);
});

test('without a CV the work answers are read and the goal is asked next', () => {
  const read = facts({ ...base, currentRole: 'Product manager at a bank', workYears: 6, achievementsImpact: ['I launched a payments product'] }, noCv());
  assert.equal(read.workYears, 6);
  assert.match(buildComplementaryQuestion(read), /right after the program/);
  assert.deepEqual(workAnswer('How long have you worked?', '8 years or more'), { workYears: 8 });
  assert.equal(workAnswer('How long have you worked?', 'a while'), null);
});

test('goal, place, then round; not sure moves on and the result follows', () => {
  const profile = { ...base, currentRole: 'Analyst', workYears: 3, achievementsImpact: ['Cut costs'] };
  const goal = 'What do you want to do right after the program? → Consulting';
  const where = 'Where do you want to study? → USA';
  const when = 'When do you want to apply? → Next autumn';
  const unsure = facts(profile, talk(goal, 'I’m not sure yet.'));
  assert.equal(unsure.postMbaGoal, undefined);
  assert.deepEqual(unsure.deferred, { postMbaGoal: 'To decide' });
  assert.match(buildComplementaryQuestion(unsure), /Where do you want to study/);
  const placed = facts(profile, talk(goal, 'Consulting', where, 'UK'));
  assert.match(buildComplementaryQuestion(placed), /When do you want to apply/);
  assert.equal(placed.readyForScoring, false);
  const done = facts(profile, talk(goal, 'Consulting', where, 'UK', when, 'Next autumn'));
  assert.equal(done.applicationRound, 'Next autumn');
  assert.equal(done.readyForScoring, true);
});

test('someone already under way is not asked about the round', () => {
  const read = facts({ category: 'Graduate', degree: 'MBA' }, talk('What do you want to do right after the program?', 'Consulting', 'Where do you want to study?', 'USA'));
  assert.doesNotMatch(buildComplementaryQuestion(read), /apply/);
});

test('the round choices follow the date', () => {
  assert.equal(roundOptions(new Date(2026, 11, 27))[0], 'This round (January)');
  assert.equal(roundOptions(new Date(2027, 0, 8))[0], 'This spring (Round 3)');
  assert.equal(roundOptions(new Date(2027, 5, 1))[0], 'This autumn');
});

test('the result is built from saved work only', () => {
  const scores = { professional: 82, leadership: 40, testScore: 55, academic: 90 };
  const scoreDetails = { leadership: { displayReason: 'Leadership — no example yet — add one with a result', reason: 'internal' } };
  const summary = analysisSummary({ scores, scoreDetails, profile: { category: 'Graduate', degree: 'MBA', currentRole: 'Analyst at Northwind since 2021', academic: 'BSc Economics' }, cvText: 'Analyst at Northwind since 2021. BSc Economics.', tasks: ['Done', 'Book the GMAT'], completedTasks: { Done: true } });
  // A strength is shown only with their own words for it.
  assert.deepEqual(summary.strong.map(item => item.key), ['academic', 'professional']);
  assert.equal(summary.strong[1].detail, 'From your CV: "Analyst at Northwind since 2021"');
  assert.deepEqual(summary.weak[0].detail, 'Add one with a result');
  assert.equal(summary.weak[1].detail, 'Add your score, or the date your test is booked');
  // The card no longer names a next step: the shared next step does.
  assert.equal(summary.first, undefined);
  // Wording that is not the candidate's own is never quoted.
  assert.deepEqual(analysisSummary({ scores, profile: { degree: 'MBA', currentRole: 'Analyst' }, cvText: 'cv' }).strong, []);
  assert.ok(!JSON.stringify(summary).includes('internal'));
  assert.match(analysisSummary({ scores: { leadership: 30 }, profile: { degree: 'MBA' } }).nothingStrong, /Nothing stands out/);
  assert.equal(analysisSummary({}), null);
});

test('the doctoral question is one short question, with or without a CV', () => {
  for (const noCv of [true, false]) assert.doesNotMatch(buildComplementaryQuestion({ noCv, nextQuestionFields: ['researchField'] }), /Your CV|—/);
});

test('every doctoral follow-up is a real question', () => {
  for (const field of ['researchField', 'researchDirection', 'postPhdGoal']) {
    assert.match(buildComplementaryQuestion({ category: 'Postgraduate / Doctoral', degree: 'PhD', nextQuestionFields: [field] }).split(' → ')[0], /^[A-Z].*\?$/);
  }
});
