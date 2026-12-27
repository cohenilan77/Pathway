import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRADUATE_DEGREE_OPTIONS,
  GRADUATE_DEGREE_PROMPT,
  GRADUATE_DEGREE_OTHER_PROMPT,
  needsGraduateDegree,
  resolveGraduateDegreeChoice,
  completedStageIndex,
  cvStageOpen,
  narrativeHasStarted,
  requiredNextStage,
  requestedStage,
  explainIfTooEarly,
} from '../candidate-stage-flow.js';

const STEPS = ['Profile', 'Recommender', 'Analysis', 'Programs', 'Narrative', 'Fit', 'CV', 'Essay', 'Interview'];
// The same "→ a | b | c" bubble parser the chat UI uses.
function parseBubbles(text) {
  const match = /→\s*(.+)$/.exec(text || '');
  if (!match) return null;
  return match[1].split('|').map((o) => o.trim()).filter(Boolean);
}

// --- 1. Graduate bubbles render correctly ----------------------------------

test('graduate degree prompt renders the requested clickable bubbles', () => {
  assert.deepEqual(GRADUATE_DEGREE_OPTIONS, ['MBA', 'LLM', 'MA', 'MSc', "Master's", 'MD', 'Other']);
  const bubbles = parseBubbles(GRADUATE_DEGREE_PROMPT);
  assert.deepEqual(bubbles, ['MBA', 'LLM', 'MA', 'MSc', "Master's", 'MD', 'Other']);
});

test('graduate track waits for a specific degree before proceeding', () => {
  assert.equal(needsGraduateDegree({ category: 'Graduate', degree: 'Graduate' }), true);
  assert.equal(needsGraduateDegree({ category: 'Graduate', degree: '' }), true);
  assert.equal(needsGraduateDegree({ category: 'Graduate', degree: 'MBA' }), false);
  assert.equal(needsGraduateDegree({ category: 'Undergraduate', degree: 'Undergraduate' }), false);
  assert.equal(needsGraduateDegree({}), false);
});

// --- 2. Free-text degree works ---------------------------------------------

test('clicked graduate bubbles save category + degree', () => {
  assert.deepEqual(resolveGraduateDegreeChoice('MBA'), { category: 'Graduate', degree: 'MBA' });
  assert.deepEqual(resolveGraduateDegreeChoice("Master's"), { category: 'Graduate', degree: "Master's" });
});

test('free-text degrees outside the bubbles are accepted verbatim', () => {
  assert.deepEqual(resolveGraduateDegreeChoice('MFin'), { category: 'Graduate', degree: 'MFin' });
  assert.deepEqual(resolveGraduateDegreeChoice('Data Science'), { category: 'Graduate', degree: 'Data Science' });
  assert.deepEqual(resolveGraduateDegreeChoice('  Finance  '), { category: 'Graduate', degree: 'Finance' });
});

test('Other asks for the exact degree and keeps waiting', () => {
  assert.deepEqual(resolveGraduateDegreeChoice('Other'), { other: true });
  assert.equal(resolveGraduateDegreeChoice(''), null);
  assert.match(GRADUATE_DEGREE_OTHER_PROMPT, /exact degree or field/i);
});

// --- 3. Programs → choose schools → narrative ------------------------------

const profile = { category: 'Graduate', degree: 'MBA', workExperience: '4 years' };
const scores = { overall: 70 };
const programs = [{ name: 'MIT' }];
const at = (facts) => STEPS[completedStageIndex(facts)];

test('the stepper moves one saved piece of work at a time', () => {
  assert.equal(at({}), 'Profile');
  assert.equal(at({ profile: { category: 'Graduate', degree: 'Graduate' } }), 'Profile');
  assert.equal(at({ profile: { category: 'Graduate', degree: 'MBA' } }), 'Profile');
  assert.equal(at({ profile }), 'Recommender');
  assert.equal(at({ profile, scores }), 'Analysis');
  assert.equal(at({ profile, scores, programs }), 'Programs');
  assert.equal(at({ profile, scores, programs, chosenSchools: ['MIT'] }), 'Narrative');
  const chosen = { profile, scores, programs, chosenSchools: ['MIT'] };
  assert.equal(at({ ...chosen, narrativeText: 'My story' }), 'CV');
  assert.equal(at({ ...chosen, essays: { MIT: { text: 'Draft' } } }), 'Essay');
  assert.equal(at({ ...chosen, interviews: { MIT: { rating: 4 } } }), 'Interview');
});

test('an unconfirmed school list keeps the choice open, and an empty essay does not count', () => {
  assert.equal(at({ profile, scores, programs, essays: { MIT: { text: 'Draft' } } }), 'Programs');
  assert.equal(at({ profile, scores, programs, chosenSchools: ['MIT'], essays: { MIT: { text: '' } } }), 'Narrative');
});

test('undergraduate steps also follow saved work, not the wording of a message', () => {
  const step = (facts) => completedStageIndex({ profile: { category: 'Undergraduate', degree: 'Undergraduate', ...facts } });
  assert.equal(step({}), 0);
  assert.equal(step({ grade: '11' }), 1);
  assert.equal(step({ grade: '11', activities: 'Robotics' }), 2);
  assert.equal(step({ grade: '11', sat: 1400 }), 4);
});

test('a CV request opens CV work for the guardrail only after schools are chosen', () => {
  const chat = [{ role: 'user', text: 'Help with my CV' }];
  assert.equal(cvStageOpen({ stepIdx: 3, chat }), false);
  assert.equal(cvStageOpen({ stepIdx: 4, chosenSchools: ['MIT'], chat }), true);
  assert.equal(cvStageOpen({ stepIdx: 4, chosenSchools: ['MIT'], chat: [{ role: 'ai', text: 'your CV' }] }), false);
});

test('after schools are chosen the narrative & strategy message is shown', () => {
  const required = requiredNextStage({ scores: { overall: 70 }, programs: [{ name: 'A' }], chosenSchools: ['MIT'], narrative: null });
  assert.equal(required.stage, 'Narrative & Strategy');
  assert.match(required.message, /Now let’s shape your Narrative & Strategy\./);
});

// --- 4. CV cannot start before narrative -----------------------------------

test('narrativeHasStarted keys off chosen schools or a chosen narrative', () => {
  assert.equal(narrativeHasStarted({ chosenSchools: [], narrative: null }), false);
  assert.equal(narrativeHasStarted({ chosenSchools: ['MIT'], narrative: null }), true);
  assert.equal(narrativeHasStarted({ chosenSchools: [], narrative: 'upgrade' }), true);
});

test('explainIfTooEarly guards a CV request made before narrative', () => {
  const msg = explainIfTooEarly(
    { scores: { overall: 70 }, programs: [{ name: 'A' }], chosenSchools: [], narrative: null },
    'Can we work on my CV now?',
  );
  assert.match(msg, /choose your target schools/i);
});

// --- 5. Jump-ahead requests ------------------------------------------------

test('requestedStage recognizes jump-ahead intents; explainIfTooEarly blocks them', () => {
  assert.equal(requestedStage('help me start my essays'), 'Essays');
  assert.equal(requestedStage('can we do interview prep'), 'Interviews');
  assert.equal(requestedStage('just chatting'), null);

  const essayTooEarly = explainIfTooEarly(
    { scores: { overall: 70 }, programs: [{ name: 'A' }], chosenSchools: ['MIT'], narrative: 'upgrade', cvUnlocked: false },
    'let us start essays',
  );
  assert.match(essayTooEarly, /CV/i);
});
