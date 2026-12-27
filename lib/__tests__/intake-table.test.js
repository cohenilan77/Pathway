import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCandidateFacts, goalCorrection, isIntakeDetour } from '../candidate-facts.js';

const WHERE = 'Where do you want to study? → USA | UK | Europe | Open to anywhere';
const GOAL = 'What do you want to do right after the program? → Consulting | Product or tech | Finance or investing | My own company';

const facts = (question, answer, profile = {}) => buildCandidateFacts({
  candidateType: 'MBA',
  profile: { category: 'Graduate', degree: 'MBA', ...profile },
  messages: [{ role: 'ai', text: question }, { role: 'user', text: answer }],
});

const GOALS = [
  'I could see myself in consulting',
  'Ideally consulting, but I could also do product',
  'I want to work at a company that could scale climate tech',
  'PM at an essay-grading edtech startup',
  'Use what is on my CV and move into strategy',
  'As my CV shows, I want to stay in payments and lead a fintech',
  'I want to help with financial inclusion in Africa',
  'Help underbanked people get access to credit',
  'What I really want is to run a fintech',
  'How I see it: consulting first, then my own company',
  'Lead a team, then start a company. Help founders in emerging markets.',
  'I would rather go into private equity than consulting',
  'Please go with consulting',
  // Not from the QA list.
  'Something that could help hospitals cut waiting times',
  'Help with the energy transition, probably in a utility',
  'What we are building now, but as its general manager',
  'Edit a business magazine',
  'Show business, on the producing side',
  'Run the resume-screening product at a hiring company',
  'I could see myself in venture capital',
  'Move into consulting, then help with social impact',
];

const NOT_GOALS = [
  'Please help me with my CV', 'No', 'Can you tell us more', 'Yes', 'please',
  'Help me with my essay first', 'could you explain the options', 'What do most people do',
  'I want help with my resume', 'show me some examples', 'Please review my CV',
  'I would rather talk about my essays', 'how about we start with the essay', 'my CV please',
];

test('goals in the candidate\'s own words are saved, requests are not', () => {
  for (const answer of GOALS) {
    assert.equal(isIntakeDetour(GOAL, answer), false, answer);
    assert.ok(facts(GOAL, answer).postMbaGoal, answer);
  }
  for (const answer of NOT_GOALS) {
    assert.equal(isIntakeDetour(GOAL, answer), true, answer);
    assert.ok(!facts(GOAL, answer).postMbaGoal, answer);
  }
});

const PLACES = {
  'New York City area': ['New York City'],
  'The San Francisco area or Boston': ['San Francisco', 'Boston'],
  'UK and Europe': ['UK', 'Europe'],
  'uk or europe': ['UK', 'Europe'],
  'Europe and the UK': ['UK', 'Europe'],
  'Consulting, and I want to study in the UK or Europe': ['UK', 'Europe'],
  'Europe, not the UK': ['Europe'],
  'Anywhere but the US': ['Anywhere except USA'],
  'UK, Europe, maybe Singapore': ['UK', 'Europe', 'Singapore'],
  'INSEAD or LBS, so France or the UK': ['UK', 'France'],
  'Ideally the US but open to Europe': ['USA', 'Europe'],
  'Could be US or UK': ['USA', 'UK'],
  'UK please': ['UK'],
  'US or UK': ['USA', 'UK'],
  'Hong Kong': ['Hong Kong'],
  'Somewhere in Europe': ['Europe'],
  // Not from the QA list.
  'Canada, but not the United States': ['Canada'],
  'anywhere except the UK': ['Anywhere except UK'],
  "I don't want the US, so Canada or Europe": ['Canada', 'Europe'],
  'Europe excluding the UK and the US': ['Europe'],
  'Switzerland and Germany': ['Switzerland', 'Germany'],
  'Probably Boston or New York': ['Boston', 'New York'],
  'Either the UK or Canada': ['UK', 'Canada'],
};

const NOT_PLACES = [
  'Please help me with my CV', 'No', 'Not the USA', 'Can you tell us more',
  'Either works', 'Both', 'No preference', 'Wherever has the best consulting placement',
  'Consulting', 'Something in healthcare', 'General management', 'Actually, I meant climate investing, not product',
  // Not from the QA list.
  'whichever is best', 'Same as before', 'not the UK or the US', 'I never want to live in Canada',
  'Private equity', 'Any of them',
];

test('destinations are read in full, without the places ruled out', () => {
  for (const [answer, expected] of Object.entries(PLACES)) {
    assert.equal(isIntakeDetour(WHERE, answer), false, answer);
    const found = [].concat(facts(WHERE, answer).targetCountries || []);
    assert.deepEqual([...found].sort(), [...expected].sort(), answer);
  }
  for (const answer of NOT_PLACES) {
    const result = facts(WHERE, answer);
    assert.deepEqual([].concat(result.targetCountries || []), [], answer);
    assert.equal(result.destination || '', '', answer);
  }
});

test('a correction of the goal at the location question replaces it', () => {
  for (const [answer, goal] of [
    ['Actually, I meant climate investing, not product', 'climate investing'],
    ['Actually, I meant product, not consulting', 'product'],
    ['Sorry, change my goal to investment banking', 'investment banking'],
    ['Consulting', 'Consulting'],
    ['I want to move into venture capital instead', 'I want to move into venture capital instead'],
  ]) {
    assert.equal(goalCorrection(WHERE, answer), goal, answer);
    assert.equal(isIntakeDetour(WHERE, answer), true, answer);
    assert.equal(facts(WHERE, answer, { postMbaGoal: 'Product or tech' }).postMbaGoal, goal, answer);
  }
  for (const answer of ['USA', 'Wherever has the best consulting placement', 'Actually, change that to Canada', 'Can you tell us more']) {
    assert.equal(goalCorrection(WHERE, answer), '', answer);
  }
});
