import test from 'node:test';
import assert from 'node:assert/strict';
import { focusStart, isOpenQuestion, numberQuestion, parseOptions, splitQuestion } from '../advisor-turn.js';
import { hasPendingQuestion, buildReturningCandidateMessage } from '../returning-candidate.js';

test('the question is separated from its context and no text is lost', () => {
  assert.deepEqual(splitQuestion('Nice, a real app. How many hours a week do you spend on it?'), { lead: 'Nice, a real app.', question: 'How many hours a week do you spend on it?', after: '' });
  assert.equal(splitQuestion('Welcome back, Maya! 👋 Good to see you — want one more step?').question, 'Good to see you — want one more step?');
  assert.deepEqual(splitQuestion('Your GPA is 3.8 now. Is it out of 4.0?'), { lead: 'Your GPA is 3.8 now.', question: 'Is it out of 4.0?', after: '' });
  assert.equal(splitQuestion('Which one? Take your time.').after, 'Take your time.');
  assert.equal(splitQuestion('No question here.').lead, 'No question here.');
  const long = `${'word '.repeat(60)}?`;
  assert.equal(splitQuestion(long).lead, long.trim());
});

test('options and open questions are recognised', () => {
  assert.deepEqual(parseOptions('Grade? → 9th | 10th').options, ['9th', '10th']);
  assert.equal(parseOptions('Go → there'), null);
  assert.equal(isOpenQuestion({ role: 'ai', text: 'Why?' }), true);
  assert.equal(isOpenQuestion({ role: 'user', text: 'Why?' }), false);
});

test('a slider only appears for clear number questions', () => {
  assert.equal(numberQuestion('How many hours a week does it take?').unit, 'hours a week');
  assert.equal(numberQuestion('How many people does it reach?').unit, 'people');
  assert.equal(numberQuestion('What is your GPA?'), null);
  assert.equal(numberQuestion('Which hours suit you?'), null);
});

test('the latest exchange is in focus', () => {
  const ai = { role: 'ai' }; const user = { role: 'user' };
  assert.equal(focusStart([]), 0);
  assert.equal(focusStart([ai]), 0);
  assert.equal(focusStart([ai, user]), 1);
  assert.equal(focusStart([ai, user, ai]), 1);
  assert.equal(focusStart([ai, user, ai, ai]), 3);
});

test('a returning student sees the open question, not a general welcome over it', () => {
  const chat = [{ role: 'ai', text: 'Hi' }, { role: 'user', text: 'Coding' }, { role: 'ai', text: 'How many hours? → 1-3 | 4-7' }];
  assert.equal(hasPendingQuestion(chat), true);
  assert.equal(buildReturningCandidateMessage({ profile: { name: 'Maya', category: 'Undergraduate' }, chat }), null);
  const closed = [...chat, { role: 'user', text: '4-7' }, { role: 'ai', text: 'Saved. See you soon.' }];
  assert.match(buildReturningCandidateMessage({ profile: { name: 'Maya', category: 'Undergraduate' }, chat: closed }), /^Welcome back, Maya/);
});

test('a single action after a finished sentence is a button, an arrow in prose is not', () => {
  assert.deepEqual(parseOptions('The list needs one more pass. → Build my school list now'), { mainText: 'The list needs one more pass.', options: ['Build my school list now'] });
  assert.equal(parseOptions('You moved from Analyst → Manager'), null);
  assert.equal(parseOptions('Done. → You then grew the team. That matters.'), null);
});
