import test from 'node:test';
import assert from 'node:assert/strict';
import { hoursWords } from '../plan.js';

test('one hour is singular', () => {
  assert.deepEqual([1, 2, 1.5, 0.97, 0].map(hoursWords), ['1 hour', '2 hours', '1.5 hours', '1 hour', '0 hours']);
});
