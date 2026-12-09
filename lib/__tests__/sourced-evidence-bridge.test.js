import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCandidateFacts, extractWorkTimeline } from '../candidate-facts.js';
import { normalizeProfileFacts } from '../profile-facts.js';
import { scoreCandidateKPIs } from '../kpi-engine.js';
import { mergeSourcedEvidence } from '../deterministic-kpi-response.js';

// Regression: Career Progression (and Academic / Professional Experience)
// showed "Incomplete" for a candidate whose resume already answered them. The
// deterministic extraction had the evidence, but only the test score was
// bridged onto the profile the scorer reads, and progression was only ever
// detected from keywords such as "promoted".
const NOW = new Date(Date.UTC(2026, 11, 1));
const RESUME = `DANA LEVI
EDUCATION
Tel Aviv University, BA Economics, GPA 3.8
EXPERIENCE
Deal Advisory Analyst, Big Four firm 06/2024 - Present
Logistics officer, IDF, in charge of 90 soldiers 03/2019 - 05/2022
GMAT 750`;

function factsFor(resume, profile = { category: 'Graduate', degree: 'MBA' }) {
  return buildCandidateFacts({
    cvExtraction: resume, profileSources: { fileText: resume }, profile, candidateType: 'Graduate', now: NOW,
  });
}

test('numeric-month date ranges (MM/YYYY) resolve into work years', () => {
  const timeline = extractWorkTimeline('Analyst, Acme 06/2021 - 08/2023', NOW);
  assert.equal(timeline.datesResolved, true);
  assert.equal(timeline.workMonths, 26);
});

test('a multi-role resume yields career progression even without the word "promoted"', () => {
  const candidateFacts = factsFor(RESUME);
  assert.ok(candidateFacts.careerProgression?.length, 'progression is extracted from the file');
  assert.ok(candidateFacts.workYears > 0, 'work years are extracted from the file');
  assert.equal(candidateFacts.gpa, 3.8);
});

test('progression falls back to the dated role history when no line states it', () => {
  const resume = `EXPERIENCE
Research assistant, city library 2018 - 2020
Data analyst, retail chain 2020 - 2023`;
  const candidateFacts = factsFor(resume);
  assert.equal(candidateFacts.careerProgressionSource, 'role-timeline');
  assert.match(candidateFacts.careerProgression[0], /Research assistant.*->.*Data analyst/);
});

test('a single-role resume does not invent progression', () => {
  const candidateFacts = factsFor('EXPERIENCE\nData analyst, retail chain 2020 - 2023');
  assert.equal(candidateFacts.careerProgression, undefined);
});

test('file evidence the model did not echo into PROFILE is still scored', () => {
  const profile = { category: 'Graduate', degree: 'MBA' }; // model echoed nothing
  const candidateFacts = factsFor(RESUME, profile);

  const before = scoreCandidateKPIs(normalizeProfileFacts(profile, {}, {}), profile);
  for (const key of ['careerProgression', 'professional', 'academic']) {
    assert.equal(before.scoreDetails[key].status, 'incomplete', `${key} is incomplete without the bridge`);
  }

  const bridged = mergeSourcedEvidence(profile, candidateFacts);
  const after = scoreCandidateKPIs(normalizeProfileFacts(bridged, {}, {}), bridged);
  for (const key of ['careerProgression', 'professional', 'academic', 'testScore']) {
    assert.equal(after.scoreDetails[key].status, 'scored', `${key} is scored from the file`);
    assert.ok(after.scores[key] > 0);
    assert.ok(!after.missingQuestions.includes(after.scoreDetails[key].missingPrompt));
  }
});

test('mergeSourcedEvidence never overrides a value the profile already carries', () => {
  const bridged = mergeSourcedEvidence(
    { gpa: 3.2, careerProgression: 'Promoted twice', workYears: 6 },
    { gpa: 3.9, careerProgression: ['Role history'], workYears: 2, leadershipEvidence: ['Led a team of 10'] },
  );
  assert.equal(bridged.gpa, 3.2);
  assert.equal(bridged.careerProgression, 'Promoted twice');
  assert.equal(bridged.workYears, 6);
  assert.deepEqual(bridged.leadershipEvidence, ['Led a team of 10']);
});

test('evidence missing from file and chat is asked about, never scored as zero', () => {
  const profile = { category: 'Graduate', degree: 'MBA', gpa: 3.6, gmat: 700 };
  const bridged = mergeSourcedEvidence(profile, factsFor('GPA 3.6\nGMAT 700', profile));
  const result = scoreCandidateKPIs(normalizeProfileFacts(bridged, {}, {}), bridged);
  const detail = result.scoreDetails.careerProgression;
  assert.equal(detail.status, 'incomplete');
  assert.equal(detail.score, null);
  assert.equal(result.scores.careerProgression, undefined, 'no numeric score, so nothing renders as 0');
  assert.ok(result.confirmationsNeeded.includes('careerProgression'), 'queued as a chat question');
  assert.ok(result.missingQuestions.includes(detail.missingPrompt));
  for (const value of Object.values(result.scores)) assert.ok(value > 0);
});
