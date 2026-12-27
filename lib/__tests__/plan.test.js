import test from 'node:test';
import assert from 'node:assert/strict';
import { DAYS, buildPlan, dayKey, lanes, suggestMove, taskKey } from '../plan.js';
import { withPlanner, dateChange } from '../planner.js';
import { diffSession, mergeSession } from '../session-merge.js';

const now = new Date(2026, 11, 27, 12).getTime();
const base = { now, chosenSchools: ['Alpha MBA', 'Beta MBA'], essays: { 'Beta MBA': { text: 'a draft' } }, tasks: ['Book the GMAT'], completedTasks: {} };
const find = (plan, id) => plan.tasks.find(task => task.id === id);

test('tasks come from saved data, one row per chosen school', () => {
  const plan = buildPlan(base);
  assert.deepEqual(plan.rows.map(row => row.label), ['Every school', 'Alpha', 'Beta']);
  assert.equal(find(plan, 'essay:Alpha MBA').title, 'Write essay');
  assert.equal(find(plan, 'essay:Beta MBA').title, 'Revise essay');
  assert.ok(find(plan, 'step:Book the GMAT'));
  assert.equal(plan.rows[1].due, null);
});

test('a typed date is the only deadline, and its essay ends before it', () => {
  const plan = buildPlan({ ...base, planner: dateChange('Alpha MBA', dayKey(12, now)) });
  assert.equal(plan.rows[1].due, 12);
  assert.equal(plan.rows[2].due, null);
  const task = find(plan, 'essay:Alpha MBA');
  assert.equal(task.start + task.days, 12);
});

test('a moved and re-timed task is kept, and undone work from the past is today', () => {
  const planner = { [taskKey('essay:Alpha MBA')]: { start: dayKey(9, now), days: 2, hours: 3 }, [taskKey('essay:Beta MBA')]: { start: dayKey(-4, now) } };
  const plan = buildPlan({ ...base, planner });
  assert.deepEqual([find(plan, 'essay:Alpha MBA').start, find(plan, 'essay:Alpha MBA').days, find(plan, 'essay:Alpha MBA').hours], [9, 2, 3]);
  assert.equal(find(plan, 'essay:Beta MBA').start, 0);
});

test('a day over the limit gets one move that fixes it', () => {
  const plan = buildPlan({ ...base, planner: { limit: 2 } });
  assert.ok(plan.over.length > 0);
  const move = suggestMove(plan);
  const moved = buildPlan({ ...base, planner: { limit: 2, [taskKey(move.task.id)]: { start: dayKey(move.start, now) } } });
  assert.ok(!moved.over.includes(move.day));
  assert.ok(moved.over.length < plan.over.length);
});

test('no limit means no day is called over, and no move is offered past a date', () => {
  assert.deepEqual(buildPlan(base).over, []);
  const tight = buildPlan({ now, chosenSchools: ['Alpha MBA'], planner: { limit: 1, ...dateChange('Alpha MBA', dayKey(5, now)) } });
  assert.equal(suggestMove(tight), null);
});

test('bars in one row never cover each other', () => {
  const { placed, count } = lanes([{ start: 0, days: 3 }, { start: 1, days: 2 }, { start: 3, days: 1 }]);
  assert.equal(count, 2);
  assert.deepEqual(placed.map(task => task.lane), [0, 1, 0]);
  assert.equal(DAYS, 21);
});

test('two tabs moving different tasks both keep their move', () => {
  const stored = { planner: { limit: 3 } };
  const first = { planner: withPlanner(stored.planner, { [taskKey('a')]: { start: '2027-01-02' } }) };
  const second = { planner: withPlanner(stored.planner, { [taskKey('b')]: { start: '2027-01-04' } }) };
  const merged = mergeSession(mergeSession(stored, diffSession(stored, first)), diffSession(stored, second));
  assert.deepEqual(Object.keys(merged.planner).sort(), ['limit', 'task:a', 'task:b']);
});

test('a profile gap reads as something to do', () => {
  const plan = buildPlan({ now, chosenSchools: ['Alpha MBA'], profile: { category: 'Graduate', degree: 'MBA' } });
  assert.deepEqual(plan.tasks.filter(task => task.gap).map(task => task.title), ['Add your test score', 'Add your studies', 'Add your work history']);
});
