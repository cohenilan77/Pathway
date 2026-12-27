import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getPlan, PLAN_CATALOG, planRequiredMessage } from '../plan-catalog.js';
import { hasPlan } from '../plans.js';

const read = (path) => fs.readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the plans described are exactly the plans the server enforces, in order', () => {
  assert.deepEqual(PLAN_CATALOG.map((plan) => plan.key), ['free', 'ai', 'ai_strategy']);
  PLAN_CATALOG.forEach((plan, i) => PLAN_CATALOG.forEach((needed, j) => {
    assert.equal(hasPlan({ role: 'candidate', plan: plan.key }, needed.key), i >= j);
  }));
});

test('Free does not list paid features as included, and AI does not list a person', () => {
  assert.doesNotMatch(getPlan('free').features.join(' '), /essay|interview|scholarship|practice|community|live chat/i);
  assert.doesNotMatch(getPlan('ai').features.join(' '), /strategist|live chat|expert/i);
});

test('an unknown plan is treated as Free', () => {
  assert.equal(getPlan('something-old').key, 'free');
  assert.equal(planRequiredMessage('ai', 'Community'), 'Community is part of the AI plan. You can request it in Settings.');
});

test('every screen that describes plans uses the shared descriptions', () => {
  for (const file of ['Landing', 'ContactModal', 'candidate/PlanCards', 'candidate/CandidatePortal']) {
    assert.match(read(`src/components/${file}.jsx`), /plan-catalog\.js/, file);
  }
  for (const file of ['Settings', 'LiveChatHub']) assert.match(read(`src/components/candidate/${file}.jsx`), /<PlanCards /, file);
  assert.doesNotMatch(read('src/components/candidate/CandidatePortal.jsx'), /unlimited reviews/);
});
