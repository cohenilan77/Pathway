import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCandidateFacts, goalCorrection, isIntakeDetour } from '../candidate-facts.js';
import { isRequestText } from '../intake-reading.js';
import { WORK_QUESTIONS } from '../candidate-facts.js';

const goalQuestion = 'What do you want to do right after the program?';
const questions = [goalQuestion, 'Where do you want to study?', 'Should I recommend schools, or do you have some in mind?',
  'When do you want to apply?', ...Object.values(WORK_QUESTIONS).map(item => item.question)];
const timed = (label, run) => {
  const from = performance.now();
  run();
  const ms = performance.now() - from;
  assert.ok(ms < 1000, `${label} took ${Math.round(ms)} ms`);
};

for (const [name, text] of [
  ['newlines', `x${'\n'.repeat(100000)}x`],
  ['capital letters', 'A'.repeat(100000)],
  ['short openers', 'ok,'.repeat(33000)],
  ['punctuation', `x${'!'.repeat(100000)}x`],
  ['spaces', `x${' '.repeat(100000)}x`],
]) {
  test(`long messages of ${name} are read quickly`, () => {
    for (const question of questions) {
      timed(`detour: ${question}`, () => isIntakeDetour(question, text));
      timed(`correction: ${question}`, () => goalCorrection(question, text));
      timed(`facts: ${question}`, () => buildCandidateFacts({ messages: [{ role: 'ai', text: question }, { role: 'user', text }] }));
    }
  });
}

test('requests are still recognised after a line break or an opener', () => {
  for (const text of ['Thanks.\nhelp me with my CV', 'ok, so, please show me the list', '\n\n  explain that', 'Fine; let’s talk']) assert.ok(isRequestText(text), text);
  assert.ok(!isRequestText('I want to help small shops grow'));
});

test('a long pasted CV or essay is handled as before', () => {
  const cv = `Here is my CV\n${'Led a team of five. Grew revenue by 20%.\n'.repeat(60)}`;
  const essay = 'I want to build tools that help small shops grow. '.repeat(20);
  for (const question of questions) assert.equal(isIntakeDetour(question, cv), false);
  assert.equal(isIntakeDetour(goalQuestion, essay), false);
  assert.equal(isIntakeDetour(goalQuestion, `Can you review my essay: ${essay}`), true);
});
