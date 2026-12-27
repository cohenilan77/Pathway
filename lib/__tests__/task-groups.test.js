import test from 'node:test';
import assert from 'node:assert/strict';
import { subjectOf, taskGroups, savedSteps } from '../task-groups.js';
import { buildPlan } from '../plan.js';
import { nextStep } from '../next-step.js';

const testLine = 'Confirm whether a standardized test is required and add a relevant test plan.';
const refLine = 'Confirm your strongest direct evaluator recommender and the achievement they can describe.';
const state = {
  profile: { category: 'Graduate', degree: 'MBA' }, scores: { overall: 60 }, cvText: 'cv', plan: 'ai',
  programs: [{ name: 'A' }], chosenSchools: ['A'], tasks: [testLine, refLine, 'Book the GMAT'],
};
const gaps = [{ key: 'testScore', label: 'Testing' }, { key: 'recommenders', label: 'Recommenders' }];

test('gaps and saved tasks about one subject are one task', () => {
  assert.equal(subjectOf(refLine), 'recommenders');
  const groups = taskGroups({ gaps, steps: savedSteps(state) });
  assert.deepEqual(groups.map(group => group.title), ['Add your test score', 'Add your recommenders']);
  assert.deepEqual(groups[0].details, [testLine, 'Book the GMAT']);
  assert.equal(groups[0].done, false);
  const ticked = taskGroups({ gaps, steps: savedSteps({ ...state, completedTasks: { [testLine]: true, 'Book the GMAT': true } }) });
  assert.equal(ticked[0].done, true);
});

test('long saved wording gets a short title and keeps the full text', () => {
  const [group] = taskGroups({ steps: savedSteps({ tasks: [testLine] }) });
  assert.equal(group.title, 'Plan your test');
  assert.deepEqual(group.details, [testLine]);
  const [other] = taskGroups({ steps: savedSteps({ tasks: ['Ask a current student about the finance club and how members are chosen each year'] }) });
  assert.ok(other.title.length <= 44 && !other.title.includes('…'));
});

test('a free plan schedules no essays', () => {
  const titles = buildPlan({ ...state, plan: 'free', essayWork: false }).tasks.map(task => task.title);
  assert.ok(!titles.includes('Write essay'));
  assert.ok(buildPlan(state).tasks.some(task => task.title === 'Write essay'));
});

test('the story is one task, followed at once by the rest', () => {
  const { tasks } = buildPlan({ ...state, step: nextStep(state) });
  const [first] = tasks.filter(task => task.start === 0);
  assert.equal(first.title, 'Write your MBA story');
  assert.equal(Math.min(...tasks.filter(task => task !== first).map(task => task.start)), first.days);
  assert.ok(!tasks.some(task => task.title === 'Add why this degree'));
});
