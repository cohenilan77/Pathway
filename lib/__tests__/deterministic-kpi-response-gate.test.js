import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDeterministicKpiToResponse } from '../deterministic-kpi-response.js';

function withDeterministicFlag(fn) {
  const previous = process.env.DETERMINISTIC_KPI_ENGINE;
  try {
    process.env.DETERMINISTIC_KPI_ENGINE = 'true';
    return fn();
  } finally {
    if (previous === undefined) delete process.env.DETERMINISTIC_KPI_ENGINE;
    else process.env.DETERMINISTIC_KPI_ENGINE = previous;
  }
}

test('readyForScoring is a hard gate: a high-confidence score never bypasses a genuine candidateFacts readiness gap', () => withDeterministicFlag(() => {
  // Missing careerProgression (a candidateFacts-required MBA field) even
  // though assessScoringConfidence's own narrower checklist is fully covered
  // and reports 'high' confidence — this is exactly the loophole where the
  // old `confidence !== 'high' && !readyForScoring` gate let scoring through.
  const profile = {
    category: 'Graduate', degree: 'MBA', gpa: 3.7, gmat: 720, workYears: 6,
    currentRole: 'Manager', currentCompany: 'Acme Corp',
    achievementsImpact: 'Raised revenue 20%',
    leadershipEvidence: 'Led a six-person team',
    whyMBA: 'I need an MBA now to move into strategy leadership.',
    postMbaGoal: 'After the MBA I want to become a strategy director.',
  };
  const response = {
    raw: '<SCORES>{"overall":70}</SCORES>Here is your analysis.',
    message: 'Here is your analysis.',
    statePatch: { profile, scores: { overall: 70 } },
    metadata: {},
  };
  const transformed = applyDeterministicKpiToResponse(response, {
    candidateState: { profile, message: 'Please score me' },
  });
  assert.equal(transformed.statePatch.scores, undefined);
  assert.equal(transformed.metadata.reason, 'missing_kpi_facts');
  assert.match(transformed.message, /geography|school path/i);
}));

test('a KPI that needs confirmation (inflated work years) blocks scoring with a consolidated question', () => withDeterministicFlag(() => {
  const profile = {
    category: 'Graduate', degree: 'MBA', gpa: 3.7, gmat: 720, workYears: 23,
    currentRole: 'Manager', currentCompany: 'Acme Corp',
    achievementsImpact: 'Raised revenue 20%',
    leadershipEvidence: 'Led a six-person team',
    careerProgression: 'Promoted twice',
    whyMBA: 'I need an MBA now to move into strategy leadership.',
    postMbaGoal: 'After the MBA I want to become a strategy director.',
    targetCountries: ['USA'], targetSchools: ['INSEAD'], schoolChoice: 'specific',
  };
  const response = {
    raw: '<SCORES>{"overall":70}</SCORES>Here is your analysis.',
    message: 'Here is your analysis.',
    statePatch: { profile, scores: { overall: 70 } },
    metadata: {},
  };
  const transformed = applyDeterministicKpiToResponse(response, {
    candidateState: { profile, chosenSchools: ['INSEAD'], message: 'Please score me' },
  });
  assert.equal(transformed.statePatch.scores, undefined);
  assert.equal(transformed.metadata.reason, 'needs_confirmation');
  // recommenders/internationalExposure/community were never provided in this
  // profile — genuinely missing (not just low-scoring) MBA KPIs must also
  // surface here instead of silently dropping out of the final scores.
  assert.deepEqual(transformed.metadata.confirmationsNeeded, ['professional', 'recommenders', 'internationalExposure', 'community']);
  assert.match(transformed.message, /unusually high for MBA/);
  // Asking still writes the fields into askedFields (first, bundled pass)…
  assert.deepEqual(transformed.statePatch.profile.profileCompleteness.askedFields, ['professional', 'recommenders', 'internationalExposure', 'community']);
  // …but being ASKED is not being ANSWERED. Nothing lands in answeredFields,
  // and each field is recorded at ask #1 so a second opportunity is still owed.
  assert.deepEqual(transformed.statePatch.profile.profileCompleteness.answeredFields, []);
  assert.deepEqual(transformed.statePatch.profile.profileCompleteness.confirmationAskCount, {
    professional: 1, recommenders: 1, internationalExposure: 1, community: 1,
  });
}));

test('a confirmation asked once but unanswered gets a SECOND ask (everything still open, at once) before best-available proceeds', () => withDeterministicFlag(() => {
  const baseProfile = {
    category: 'Graduate', degree: 'MBA', gpa: 3.7, gmat: 720, workYears: 23,
    currentRole: 'Manager', currentCompany: 'Acme Corp',
    achievementsImpact: 'Raised revenue 20%',
    leadershipEvidence: 'Led a six-person team',
    careerProgression: 'Promoted twice',
    whyMBA: 'I need an MBA now to move into strategy leadership.',
    postMbaGoal: 'After the MBA I want to become a strategy director.',
    targetCountries: ['USA'], targetSchools: ['INSEAD'], schoolChoice: 'specific',
  };
  const pending = ['professional', 'recommenders', 'internationalExposure', 'community'];

  // Ask #1 already happened (askCount 1) and the candidate now replies with a
  // non-answer. The fields must stay unresolved and get a second — individual —
  // ask, not silently finalize.
  const askedOnce = {
    ...baseProfile,
    profileCompleteness: { askedFields: [], confirmationAskCount: Object.fromEntries(pending.map(k => [k, 1])) },
  };
  const secondAsk = applyDeterministicKpiToResponse({
    raw: '<SCORES>{"overall":70}</SCORES>Here is your analysis.',
    message: 'Here is your analysis.',
    statePatch: { profile: askedOnce, scores: { overall: 70 } },
    metadata: {},
  }, {
    candidateState: { profile: askedOnce, chosenSchools: ['INSEAD'], message: 'ok continue', messages: [{ role: 'user', text: 'ok continue' }], insights: { confirmationsNeeded: pending } },
  });
  assert.equal(secondAsk.statePatch.scores, undefined, 'a non-answer must not finalize scoring on the second turn');
  assert.equal(secondAsk.metadata.reason, 'needs_confirmation');
  // Every still-open field is asked again in one message, so each reaches ask #2.
  assert.equal(Object.values(secondAsk.statePatch.profile.profileCompleteness.confirmationAskCount).filter(n => n === 2).length, pending.length);

  // Ask #2 exhausted for every field → NOW best-available proceeds.
  const askedTwice = {
    ...baseProfile,
    profileCompleteness: { askedFields: [], confirmationAskCount: Object.fromEntries(pending.map(k => [k, 2])) },
  };
  const proceeds = applyDeterministicKpiToResponse({
    raw: '<SCORES>{"overall":70}</SCORES>Here is your analysis.',
    message: 'Here is your analysis.',
    statePatch: { profile: askedTwice, scores: { overall: 70 } },
    metadata: {},
  }, {
    candidateState: { profile: askedTwice, chosenSchools: ['INSEAD'], message: 'ok continue', messages: [{ role: 'user', text: 'ok continue' }], insights: { confirmationsNeeded: pending } },
  });
  assert.notEqual(proceeds.statePatch.scores, undefined, 'after two genuine asks, best-available scoring proceeds');
  assert.match(proceeds.metadata.reason, /scored|continuation/);
}));
