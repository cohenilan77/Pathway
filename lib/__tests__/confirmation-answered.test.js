import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDeterministicKpiToResponse,
  buildDeterministicAdvisorContext,
  resolveAnsweredConfirmations,
} from '../deterministic-kpi-response.js';
import { buildCandidateFacts } from '../candidate-facts.js';
import { gateProgramReadyReply, PROGRAM_RECOVERY_REPLY } from '../program-ready-gate.js';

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

// A fully scoreable MBA profile (no KPI needs confirmation) used as a base for
// the answered-confirmation scenarios; individual tests remove one signal so a
// single KPI is left pending.
const RICH_MBA = {
  category: 'Graduate', degree: 'MBA', gpa: 3.7, gmat: 720, workYears: 6,
  currentRole: 'Manager', currentCompany: 'Acme',
  achievementsImpact: 'Increased revenue 20% and reduced costs 15%',
  quantifiedImpact: '20% revenue growth',
  leadershipEvidence: 'Managed a team of 8 with measurable impact',
  managedPeople: true, teamSize: 8,
  careerProgression: 'Promoted twice to senior manager',
  whyMBA: 'I need an MBA now to move into strategy leadership.',
  postMbaGoal: 'Become a strategy director in consulting.',
  recommenders: 'My direct manager who supervised my work closely',
  internationalExposure: 'Worked across USA, UK, and Germany with two languages',
  community: 'Volunteered 3 years at a nonprofit', volunteeringYears: 3,
  targetCountries: ['USA'], targetSchools: ['INSEAD'], schoolChoice: 'specific',
};

function respond(profile) {
  return {
    raw: '<SCORES>{"overall":70}</SCORES>Here is your analysis.',
    message: 'Here is your analysis.',
    statePatch: { profile, scores: { overall: 70 }, programs: [{ name: 'MIT', fit: 70 }] },
    metadata: {},
  };
}

// 1. Confirmation asked → "ok continue" → unanswered → a second, individual ask
//    is issued using the KPI's missingPrompt.
test('confirmations asked, then "ok continue" → second individual ask (uses missingPrompt), not scoring', () => withDeterministicFlag(() => {
  // Everything scoreable except recommenders (left incomplete, asked once).
  const { recommenders, ...noRecommenders } = RICH_MBA;
  const profile = { ...noRecommenders, profileCompleteness: { askedFields: [], confirmationAskCount: { recommenders: 1 } } };
  const transformed = applyDeterministicKpiToResponse(respond(profile), {
    candidateState: {
      profile, chosenSchools: ['INSEAD'], message: 'ok continue',
      messages: [{ role: 'user', text: 'ok continue' }],
      insights: { confirmationsNeeded: ['recommenders'] },
    },
  });
  assert.equal(transformed.statePatch.scores, undefined, 'a bare "ok continue" resolves nothing and must not finalize');
  assert.equal(transformed.metadata.reason, 'needs_confirmation');
  assert.deepEqual(transformed.metadata.confirmationsNeeded, ['recommenders']);
  // Individual, second-pass phrasing carrying the schema missingPrompt.
  assert.match(transformed.message, /Just one thing/);
  assert.match(transformed.message, /Who are your recommenders/);
  assert.equal(transformed.statePatch.profile.profileCompleteness.confirmationAskCount.recommenders, 2);
}));

// 2. Confirmation asked → candidate replies with a real value → the field lands
//    in answeredFields, no re-ask, scoring proceeds with the new value.
test('a real answer ("my GMAT is 710") resolves the field and scoring proceeds with the new value', () => withDeterministicFlag(() => {
  const { gmat, ...noGmat } = RICH_MBA; // testScore left pending
  const profile = { ...noGmat };
  const transformed = applyDeterministicKpiToResponse(respond(profile), {
    candidateState: {
      profile, chosenSchools: ['INSEAD'], message: 'my GMAT is 710',
      messages: [{ role: 'user', text: 'my GMAT is 710' }],
      insights: { confirmationsNeeded: ['testScore'] },
    },
  });
  assert.notEqual(transformed.statePatch.scores, undefined);
  assert.deepEqual(transformed.statePatch.profile.profileCompleteness.answeredFields, ['testScore']);
  // GMAT 710 sits in the 700–729 deterministic testing band → 80.
  assert.equal(transformed.statePatch.scores.testScore, 80);
}));

// 3. Explicit denial counts as an answer.
test('an explicit denial ("I have never managed anyone") counts as answered', () => withDeterministicFlag(() => {
  const previousFacts = buildCandidateFacts({ profile: { category: 'Graduate', degree: 'MBA' }, messages: [] });
  const answered = resolveAnsweredConfirmations({
    pendingConfirmations: ['leadership'],
    latestMessage: 'I have never managed anyone',
    candidateFacts: previousFacts,
    previousFacts,
  });
  assert.deepEqual(answered, ['leadership'], 'an explicit denial is an answer (confirmedAbsent may score low)');

  // And a bare non-answer resolves nothing.
  const nothing = resolveAnsweredConfirmations({
    pendingConfirmations: ['leadership', 'testScore'],
    latestMessage: 'ok continue',
    candidateFacts: previousFacts,
    previousFacts,
  });
  assert.deepEqual(nothing, []);
}));

