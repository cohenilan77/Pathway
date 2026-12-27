import test from 'node:test';
import assert from 'node:assert/strict';
import { addReminder, completeReminder, findReminder, formatReminderTime, moveReminder, normalizeReminders, removeReminder, reminderChoices, splitReminders, tomorrowMorning } from '../reminders.js';

const WED = new Date(2027, 0, 6, 12, 0).getTime();
const SAT = new Date(2027, 0, 9, 12, 0).getTime();
const HOUR = 3_600_000;

test('a reminder is upcoming until its time, then due, then done', () => {
  const list = addReminder([], { title: ' Ask two  people ', dueAt: WED + HOUR }, WED);
  assert.equal(list[0].title, 'Ask two people');
  assert.equal(splitReminders(list, WED).upcoming.length, 1);
  assert.equal(splitReminders(list, WED + HOUR).due.length, 1);
  const done = completeReminder(list, list[0].id);
  assert.deepEqual(splitReminders(done, WED + HOUR), { due: [], upcoming: [] });
});

test('setting the same reminder twice moves it instead of adding a copy', () => {
  const once = addReminder([], { title: 'Book SAT', kind: 'task', ref: 't1', dueAt: WED + HOUR }, WED);
  const twice = addReminder(once, { title: 'Book SAT', kind: 'task', ref: 't1', dueAt: WED + 5 * HOUR }, WED + 1);
  assert.equal(twice.length, 1);
  assert.equal(findReminder(twice, 'task', 't1').dueAt, WED + 5 * HOUR);
});

test('snooze moves a due reminder and turn off removes it', () => {
  const list = addReminder([], { title: 'Call', dueAt: WED }, WED);
  const later = moveReminder(list, list[0].id, tomorrowMorning(WED));
  assert.equal(splitReminders(later, WED).due.length, 0);
  assert.equal(removeReminder(later, list[0].id).length, 0);
});

test('damaged saved data never breaks the screen', () => {
  assert.deepEqual(normalizeReminders(null), []);
  assert.deepEqual(normalizeReminders([null, {}, { id: 1, title: 'x', dueAt: 'soon' }]), []);
  assert.equal(addReminder([], { title: '', dueAt: WED }, WED).length, 0);
});

test('choices are in the future and never offer Sunday twice', () => {
  const [tomorrow, sunday] = reminderChoices(WED, { student: true });
  assert.equal(tomorrow.label, 'Tomorrow after school');
  assert.equal(new Date(sunday.dueAt).getDay(), 0);
  assert.ok(tomorrow.dueAt > WED && sunday.dueAt > WED);
  assert.deepEqual(reminderChoices(SAT).map(c => c.label), ['Tomorrow morning', 'In a week']);
  const onSunday = new Date(2027, 0, 10, 12, 0).getTime();
  assert.ok(reminderChoices(onSunday)[1].dueAt > onSunday + 6 * 24 * HOUR);
});

test('times read naturally', () => {
  assert.equal(formatReminderTime(WED - 1, WED), 'Due now');
  assert.match(formatReminderTime(WED + HOUR, WED), /^Today, 13:00$/);
  assert.match(formatReminderTime(tomorrowMorning(WED), WED), /^Tomorrow, 0?9:00$/);
  assert.match(formatReminderTime(reminderChoices(WED)[1].dueAt, WED), /^Sunday, 0?9:00$/);
});
