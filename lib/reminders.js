// Reminders a candidate sets for themselves from the chat or the tracker.
// Stored with the rest of the saved session. Shown in the bell and, once due,
// inside the chat. Nothing here sends email or messages.
// Pure: `now` is always passed in so every rule can be tested.

import { reminderList } from './session-merge.js';

const MAX_REMINDERS = 50;
const DAY_MS = 86_400_000;
const STATUSES = new Set(['scheduled', 'done']);

export function normalizeReminders(raw) {
  return reminderList(raw)
    .filter(item => item && item.id && item.title && Number.isFinite(Number(item.dueAt)))
    .map(item => ({
      id: String(item.id),
      title: String(item.title).slice(0, 200),
      kind: ['question', 'task', 'story'].includes(item.kind) ? item.kind : 'task',
      ref: item.ref ? String(item.ref).slice(0, 300) : null,
      dueAt: Number(item.dueAt),
      status: STATUSES.has(item.status) ? item.status : 'scheduled',
      createdAt: Number(item.createdAt) || Number(item.dueAt),
    }))
    .slice(-MAX_REMINDERS);
}

// One live reminder per thing: setting it again moves it instead of adding a copy.
export function addReminder(list, { title, kind = 'task', ref = null, dueAt }, now = Date.now()) {
  const current = normalizeReminders(list);
  const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!cleanTitle || !Number.isFinite(dueAt)) return current;
  const key = ref || cleanTitle;
  const rest = current.filter(item => !(item.status === 'scheduled' && item.kind === kind && (item.ref || item.title) === key));
  return [...rest, { id: `rem_${now}_${rest.length}`, title: cleanTitle, kind, ref, dueAt, status: 'scheduled', createdAt: now }].slice(-MAX_REMINDERS);
}

export function moveReminder(list, id, dueAt) {
  return normalizeReminders(list).map(item => (item.id === id ? { ...item, dueAt, status: 'scheduled' } : item));
}

export function completeReminder(list, id) {
  return normalizeReminders(list).map(item => (item.id === id ? { ...item, status: 'done' } : item));
}

export function removeReminder(list, id) {
  return normalizeReminders(list).filter(item => item.id !== id);
}

export function splitReminders(list, now = Date.now()) {
  const open = normalizeReminders(list).filter(item => item.status === 'scheduled').sort((a, b) => a.dueAt - b.dueAt);
  return { due: open.filter(item => item.dueAt <= now), upcoming: open.filter(item => item.dueAt > now) };
}

export function findReminder(list, kind, key) {
  return normalizeReminders(list).find(item => item.status === 'scheduled' && item.kind === kind && (item.ref || item.title) === key) || null;
}

function at(base, dayOffset, hour) {
  const date = new Date(base);
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, 0, 0, 0);
  return date.getTime();
}

// Two clear choices, in the candidate's own time zone.
export function reminderChoices(now = Date.now(), { student = false } = {}) {
  const day = new Date(now).getDay();
  const untilSunday = (7 - day) % 7 || 7;
  const tomorrow = { label: student ? 'Tomorrow after school' : 'Tomorrow after work', dueAt: at(now, 1, student ? 17 : 18) };
  const sunday = { label: 'Sunday morning', dueAt: at(now, untilSunday, 9) };
  // On a Saturday "tomorrow" is already Sunday, so offer next week instead of two Sundays.
  if (untilSunday === 1) return [{ label: 'Tomorrow morning', dueAt: sunday.dueAt }, { label: 'In a week', dueAt: at(now, 7, 9) }];
  return [tomorrow, sunday];
}

export function tomorrowMorning(now = Date.now()) {
  return at(now, 1, 9);
}

export function formatReminderTime(dueAt, now = Date.now()) {
  if (dueAt <= now) return 'Due now';
  const due = new Date(dueAt);
  const time = due.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' });
  const start = value => { const d = new Date(value); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((start(dueAt) - start(now)) / DAY_MS);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Tomorrow, ${time}`;
  if (days < 7) return `${due.toLocaleDateString('en-GB', { weekday: 'long' })}, ${time}`;
  return `${due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${time}`;
}
