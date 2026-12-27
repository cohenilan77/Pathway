import test from 'node:test';
import assert from 'node:assert/strict';
import { checkNotice } from '../notice.js';

const cv = 'Product Lead, Northwind Payments. Led a team of 6 and grew monthly volume by 40%. BSc Economics, University of Leeds. GPA 3.6.';
const good = 'A school will see that you "grew monthly volume by 40%" while leading people. Your file has no test score yet, which matters for an MBA. Choosing schools next tells us what score you need.';

test('a notice built from the CV passes', () => assert.equal(checkNotice(good, [cv]), good));

test('a notice is left out when it invents, predicts or quotes nothing', () => {
  for (const bad of [
    'You "grew monthly volume by 40%" and led 25 people.',
    'You "grew monthly volume by 40%" at Goldman.',
    'You "grew monthly volume by 40%", so your chances are good.',
    'You have shown strong leadership in your career so far.',
    'You "doubled the revenue" of your team.',
    'What do you want next?',
    '',
  ]) assert.equal(checkNotice(bad, [cv]), '', bad);
});

test('it must speak of the same first gap as the card', () => {
  const cv = 'Led a team of 8';
  const text = 'You "Led a team of 8", which shows ownership. No test score is shown yet, so choose schools first.';
  assert.equal(checkNotice(text, [cv], 'testScore'), text);
  assert.equal(checkNotice(text, [cv], 'community'), '');
});
