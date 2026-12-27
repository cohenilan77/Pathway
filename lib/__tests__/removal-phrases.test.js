import test from 'node:test';
import assert from 'node:assert/strict';
import { exclusionChange, keepReply, removalQuestion } from '../exclusions.js';
import { statedExclusions } from '../intake-reading.js';

const outcome = text => (statedExclusions(text).length ? 'out' : removalQuestion(text, []) ? 'ask' : 'none');

test('a later removal is taken or asked about, never ignored', () => {
  for (const text of [
    'Remove the American schools from my list', 'I’ve decided against Australia', 'The US is off the table now', 'I can’t get a visa for the UK, so drop those',
    'Please take the UK schools off my list', 'I’m no longer considering Canada', 'Forget about Germany', 'Cross France off',
    'Switzerland is too expensive for me, not going there', 'I changed my mind about Singapore, drop it', 'Australia is out for me now',
    'We can’t move to the US anymore', 'Scrap Spain', 'I’d rather not go to China',
  ]) assert.notEqual(outcome(text), 'none', text);
});

test('a mention that may not be a removal leaves the schools in', () => {
  for (const text of [
    'I can’t get a visa for the UK until June', 'I don’t mind the US', 'Not only the UK, Canada too', 'I have no experience in Germany yet',
    'Why not Australia?', 'No problem, the US works', 'I won’t rule out Canada', 'I grew up in India', 'Tell me about schools in France',
  ]) assert.deepEqual(statedExclusions(text), [], text);
  for (const text of ['I don’t mind the US', 'Not only the UK, Canada too', 'Why not Australia?', 'No problem, the US works', 'I won’t rule out Canada', 'I grew up in India', 'Tell me about schools in France']) {
    assert.equal(removalQuestion(text, []), '', text);
  }
});

test('the question is short, and either answer is understood', () => {
  const question = removalQuestion('I can’t get a visa for the UK, so drop those', []);
  assert.equal(question, 'Should I leave out schools in the UK? → Yes, leave out the UK | No, keep them');
  assert.deepEqual(exclusionChange('Yes, leave out the UK', {}).excludedCountries, ['UK']);
  assert.equal(exclusionChange('No, keep them', {}), null);
  assert.equal(keepReply('No, keep them', question), 'Noted, they stay in.');
  assert.equal(keepReply('No, keep them', 'Anything else?'), '');
  // Already left out: nothing to ask.
  assert.equal(removalQuestion('Forget about Germany', ['Germany']), '');
});
