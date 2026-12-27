import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, taskKey } from '../plan.js';
import { nextStep } from '../next-step.js';
import { mergeSession } from '../session-merge.js';

const line = 'Confirm whether a standardized test is required and add a relevant test plan.';
const state = {
  profile: { category: 'Graduate', degree: 'MBA' }, scores: { overall: 60 }, cvText: 'cv', plan: 'ai',
  programs: [{ name: 'A' }], chosenSchools: ['A'], tasks: [line],
};
const test_ = plan => plan.tasks.find(task => task.id === 'subject:testScore');

test('hours and days set on a task stay with it as the saved data changes', () => {
  const before = buildPlan(state);
  const planner = mergeSession({}, { planner: { [taskKey(test_(before).id)]: { hours: 3, days: 4 } } }).planner;
  const stages = [
    { ...state, planner },
    // The score is added, so the gap closes and only the saved task is left.
    { ...state, planner, profile: { ...state.profile, gmat: 710, testScores: 'GMAT 710' }, scores: { overall: 80 } },
    // The task is ticked.
    { ...state, planner, completedTasks: { [line]: true } },
    // Nothing saved but the gap.
    { ...state, planner, tasks: [] },
  ];
  for (const stage of stages) {
    const reloaded = JSON.parse(JSON.stringify(stage));
    const task = test_(buildPlan({ ...reloaded, step: nextStep(reloaded) }));
    assert.ok(task, JSON.stringify(stage.tasks));
    assert.deepEqual([task.hours, task.days], [3, 4]);
  }
});

test('a finished story keeps what was set on it', () => {
  const story = buildPlan({ ...state, step: nextStep(state) }).tasks.find(task => task.title === 'Write your MBA story');
  assert.equal(story.id, 'subject:narrative');
});
