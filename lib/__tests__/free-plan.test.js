import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFreePlan, freePlanExhausted, FREE_PLAN_HARD_CAP, FREE_PLAN_MESSAGE_LIMIT } from '../free-plan.js';
import { seedStateFromProfile, emptyState } from '../undergrad/state.js';
import { pricingFor } from '../usage.js';

function memoryStore() {
  const kv = new Map();
  return { async get(k) { return kv.get(k) ?? null; }, async set(k, v) { kv.set(k, v); } };
}

test('free plan: same message limit for every non-undergraduate track', () => {
  for (const category of ['Graduate', 'Postgraduate / Doctoral', 'Personal Development']) {
    assert.equal(freePlanExhausted({ count: FREE_PLAN_MESSAGE_LIMIT - 1, profile: { category } }), false);
    assert.equal(freePlanExhausted({ count: FREE_PLAN_MESSAGE_LIMIT, profile: { category } }), true);
  }
});

test('free plan: undergraduates are not paywalled mid-onboarding, but a hard cap applies', () => {
  const profile = { category: 'Undergraduate' };
  assert.equal(freePlanExhausted({ count: FREE_PLAN_MESSAGE_LIMIT, profile }), false);
  assert.equal(freePlanExhausted({ count: FREE_PLAN_HARD_CAP, profile }), true);
  const done = { ...profile, activities: ['Robotics'], tests: 'SAT planned', intendedMajor: 'CS' };
  assert.equal(freePlanExhausted({ count: FREE_PLAN_MESSAGE_LIMIT, profile: done }), true);
});

test('server gate: counts messages, blocks free users at the limit, never blocks paid users or staff', async () => {
  const store = memoryStore();
  const free = { id: 'u1', role: 'candidate', plan: 'free' };
  for (let i = 0; i < FREE_PLAN_MESSAGE_LIMIT; i++) {
    assert.equal((await checkFreePlan(store, free, { message: 'hello', profile: { category: 'Graduate' } })).blocked, false);
  }
  assert.equal((await checkFreePlan(store, free, { message: 'hello', profile: { category: 'Graduate' } })).blocked, true);
  // Saving chosen targets and the first school list stay available.
  assert.equal((await checkFreePlan(store, free, { message: "I'd like to move forward with: MIT" })).blocked, false);
  assert.equal((await checkFreePlan(store, free, { message: 'show my schools', requestsProgramList: true, hasPrograms: false })).blocked, false);
  assert.equal((await checkFreePlan(store, free, { message: 'show my schools', requestsProgramList: true, hasPrograms: true })).blocked, true);

  const paid = { id: 'u2', role: 'candidate', plan: 'ai' };
  for (let i = 0; i < FREE_PLAN_MESSAGE_LIMIT + 5; i++) {
    assert.equal((await checkFreePlan(store, paid, { message: 'hello' })).blocked, false);
  }
  assert.equal((await checkFreePlan(store, { id: 'c1', role: 'consultant', plan: 'free' }, { message: 'x' })).blocked, false);
});

test('undergraduate state is seeded from the onboarding profile so known facts are not re-asked', () => {
  const state = seedStateFromProfile(emptyState('u', 'Dana', 11), {
    gpa: 3.8, intendedMajor: 'Computer Science', activities: ['Robotics club', 'Debate'], countries: ['US', 'UK'],
  });
  assert.match(state.coverage.grades.facts[0].value, /3\.8/);
  assert.ok(state.coverage.subjects.facts.some(f => /Computer Science/.test(f.value)));
  assert.ok(state.coverage.activities.facts.some(f => /Robotics club/.test(f.value)));
  assert.ok(state.coverage.goals.facts.some(f => /US, UK/.test(f.value)));
  assert.equal(state.coverage.interests.facts.length, 0);
  assert.equal(state.coverage.grades.facts[0].source, 'onboarding_profile');
});

test('usage pricing is known for both advisor models, including dated snapshots', () => {
  assert.equal(pricingFor('claude-sonnet-4-6').inputPerMillion, 3);
  assert.equal(pricingFor('claude-sonnet-4-6-20260101').outputPerMillion, 15);
  assert.equal(pricingFor('claude-haiku-4-5-20251001').inputPerMillion, 1);
  assert.equal(pricingFor('unknown-model'), null);
});
