// The next three weeks: tasks taken from saved data, one row per chosen school,
// and the hours they add up to each day. Hours and lengths are estimates the
// candidate can change. A deadline is shown only when the candidate typed it.
import { profileView, shortNames, visibleSchools, isDate } from './platform-view.js';
import { schoolDates, isDateReminder } from './planner.js';
import { splitReminders } from './reminders.js';
import { buildTracker } from './insight-tracker.js';
import { savedSteps, taskGroups } from './task-groups.js';

export const DAYS = 21;
// Default length in days and hours a day for each kind of task.
export const ESTIMATES = { write: [5, 2], revise: [3, 1], gap: [1, 1], step: [2, 1], reminder: [1, 0.5] };

const at = (now) => { const d = new Date(now); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
export const dayKey = (offset, now = Date.now()) => new Date(at(now) + offset * 86400000).toISOString().slice(0, 10);
export const dayOffset = (value, now = Date.now()) => Math.round((Date.parse(`${value}T00:00:00Z`) - at(now)) / 86400000);
export const dayName = (offset, now = Date.now(), options = { day: 'numeric', month: 'short' }) => new Date(at(now) + offset * 86400000).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
export const taskKey = id => `task:${id}`;
export const hoursText = value => `${Math.round(value * 10) / 10}`;
export const hoursWords = value => `${hoursText(value)} hour${hoursText(value) === '1' ? '' : 's'}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const number = (value, fallback, min, max) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? clamp(Number(value), min, max) : fallback);

export function buildPlan({ now = Date.now(), planner, programs, chosenSchools, essays, profile, scores, cvText, tasks, completedTasks, undergrad, reminders, step, essayWork = true } = {}) {
  const chosen = visibleSchools({ programs, chosen: chosenSchools, profile }).chosen;
  const short = shortNames(chosen);
  const dates = schoolDates(planner);
  const rows = [
    { key: '', label: 'Every school', due: null, date: null },
    ...chosen.map(name => ({ key: name, label: short[name], date: dates[name] || null, due: dates[name] ? dayOffset(dates[name], now) : null })),
  ];

  const list = [];
  // Undated work is laid out one task after another, so it does not all start today.
  const next = { essay: 0, general: 0 };
  const add = (id, row, title, kind, extra = {}) => {
    const [length, perDay] = ESTIMATES[kind];
    const saved = planner?.[taskKey(id)] || {};
    const days = Math.round(number(saved.days, length, 1, DAYS));
    const hours = number(saved.hours, perDay, 0.25, 16);
    let base = extra.start;
    if (base == null) {
      const due = rows.find(item => item.key === row)?.due;
      if (due != null && due > 0) base = due - length;
      else {
        const lane = kind === 'write' || kind === 'revise' ? 'essay' : 'general';
        base = next[lane];
        next[lane] += length;
      }
    }
    const start = isDate(saved.start) ? dayOffset(saved.start, now) : base;
    // Work not done by today is still to do today.
    list.push({ ...extra, id, row, title, kind, days, hours, start: clamp(start, 0, DAYS - days), done: extra.done ?? !!saved.done, estimate: kind !== 'reminder' });
  };

  const gaps = chosen.length ? profileView({ profile, scores, cvText, programs }).gaps.slice(0, 3) : [];
  const groups = taskGroups({ gaps, steps: savedSteps({ tasks, completedTasks, undergrad }) });
  // The next step comes first and the rest follows it, so the plan and the
  // advisor name the same thing.
  const STEP_SUBJECT = { story: 'narrative', cv: 'cv', interview: 'interview' };
  const lead = step?.id === 'task' ? groups.find(group => group.steps.some(item => !item.done && item.title === step.ref))
    : chosen.length && STEP_SUBJECT[step?.id] ? groups.find(group => group.subject === STEP_SUBJECT[step.id]) || { subject: STEP_SUBJECT[step.id], steps: [], details: [], done: null }
      : null;
  const addGroup = (group, extra = {}, kind = group.gap && !group.steps.length ? 'gap' : 'step') => {
    const [first] = group.steps;
    // The id follows the subject, so what is set on a task stays with it when
    // its gap closes or its saved steps change.
    const id = group.subject ? `subject:${group.subject}` : `step:${first.ref}`;
    add(id, '', extra.title || group.title, kind, {
      gap: group.gap, details: group.details, ...extra,
      ...(first ? { step: { ...first, kind: 'task' }, steps: group.steps.map(item => ({ ...item, kind: 'task' })), done: group.done } : {}),
    });
  };
  if (lead) {
    addGroup(lead, { start: 0, ...(step.id === 'task' ? {} : { title: step.title }) }, 'step');
    next.essay = next.general = ESTIMATES.step[0];
  }

  // Essays that cannot be written yet are not scheduled.
  if (essayWork) {
    chosen.forEach(name => {
      const drafted = !!String(essays?.[name]?.text || '').trim();
      add(`essay:${name}`, name, drafted ? 'Revise essay' : 'Write essay', drafted ? 'revise' : 'write', { school: name });
    });
  }
  groups.filter(group => group !== lead).forEach(group => addGroup(group));
  const tracker = buildTracker({ profile, scores, programs: programs || [], chosenSchools: chosen, cvText, essays, tasks, completedTasks, undergrad, now });

  const taken = new Set(list.flatMap(task => (task.steps || []).map(item => item.ref)));
  const open = splitReminders(reminders || [], now);
  [...open.due, ...open.upcoming].filter(item => !isDateReminder(item) && !taken.has(item.ref))
    .forEach(item => add(`rem:${item.id}`, '', item.title, 'reminder', { reminder: item, start: clamp(dayOffset(new Date(item.dueAt - new Date(item.dueAt).getTimezoneOffset() * 60000).toISOString().slice(0, 10), now), 0, DAYS - 1), done: false }));

  const limit = number(planner?.limit, null, 0.5, 16);
  const loads = dayLoads(list);
  return { rows, tasks: list, limit, loads, over: limit == null ? [] : loads.map((hours, day) => (hours > limit + 0.001 ? day : -1)).filter(day => day >= 0), timeline: tracker.timeline };
}

export function dayLoads(tasks) {
  return Array.from({ length: DAYS }, (_, day) => tasks.reduce((sum, task) => sum + (!task.done && day >= task.start && day < task.start + task.days ? task.hours : 0), 0));
}

// One move that brings the first over-full day back under the limit without
// overfilling another day or passing a deadline. Null when there is none.
export function suggestMove(plan) {
  const day = plan.over[0];
  if (day == null) return null;
  const due = task => plan.rows.find(row => row.key === task.row)?.due;
  const covering = plan.tasks.filter(task => !task.done && task.kind !== 'reminder' && day >= task.start && day < task.start + task.days)
    // Move what can best wait: no deadline, then the furthest one.
    .sort((a, b) => (due(b) ?? 999) - (due(a) ?? 999) || b.hours - a.hours);
  const fits = (task, start) => {
    const others = dayLoads(plan.tasks.filter(item => item.id !== task.id));
    const end = start + task.days;
    if (start < 0 || end > DAYS || (due(task) != null && due(task) > 0 && end > due(task))) return false;
    return others.slice(start, end).every(load => load + task.hours <= plan.limit + 0.001);
  };
  for (const direction of [1, -1]) {
    for (const task of covering) {
      for (let start = direction > 0 ? day + 1 : day - task.days; start >= 0 && start <= DAYS - task.days; start += direction) {
        if (fits(task, start)) return { task, start, day };
      }
    }
  }
  return null;
}

// Where the bars of one row go so that none covers another.
export function lanes(tasks) {
  const ends = [];
  const placed = [...tasks].sort((a, b) => a.start - b.start).map(task => {
    let lane = ends.findIndex(end => end <= task.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = task.start + task.days;
    return { ...task, lane };
  });
  return { placed, count: Math.max(1, ends.length) };
}
