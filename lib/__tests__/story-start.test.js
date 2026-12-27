import test from 'node:test';
import assert from 'node:assert/strict';
import { firstPaidMessage, justSwitchedOn, nextStep, storyOpening } from '../next-step.js';
import { buildReturningCandidateMessage } from '../returning-candidate.js';
import { N1_QUESTION, R1_QUESTION } from '../selection-continuity.js';

const profile = { category: 'Graduate', degree: 'MBA', postMbaGoal: 'Consulting', lastSeenPlan: 'free' };
const paid = { profile, scores: { overall: 70 }, programs: [{ name: 'A' }], chosenSchools: ['A'], cvText: 'cv', plan: 'ai' };

test('starting the story sends nothing in the candidate’s name', () => {
  const step = nextStep(paid);
  assert.equal(step.id, 'story');
  assert.equal(step.message, undefined);
  assert.equal(step.story, true);
});

test('the story opens with its first question, asked once', () => {
  const opened = storyOpening([{ role: 'ai', text: 'Your target schools are saved.' }], profile);
  assert.ok(opened.endsWith(N1_QUESTION));
  assert.doesNotMatch(opened, /welcome back|where you stopped|already/i);
  assert.equal(storyOpening([{ role: 'ai', text: opened }], profile), null);
  // A follow-up in other words is left open, not asked over.
  assert.equal(storyOpening([{ role: 'ai', text: opened }, { role: 'user', text: 'x' }, { role: 'ai', text: 'What did that change for you?' }], profile), null);
  // The message the plan opens with has asked it already.
  assert.equal(storyOpening([{ role: 'ai', text: firstPaidMessage('ai', profile) }], profile), null);
  assert.ok(storyOpening([], { category: 'Postgraduate / Doctoral', degree: 'PhD' }).endsWith(R1_QUESTION));
});

test('the first visit after a plan is switched on is not greeted as a return', () => {
  assert.equal(justSwitchedOn(profile, 'ai'), true);
  assert.equal(justSwitchedOn(profile, 'free'), false);
  assert.equal(justSwitchedOn({ ...profile, lastSeenPlan: 'ai' }, 'ai'), false);
  assert.equal(justSwitchedOn({}, 'ai'), false);
  const chat = [{ role: 'user', text: 'a' }, { role: 'ai', text: 'b' }, { role: 'user', text: 'c' }];
  const at = plan => buildReturningCandidateMessage({ user: { name: 'Test' }, profile, chat, plan, step: nextStep(paid) });
  assert.equal(at('ai'), null);
  assert.ok(at('free'));
});
