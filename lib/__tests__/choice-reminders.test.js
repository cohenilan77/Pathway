import test from 'node:test';
import assert from 'node:assert/strict';
import { followChoice } from '../planner.js';

const now = new Date(2027, 0, 1).getTime();
const planner = { 'date:Alpha': '2027-03-01' };
const refs = list => list.filter(item => item.ref === 'date:Alpha').length;

test('a date reminder leaves with its school and returns once', () => {
  const added = followChoice([], planner, [], ['Alpha'], now);
  assert.equal(refs(added), 1);
  const removed = followChoice(added, planner, ['Alpha'], [], now);
  assert.equal(refs(removed), 0);
  // The date itself is kept, so adding the school again brings both back.
  assert.equal(planner['date:Alpha'], '2027-03-01');
  const again = followChoice(followChoice(removed, planner, [], ['Alpha'], now), planner, [], ['Alpha'], now);
  assert.equal(refs(again), 1);
});

test('schools that stay chosen keep their reminders as they are', () => {
  const list = [{ id: 'x', ref: 'date:Alpha', title: 't', kind: 'task', dueAt: now }];
  assert.equal(followChoice(list, planner, ['Alpha'], ['Alpha', 'Beta'], now), list);
});
