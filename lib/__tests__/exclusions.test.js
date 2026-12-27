import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedPrograms, liftedExclusions } from '../exclusions.js';
import { readPlaces } from '../intake-reading.js';

test('the reader says what was ruled out', () => {
  for (const [reply, excluded] of [['Anywhere but the US', ['USA']], ['Europe rather than the US', ['USA']], ['Europe, not the UK', ['UK']], ['anywhere except the US or the UK', ['USA', 'UK']], ['USA', []], ['Open to anywhere', []]]) {
    assert.deepEqual(readPlaces(reply).excluded, excluded, reply);
  }
});

test('a later message lifts an exclusion only when it plainly says so', () => {
  const lifted = ['Actually, the US is fine', 'the US is ok now', 'include US schools too', "I'm open to the States after all", 'Can you add US schools?', 'USA works too'];
  const kept = ['Is the US fine?', 'the US is not fine', "don't include the US", 'Anywhere but the US', 'My US visa is fine to discuss later, not the schools', 'tell us more', 'What about the UK?', 'I worked in the US and it was fine'];
  for (const reply of lifted) assert.deepEqual(liftedExclusions(reply, ['USA']), ['USA'], reply);
  for (const reply of kept) assert.deepEqual(liftedExclusions(reply, ['USA']), [], reply);
});

test('programmes are placed by country, region or city', () => {
  const at = (location, name = 'S') => ({ name, location });
  const names = (list, excluded) => allowedPrograms(list, excluded).map((item) => item.location || item.name);
  const list = [at('Cambridge, MA'), at('Cambridge, UK'), at('London, ON'), at('London'), at('Berlin, DE'), at('Hong Kong SAR'), at('Atlanta, Georgia'), at('', 'University of Toronto'), at('')];
  assert.deepEqual(names(list, ['USA']), ['Cambridge, UK', 'London, ON', 'London', 'Berlin, DE', 'Hong Kong SAR', 'University of Toronto']);
  assert.deepEqual(names(list, ['UK']), ['Cambridge, MA', 'London, ON', 'Berlin, DE', 'Hong Kong SAR', 'Atlanta, Georgia', 'University of Toronto']);
  assert.deepEqual(names(list, ['Europe']), ['Cambridge, MA', 'London, ON', 'Hong Kong SAR', 'Atlanta, Georgia', 'University of Toronto']);
  assert.deepEqual(allowedPrograms(list, []), list);
  assert.deepEqual(allowedPrograms(list, undefined), list);
});
