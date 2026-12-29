// What the candidate types into the platform: deadlines, their hours a day and
// the changes they make to their plan. Saved as one session field, `planner`,
// merged key by key, so two open tabs do not replace each other's entries.
// A null value removes a key.
import { addReminder, findReminder, normalizeReminders } from './reminders.js';
import { formatDue, isDate } from './platform-view.js';

const DATE = 'date:';
export const REMIND_DAYS = 7;

export function withPlanner(planner, changes) {
  const next = { ...(planner || {}) };
  for (const [key, value] of Object.entries(changes || {})) {
    if (value === null || value === undefined || value === '') delete next[key];
    else next[key] = value;
  }
  return next;
}

export const dateChange = (school, value) => ({ [`${DATE}${school}`]: isDate(value) ? value : null });

export function schoolDates(planner) {
  return Object.fromEntries(Object.entries(planner || {})
    .filter(([key, value]) => key.startsWith(DATE) && isDate(value))
    .map(([key, value]) => [key.slice(DATE.length), value]));
}

// An application already sent has nothing left to remind about.
export const isSent = (planner, school) => !!planner?.[`sent:${school}`];

export const isDateReminder = item => String(item?.ref || '').startsWith(DATE);
export const dateReminder = (reminders, school) => findReminder(reminders, 'task', `${DATE}${school}`);

// 9 in the morning, a week before, on the candidate's own clock.
export function remindAt(value) {
  const [year, month, day] = String(value).split('-').map(Number);
  return new Date(year, month - 1, day - REMIND_DAYS, 9).getTime();
}

// The reminder that goes with a date: one for a new or changed date, unless the
// week before it has already started. A date saved again unchanged keeps
// whatever the candidate did with its reminder.
export function reminderForDate(reminders, school, value, previous, now = Date.now()) {
  if (value === previous) return reminders;
  // One reminder per school date, under an id that is the same in every tab.
  const ref = `${DATE}${school}`;
  const rest = normalizeReminders(reminders).filter(item => item.ref !== ref);
  if (!isDate(value) || remindAt(value) <= now) return rest;
  return addReminder(rest, { title: `${school} is due on ${formatDue(value)}`, kind: 'task', ref, dueAt: remindAt(value) }, now)
    .map(item => (item.ref === ref ? { ...item, id: `rem_${ref}` } : item));
}

// A date reminder belongs to a chosen school: it leaves with the school and
// comes back, once, with it. The date itself stays saved either way.
export function followChoice(reminders, planner, before, after, now = Date.now()) {
  const was = new Set(before || []);
  const is = new Set(after || []);
  const dates = schoolDates(planner);
  let next = reminders;
  for (const school of was) if (!is.has(school)) next = reminderForDate(next, school, null, dates[school] || '', now);
  for (const school of is) if (!was.has(school) && dates[school] && !isSent(planner, school)) next = reminderForDate(next, school, dates[school], null, now);
  return next;
}
