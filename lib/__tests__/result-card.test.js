import test from 'node:test';
import assert from 'node:assert/strict';
import { analysisSummary } from '../analysis-summary.js';

const mba = { category: 'Graduate', degree: 'MBA' };
const conservative = name => ({ displayReason: `${name} — No evidence recorded — scored conservatively; share more detail to improve this.` });

test('a scoring note is replaced by what to do about that item', () => {
  const summary = analysisSummary({
    scores: { leadership: 55, testScore: 55 }, profile: mba,
    scoreDetails: { leadership: conservative('Leadership'), testScore: conservative('Testing') },
  });
  assert.deepEqual(summary.weak.map(item => item.detail), ['Add one example with what changed', 'Add your score, or the date your test is booked']);
  for (const displayReason of [
    'Testing — This track is test-optional — no action needed unless you want one.',
    'Academic — No GPA on file — share your GPA so this can be scored.',
    'More detail is needed here — your advisor will follow up.',
    'Academic — GPA supports readiness, but missing coursework caps this score — list the prerequisites still needed.',
  ]) {
    const [item] = analysisSummary({ scores: { academic: 40 }, profile: mba, scoreDetails: { academic: { displayReason } } }).weak;
    assert.doesNotMatch(item.detail, /scored|score\b.*cap|caps this|follow up/i, displayReason);
    assert.ok(item.detail, displayReason);
  }
});

test('one sentence backs one strength, and each strength says why it matters', () => {
  const sentence = 'I lead a team of 8 analysts';
  const summary = analysisSummary({
    scores: { professional: 90, leadership: 88 },
    profile: { ...mba, currentRole: sentence, leadershipEvidence: [sentence] },
    cvText: sentence,
  });
  const quoted = summary.strong.filter(item => item.detail);
  assert.equal(quoted.length, 1);
  for (const item of summary.strong) assert.ok(item.why, item.key);
});

test('a result with a number is quoted before a job title', () => {
  const cv = 'Analyst at Northwind. Grew repeat orders by 30%.';
  const [item] = analysisSummary({
    scores: { achievementsImpact: 90 }, cvText: cv,
    profile: { ...mba, achievementsImpact: ['Analyst at Northwind', 'Grew repeat orders by 30%'] },
  }).strong;
  assert.equal(item.detail, 'From your CV: "Grew repeat orders by 30%"');
});

test('a strength with the candidate’s own words comes before one without', () => {
  const summary = analysisSummary({
    scores: { careerProgression: 95, professional: 80, leadership: 85 }, cvText: 'Analyst at Northwind. Led the launch team.',
    profile: { ...mba, currentRole: 'Analyst at Northwind', leadershipEvidence: 'Led the launch team' },
  });
  assert.deepEqual(summary.strong.map(item => item.key), ['leadership', 'professional']);
  assert.ok(summary.strong.every(item => !/clarity|narrative/i.test(item.label)));
});

test('the card names no next step of its own', () => {
  const summary = analysisSummary({ scores: { leadership: 30 }, profile: mba, tasks: ['Book the GMAT'] });
  assert.equal(summary.first, undefined);
});

test('a goal already given is not asked for again, only what is missing from it', () => {
  const summary = analysisSummary({ scores: { goalClarity: 50 }, profile: { category: 'Graduate', degree: 'MBA', postMbaGoal: 'Consulting' } });
  assert.equal(summary.weak.find(item => item.key === 'goalClarity').detail, 'You said "Consulting". Add the role and the sector you want.');
});

test('a missing test score asks for the score or the booked date', () => {
  for (const displayReason of ['Test score — No evidence recorded — add an example or a detail about this.', '']) {
    const summary = analysisSummary({ scores: { testScore: 55 }, scoreDetails: { testScore: { displayReason } }, profile: { category: 'Graduate', degree: 'MBA' } });
    assert.equal(summary.weak.find(item => item.key === 'testScore').detail, 'Add your score, or the date your test is booked');
  }
});
