// Undergrad free-tier gating.
//
// Grad candidates hit the upgrade paywall once `scores` exist (≈ "finished
// Analysis"). Undergrad scores are computed almost immediately from the first
// profile facts, so the same gate would paywall a Grade 10 student after one
// answer. For undergrad we instead keep free access until the candidate has
// both put in real work (>= 12 user messages) AND finished onboarding
// (activities + a testing answer + goals) — never paywalling mid-onboarding.

export const FREE_UNDERGRAD_MIN_USER_MESSAGES = 12;

export const PLAN_UPGRADE_MESSAGE_UNDERGRAD =
  "You've finished the free part of your profile. To keep going, request a plan in Settings: AI continues with essays, practice tests and Community, and AI + Strategy also gives you your own strategist and Live Chat. We'll pick up where we left off.";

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
  const userMsgCount = (Array.isArray(chat) ? chat : []).filter(m => m?.role === 'user').length;
  if (userMsgCount < FREE_UNDERGRAD_MIN_USER_MESSAGES) return false;
  return undergradOnboardingComplete(profile);
}
