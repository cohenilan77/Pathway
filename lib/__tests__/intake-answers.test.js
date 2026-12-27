import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCandidateFacts, isIntakeDetour } from '../candidate-facts.js';

const WHERE = 'Where do you want to study? → USA | UK | Europe | Open to anywhere';
const GOAL = 'What do you want to do right after the program? → Consulting | Product or tech | Finance or investing | My own company';

const facts = (question, answer) => buildCandidateFacts({
  candidateType: 'MBA',
  profile: { category: 'Graduate', degree: 'MBA' },
  messages: [{ role: 'ai', text: question }, { role: 'user', text: answer }],
});

test('requests, refusals and bare replies are not saved as a destination', () => {
  for (const answer of ['Please help me with my CV', 'No', 'Not the USA', 'Can you tell us more', 'yes', 'not yet', 'anywhere but the US', 'thank you']) {
    assert.equal(isIntakeDetour(WHERE, answer), true, answer);
    const result = facts(WHERE, answer);
    assert.equal(result.destination || '', '', answer);
    assert.deepEqual([].concat(result.targetCountries || []), [], answer);
  }
});

test('short direct destinations are saved', () => {
  for (const [answer, expected] of [['USA', 'USA'], ['the US', 'USA'], ['Singapore', 'Singapore'], ['Hong Kong or Singapore', 'Hong Kong or Singapore'], ['Open to anywhere', 'Global'], ['I would like to study in the USA', 'USA']]) {
    assert.equal(isIntakeDetour(WHERE, answer), false, answer);
    assert.equal(facts(WHERE, answer).destination, expected, answer);
  }
});

test('two places are not refused', () => {
  assert.equal(isIntakeDetour(WHERE, 'UK and Europe'), false);
  assert.match(facts(WHERE, 'UK and Europe').destination, /UK/);
});

test('a goal in the candidate\'s own words is still accepted', () => {
  for (const answer of ['I want to move into climate venture capital', 'Consulting', 'Build a company that helps farmers', 'My own company']) {
    assert.equal(isIntakeDetour(GOAL, answer), false, answer);
    assert.equal(facts(GOAL, answer).postMbaGoal, answer);
  }
  for (const answer of ['Please help with my essay', 'No', 'I would rather talk about my CV', 'What do most people do']) {
    assert.equal(isIntakeDetour(GOAL, answer), true, answer);
    assert.ok(!facts(GOAL, answer).postMbaGoal, answer);
  }
});

test('only intake questions are guarded', () => {
  assert.equal(isIntakeDetour('What made you choose this path?', 'please help'), false);
});
