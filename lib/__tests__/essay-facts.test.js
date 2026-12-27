import test from 'node:test';
import assert from 'node:assert/strict';
import { addsFact, checkReplacements } from '../essay-facts.js';

const sources = ['I led a team that rebuilt payouts at Northwind.', { gpa: '3.6', workYears: 6, achievementsImpact: 'Grew revenue 30%' }];

test('a replacement built from the candidate’s own material stays', () => {
  for (const text of ['At Northwind, I led the team that rebuilt payouts.', 'I grew revenue 30%. We rebuilt payouts.', 'Rebuilding payouts was the work I led for 6 years.']) {
    assert.equal(addsFact(text, sources), null, text);
  }
});

test('a number or a name the candidate never gave is caught', () => {
  assert.equal(addsFact('I cut failed payouts by 40%.', sources), 'number');
  assert.equal(addsFact('We doubled payouts.', sources), 'number');
  assert.equal(addsFact('I led the team that rebuilt payouts for Stripe.', sources), 'name');
});

test('the caught replacement becomes a question', () => {
  const review = checkReplacements({ specificFeedback: [{ line: 'a', issue: 'i', replacement: 'We saved 2 days.' }, { line: 'b', issue: 'j', replacement: 'I led a team.' }] }, sources);
  assert.equal(review.specificFeedback[0].replacement, undefined);
  assert.match(review.specificFeedback[0].ask, /^Can you add the result/);
  assert.equal(review.specificFeedback[1].replacement, 'I led a team.');
});