// 4. "show me schools" with a real background but no goal yet → the list is
//    delivered. With hardly any background → nothing is scored or shown.
test('"show me schools" with a real background is delivered even when the goal is still missing', () => withDeterministicFlag(() => {
  const profile = {
    category: 'Graduate', degree: 'MBA', gpa: 3.6, gmat: 700, workYears: 5,
    currentRole: 'Analyst', currentCompany: 'Bank',
    achievementsImpact: 'Raised revenue 20%',
    leadershipEvidence: 'Led a team of 4', careerProgression: 'Promoted once',
  };
  const transformed = applyDeterministicKpiToResponse(respond(profile), {
    candidateState: { profile, message: 'show me schools' },
  });
  assert.ok(transformed.statePatch.scores);
  assert.ok(transformed.statePatch.programs?.length);
}));

test('"show me schools" with almost no background shows no scores and no programs', () => withDeterministicFlag(() => {
  const profile = { category: 'Graduate', degree: 'MBA' };
  const transformed = applyDeterministicKpiToResponse(respond(profile), {
    candidateState: { profile, message: 'show me schools' },
  });
  assert.equal(transformed.statePatch.scores, undefined);
  assert.equal(transformed.statePatch.programs, undefined);
}));

// 5. "continue" with all required present but only optional facts missing →
//    proceeds best-available (the required-facts guard must NOT fire).
test('"continue" with all required present proceeds best-available (optional-only gap is not a blocker)', () => withDeterministicFlag(() => {
  const { targetSchools, schoolChoice, ...optionalMissing } = RICH_MBA; // drop an optional fact
  const profile = { ...optionalMissing };
  const transformed = applyDeterministicKpiToResponse(respond(profile), {
    candidateState: { profile, message: 'continue', messages: [{ role: 'user', text: 'continue' }] },
  });
  assert.notEqual(transformed.metadata.reason, 'missing_required_facts');
  assert.notEqual(transformed.statePatch.scores, undefined);
}));

// 6. Program gate: programs present but the engine is in fallback → recovery.
test('gateProgramReadyReply suppresses programs generated on an unscored (fallback) profile', () => withDeterministicFlag(() => {
  const programs = Array.from({ length: 8 }, (_, i) => ({ name: `University ${i + 1}`, fit: 70 }));
  const text = 'Your recommended programs are ready.';
  const gated = gateProgramReadyReply({
    text, isUndergrad: false, parsedPrograms: programs, currentPrograms: [],
    candidateState: {
      insights: { deterministicKpiEngineFallback: true, deterministicKpiEngine: { enabled: true, fallback: false }, confirmationsNeeded: [] },
      scores: { overall: 70 },
    },
  });
  assert.equal(gated, PROGRAM_RECOVERY_REPLY);

  // Sanity: once scoring is genuinely complete, the same programs pass through.
  const passed = gateProgramReadyReply({
    text, isUndergrad: false, parsedPrograms: programs, currentPrograms: [],
    candidateState: {
      insights: { deterministicKpiEngineFallback: false, deterministicKpiEngine: { enabled: true, fallback: false }, confirmationsNeeded: [] },
      scores: { overall: 70, academic: 80 },
    },
  });
  assert.equal(passed, text);
}));

// 7. The authoritative advisor context no longer tells the model missing data
//    is "not a blocker".
test('advisor context no longer contains "not a blocker"', () => withDeterministicFlag(() => {
  const context = buildDeterministicAdvisorContext({ profile: RICH_MBA, scores: {}, chosenSchools: ['INSEAD'] });
  assert.ok(context, 'expected a non-empty advisor context');
  assert.doesNotMatch(context, /not a blocker/i);
  assert.match(context, /awaiting confirmation/i);
  assert.match(context, /Never present a partial score as a final score/i);
}));

// 8. A partial score exposes scoredCoverage so the UI can render it as partial.
test('a partial score surfaces scoredCoverage in insights', () => withDeterministicFlag(() => {
  const capped = ['professional', 'research', 'achievementsImpact', 'testScore', 'recommenders', 'goalClarity'];
  const profile = {
    category: 'Graduate', degree: 'MSc', gpa: 3.6, academic: 'GPA 3.6',
    narrative: 'I want this degree to pivot into data science because now is the right time.',
    whyDegree: 'pivot to data science', goalClarity: 'Become a data scientist', careerGoal: 'data scientist',
    profileCompleteness: { askedFields: [], confirmationAskCount: Object.fromEntries(capped.map(k => [k, 2])) },
  };
  const transformed = applyDeterministicKpiToResponse(respond(profile), {
    candidateState: { profile, message: 'continue', messages: [{ role: 'user', text: 'continue' }], insights: { confirmationsNeeded: capped } },
  });
  assert.notEqual(transformed.statePatch.scores, undefined);
  const coverage = transformed.statePatch.insights.scoredCoverage;
  assert.equal(coverage.total, 6, 'a master’s is scored on six things');
  assert.ok(coverage.scored >= 1 && coverage.scored < coverage.total, 'a partial score must report scored < total');
}));

test('once a school list exists, a detail to confirm never replaces the reply', () => withDeterministicFlag(() => {
  const profile = { ...RICH_MBA, community: 'Volunteering', volunteeringYears: undefined };
  const reply = 'Your CV reads well. Start with the payouts launch.';
  const transformed = applyDeterministicKpiToResponse({ raw: reply, message: reply, statePatch: { profile }, metadata: {} }, {
    candidateState: { profile, message: 'Please check my CV', scores: { overall: 70 }, programs: [{ name: 'Tuck', fit: 60 }] },
  });
  assert.match(transformed.message, /Your CV reads well/);
}));
