import test from 'node:test';
import assert from 'node:assert/strict';
import {
  undergradFreeExhausted,
  undergradOnboardingComplete,
  PLAN_UPGRADE_MESSAGE_UNDERGRAD,
  FREE_UNDERGRAD_MIN_USER_MESSAGES,
} from '../undergrad-free-tier.js';

// Chat with n user messages interleaved with advisor replies.
function chatWith(userCount) {
  const msgs = [{ role: 'ai', text: 'welcome' }];
  for (let i = 0; i < userCount; i++) {
    msgs.push({ role: 'user', text: `msg ${i}` });
    msgs.push({ role: 'ai', text: `reply ${i}` });
  }
  return msgs;
}

const ONBOARDED = { activities: 'Debate club, Robotics', testScore: '1400', intendedMajor: 'Computer Science' };
const MID_ONBOARDING = { activities: 'Debate club' }; // no testing answer, no goals

test('onboarding-complete requires activities + a testing answer + goals', () => {
  assert.equal(undergradOnboardingComplete(ONBOARDED), true);
  assert.equal(undergradOnboardingComplete(MID_ONBOARDING), false);
  assert.equal(undergradOnboardingComplete({ activities: 'x', testingPlan: 'SAT in fall' }), false, 'missing goals');
  assert.equal(undergradOnboardingComplete({ testScore: '1400', goals: 'CS' }), false, 'missing activities');
});

test('few messages → not gated even when onboarding is done', () => {
  assert.equal(undergradFreeExhausted(chatWith(5), ONBOARDED), false);
});

test('enough messages + onboarding done → gated', () => {
  assert.equal(undergradFreeExhausted(chatWith(FREE_UNDERGRAD_MIN_USER_MESSAGES), ONBOARDED), true);
  assert.equal(undergradFreeExhausted(chatWith(15), ONBOARDED), true);
});

test('never paywall mid-onboarding, no matter how many messages', () => {
  assert.equal(undergradFreeExhausted(chatWith(20), MID_ONBOARDING), false);
});

test('undergrad upgrade copy is distinct from the grad message', () => {
  assert.match(PLAN_UPGRADE_MESSAGE_UNDERGRAD, /^Choose a plan to keep going\. → See plans$/);
  assert.doesNotMatch(PLAN_UPGRADE_MESSAGE_UNDERGRAD, /free analysis is complete/i);
});

test('handles empty/garbage chat safely', () => {
  assert.equal(undergradFreeExhausted([], ONBOARDED), false);
  assert.equal(undergradFreeExhausted(undefined, ONBOARDED), false);
});
