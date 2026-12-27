import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeSession } from '../session-merge.js';
import { normalizeReminders } from '../reminders.js';
import { reminderForDate, dateChange, withPlanner } from '../planner.js';

const one = { id: 'r1', title: 'Call the referee', kind: 'task', dueAt: Date.parse('2027-02-01'), status: 'scheduled' };
const two = { ...one, id: 'r2', title: 'Book the test' };
const now = Date.parse('2026-12-01T10:00:00');

test('reminders stored in another shape are recovered, and the save goes through', () => {
  const stored = { reminders: { upsert: [one], remove: [] }, essayText: 'Draft' };
  assert.deepEqual(normalizeReminders(stored.reminders).map(item => item.id), ['r1']);
  const merged = mergeSession(stored, { reminders: { upsert: [two], remove: [] }, essayText: 'New draft' });
  assert.deepEqual(merged.reminders.map(item => item.id), ['r1', 'r2']);
  assert.equal(merged.essayText, 'New draft');
  for (const broken of ['text', 7, {}, null, { upsert: 'x', remove: 3 }]) {
    assert.deepEqual(mergeSession({ reminders: broken }, { reminders: { upsert: [two] } }).reminders.map(item => item.id), ['r2']);
    assert.deepEqual(normalizeReminders(broken), []);
  }
  for (const broken of ['text', 7, ['x']]) {
    const next = mergeSession({ planner: broken, essayReviews: broken }, { planner: { limit: 2 }, essayReviews: { A: { reviewedAt: 1 } } });
    assert.deepEqual(next.planner, { limit: 2 });
    assert.deepEqual(next.essayReviews, { A: { reviewedAt: 1 } });
  }
});

test('one reminder per school date, whichever tab saved last', () => {
  const first = reminderForDate([], 'Alpha', '2027-03-01', null, now);
  const second = reminderForDate([], 'Alpha', '2027-05-01', null, now + 1000);
  assert.equal(first[0].id, second[0].id);
  let saved = mergeSession({}, { planner: dateChange('Alpha', '2027-03-01'), reminders: { upsert: first } });
  saved = mergeSession(saved, { planner: dateChange('Alpha', '2027-05-01'), reminders: { upsert: second } });
  assert.deepEqual(saved.reminders.map(item => item.title), [second[0].title]);
  // A reminder saved under an earlier id for the same school goes too.
  const earlier = { ...first[0], id: 'rem_1_0' };
  const merged = mergeSession({ reminders: [earlier, one] }, { reminders: { upsert: second } });
  assert.deepEqual(merged.reminders.map(item => item.id), ['r1', second[0].id]);
  const done = first.map(item => ({ ...item, status: 'done' }));
  assert.equal(reminderForDate(done, 'Alpha', '2027-05-01', '2027-03-01', now).length, 1);
  assert.deepEqual(withPlanner({}, dateChange('Alpha', '2027-05-01')), saved.planner);
});
