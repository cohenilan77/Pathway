import test from 'node:test';
import assert from 'node:assert/strict';
import { schoolsHint } from '../platform-hints.js';

const school = (name, fit) => ({ name, fit });

test('schools that tie on fit are not ranked in words', () => {
  const hint = schoolsHint({ programs: [school('Alpha', 85), school('Beta', 85), school('Gamma', 85), school('Delta', 70)] });
  assert.equal(hint.text, '3 schools share the highest fit on this list.');
  assert.deepEqual(hint.actions, []);
});

test('one school ahead of the rest is named', () => {
  const hint = schoolsHint({ programs: [school('Alpha', 85), school('Beta', 80)] });
  assert.equal(hint.text, 'Alpha is the closest fit on this list.');
  assert.equal(hint.actions[0].name, 'Alpha');
});
