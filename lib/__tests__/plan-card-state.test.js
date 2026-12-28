import test from 'node:test';
import assert from 'node:assert/strict';
import { planCardState, waitingRequest } from '../next-step.js';

const cards = (plan, request) => ['free', 'ai', 'ai_strategy'].map(key => planCardState(key, plan, request && { plan: request, createdAt: 1 }));

test('each plan card matches the plan held and the plan asked for', () => {
  assert.deepEqual(cards('free'), ['current', 'open', 'open']);
  assert.deepEqual(cards('free', 'ai'), ['current', 'requested', 'open']);
  assert.deepEqual(cards('free', 'ai_strategy'), ['current', 'open', 'requested']);
  assert.deepEqual(cards('ai', 'ai'), ['included', 'current', 'open']);
  assert.deepEqual(cards('ai', 'ai_strategy'), ['included', 'current', 'requested']);
  assert.deepEqual(cards('ai_strategy', 'ai'), ['included', 'included', 'current']);
  assert.deepEqual(cards(undefined), ['current', 'open', 'open']);
});

test('a request stops waiting once the plan covers it', () => {
  const request = { plan: 'ai', createdAt: 1 };
  assert.equal(waitingRequest(request, 'free'), request);
  assert.equal(waitingRequest(request, 'ai'), null);
  assert.equal(waitingRequest(null, 'free'), null);
});
