import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfileFacts } from '../profile-facts.js';
import { scoreCandidateKPIs } from '../kpi-engine.js';

// Regression test for the "Tal" PhD-in-finance bug: chat had already extracted
// researchDirection (research interests/field) and postPhdGoal (tenure track
// academia), but 6 of 8 Analysis tab KPIs stayed "Incomplete" because
// normalizeProfileFacts() only recognized MBA-shaped field names.
const talProfile = {
  category: 'Postgraduate / Doctoral',
  degree: 'PhD',
  gpa: 3.9,
  researchDirection: 'Asset pricing and behavioral finance, particularly market anomalies',
  postPhdGoal: 'Tenure track academia',
};

test('PhD profile with researchDirection and postPhdGoal scores research, and keeps goals out of the score', () => {
  const facts = normalizeProfileFacts(talProfile);
  assert.equal(facts.track, 'Postgraduate / Doctoral');
  const { scores } = scoreCandidateKPIs(facts, talProfile);

  // Previously null/incomplete for a research-interests-only profile with no
  // formal "experience" entry, named faculty, or explicit "why" field.
  assert.ok(Number.isFinite(scores.research), 'research should score from researchDirection');

  // What to study with whom, and why, are preferences: they choose programs and
  // are not part of how strong the student is.
  assert.equal(scores.facultyFit, undefined);
  assert.equal(scores.goalClarity, undefined);
});

test('a PhD profile with zero research evidence still shows research/facultyFit/narrative/goalClarity as incomplete', () => {
  const facts = normalizeProfileFacts({ category: 'Postgraduate / Doctoral', degree: 'PhD', gpa: 3.5 });
  const { scores } = scoreCandidateKPIs(facts, {});
  assert.equal(scores.research, undefined);
  assert.equal(scores.facultyFit, undefined);
  assert.equal(scores.narrative, undefined);
  assert.equal(scores.goalClarity, undefined);
});
