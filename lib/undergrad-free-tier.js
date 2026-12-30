// Undergrad free-tier gating.
//
// Grad candidates hit the upgrade paywall once `scores` exist (≈ "finished
// Analysis"). Undergrad scores are computed almost immediately from the first
// profile facts, so the same gate would paywall a Grade 10 student after one
// answer. For undergrad we instead keep free access until the candidate has
// both put in real work (>= 12 user messages) AND finished onboarding
// (activities + a testing answer + goals) — never paywalling mid-onboarding.

import { UNDERGRAD_QUESTIONS, leavesQuestion } from './undergrad/profile-questions.js';

const APP_QUESTIONS = Object.values(UNDERGRAD_QUESTIONS).map(item => item.question);

export const FREE_UNDERGRAD_MIN_USER_MESSAGES = 12;

export const PLAN_UPGRADE_MESSAGE_UNDERGRAD = 'Choose a plan to keep going. → See plans';

function has(value) {
  if (Array.isArray(value)) return value.some(has);
  return value != null && String(value).trim() !== '';
}

// Mirrors the stage-tracker's onboarding exit: the profile carries activities,
// a testing answer, and goals/intended direction.
export function undergradOnboardingComplete(profile = {}) {
  const hasActivities = has(profile.activities) || has(profile.extracurriculars) || has(profile.strongestActivity);
  const hasTestingAnswer = has(profile.tests) || has(profile.testingPlan) || has(profile.testScore) || has(profile.sat) || has(profile.act);
  const hasGoals = has(profile.goals) || has(profile.intendedMajor) || has(profile.major) || has(profile.interests) || has(profile.subjects);
  return hasActivities && hasTestingAnswer && hasGoals;
}

// True once an undergrad candidate has exhausted the free tier: enough real
// back-and-forth AND onboarding complete. Returns false mid-onboarding no
// matter how many messages were sent.
export function undergradFreeExhausted(chat = [], profile = {}) {
  // Answers to the app's own questions about the profile are not counted. A
  // request or a question of the student's own is, whatever was asked before it.
  let asked = false;
  let userMsgCount = 0;
  for (const message of Array.isArray(chat) ? chat : []) {
    if (message?.role === 'user') { if (!asked || leavesQuestion(message.text)) userMsgCount += 1; asked = false; }
    else asked = APP_QUESTIONS.some(question => String(message?.text || '').includes(question));
  }
  if (userMsgCount < FREE_UNDERGRAD_MIN_USER_MESSAGES) return false;
  return undergradOnboardingComplete(profile);
}
