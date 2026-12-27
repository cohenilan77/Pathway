import test from 'node:test';
import assert from 'node:assert/strict';
import { dateChange, dateReminder, reminderForDate, remindAt, schoolDates, withPlanner } from '../planner.js';
import { diffSession, mergeSession } from '../session-merge.js';

const now = new Date(2026, 11, 27, 12).getTime();

test('a new date gets one reminder a week before, and a moved date moves it', () => {
  let reminders = reminderForDate([], 'Alpha', '2027-01-20', null, now);
  assert.equal(dateReminder(reminders, 'Alpha').dueAt, remindAt('2027-01-20'));
  reminders = reminderForDate(reminders, 'Alpha', '2027-02-20', '2027-01-20', now);
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].dueAt, new Date(2027, 1, 13, 9).getTime());
});

test('saving the same date keeps a removed reminder removed, and no date means none', () => {
  assert.deepEqual(reminderForDate([], 'Alpha', '2027-01-20', '2027-01-20', now), []);
  const reminders = reminderForDate([], 'Alpha', '2027-01-20', null, now);
  assert.deepEqual(reminderForDate(reminders, 'Alpha', null, '2027-01-20', now), []);
});

test('a date less than a week away gets no reminder', () => {
  assert.deepEqual(reminderForDate([], 'Alpha', '2027-01-01', null, now), []);
});

test('two tabs adding different dates both keep them', () => {
  const stored = { planner: {} };
  const first = { planner: withPlanner({}, dateChange('Alpha', '2027-01-05')) };
  const second = { planner: withPlanner({}, dateChange('Beta', '2027-02-01')) };
  const merged = mergeSession(mergeSession(stored, diffSession(stored, first)), diffSession(stored, second));
  assert.deepEqual(schoolDates(merged.planner), { Alpha: '2027-01-05', Beta: '2027-02-01' });
  const removed = mergeSession(merged, diffSession(first, { planner: withPlanner(first.planner, dateChange('Alpha', '')) }));
  assert.deepEqual(schoolDates(removed.planner), { Beta: '2027-02-01' });
});
