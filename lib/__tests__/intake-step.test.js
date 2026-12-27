import test from 'node:test';
import assert from 'node:assert/strict';
import { nextStep } from '../next-step.js';

const profile = { category: 'Graduate', degree: 'MBA', achievementsImpact: 'Launched payouts' };

test('Continue is offered only where there is a question to answer', () => {
  const asked = nextStep({ profile, chat: [{ role: 'ai', text: 'What do you want to do next? → Consulting | Not sure yet' }] });
  assert.deepEqual([asked.title, asked.actionLabel, asked.message], ['Answer the last questions', 'Continue', undefined]);
  const done = nextStep({ profile, chat: [{ role: 'ai', text: 'Which one? → A | B' }, { role: 'user', text: 'Not sure yet' }, { role: 'ai', text: 'Noted.' }] });
  assert.deepEqual([done.title, done.actionLabel, done.message], ['Get your analysis', 'Show it', 'Show my analysis']);
});
