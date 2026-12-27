import test from 'node:test';
import assert from 'node:assert/strict';
import { firstPaidMessage, nextStep, storyOpening } from '../next-step.js';
import { N1_QUESTION, N2_QUESTION, NARRATIVE_QUESTIONS } from '../selection-continuity.js';

const profile = { category: 'Graduate', degree: 'MBA', postMbaGoal: 'Consulting' };
const ai = text => ({ role: 'ai', text });
const me = text => ({ role: 'user', text });
const moment = 'At 2am our payout system failed and I wanted to fix problems like this.';
const answered = [ai(firstPaidMessage('ai', profile)), me(moment), ai('What concrete impact do you want in 5-10 years?')];

test('a moment already told is never asked for again', () => {
  // The follow-up is still open, so nothing is added.
  assert.equal(storyOpening(answered, profile), null);
  // Later, after other things were said, the story goes on from the student's own words.
  const opened = storyOpening([...answered, ai('Feedback on your essay is ready.')], profile);
  assert.ok(opened.includes(`“${moment}”`), opened);
  assert.ok(opened.includes(N2_QUESTION), opened);
  assert.ok(!opened.includes(N1_QUESTION), opened);
});

test('a plan switched on again does not repeat the first task', () => {
  const said = firstPaidMessage('ai_strategy', profile, 'Sam', answered);
  assert.doesNotMatch(said, /moment that made you/);
  assert.match(said, /Your strategist is Sam\./);
});

test('once every part is answered the next step is the one after the story', () => {
  const chat = NARRATIVE_QUESTIONS.flatMap((question, i) => [ai(question), me(`A full answer to part ${i + 1} of the story.`)]);
  assert.equal(storyOpening(chat, profile), null);
  const saved = { profile, scores: { overall: 60 }, programs: [{ name: 'A' }], chosenSchools: ['A'], plan: 'ai', cvText: 'CV', chat };
  assert.equal(nextStep(saved).id, 'essays');
  assert.equal(nextStep({ ...saved, chat: chat.slice(0, 2) }).id, 'story');
});

test('a question back or a tap is not taken as an answer', () => {
  const opened = storyOpening([ai(N1_QUESTION), me('Why do you ask that?'), ai('So that your essays agree.')], profile);
  assert.ok(opened.includes(N1_QUESTION), opened);
  assert.ok(!opened.includes('“'), opened);
});
