import test from 'node:test';
import assert from 'node:assert/strict';
import { goalContext, goalState } from '../goal.js';

const profile = { category: 'Graduate', degree: 'MBA', applicationRound: 'Round 2', achievementsImpact: 'x' };
const scores = { overall: 70 };
const programs = [{ name: 'A' }];

test('before a goal is known it says what is needed', () => {
  const goal = goalState({});
  assert.equal(goal.title, 'Goal: not set yet');
  assert.equal(goal.now, 'Now: say what you are applying for to set it, step 1 of 5');
});

test('the line follows the saved data', () => {
  assert.equal(goalState({ profile }).current, 1);
  const list = goalState({ profile, scores });
  assert.equal(list.title, 'Goal: MBA, Round 2');
  assert.equal(list.now, 'Now: get your school list, step 2 of 5');
  assert.equal(goalState({ profile, scores, programs }).action.id, 'choose');
  assert.equal(goalState({ profile, scores, programs, chosenSchools: ['A'] }).current, 3);
  assert.deepEqual(goalState({ profile, scores }).steps.map(s => s.done), [true, false, false, false, false]);
});

test('a step reached is never taken back', () => {
  assert.equal(goalState({ profile: { ...profile, goalStep: 3 }, scores }).current, 3);
});

test('the advisor is told the goal, the step and the next action', () => {
  const text = goalContext({ profile, scores });
  assert.match(text, /MBA, Round 2.*STEP 2 of 5: Choose schools.*NEXT ACTION: Get your school list/s);
});
