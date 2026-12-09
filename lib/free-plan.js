// Free-plan allowance, shared by the browser and the server so every track is
// limited the same way: by how many messages the candidate has sent.
//
// The browser shows the upgrade message early (no wasted request); the server
// keeps its own counter and is the one that actually enforces the limit, so
// the allowance cannot be bypassed by calling the API directly.
import { undergradOnboardingComplete } from './undergrad-free-tier.js';

export const FREE_PLAN_MESSAGE_LIMIT = 12;
// Undergraduates are never paywalled mid-onboarding, but the server still
// stops at this hard cap so a stripped profile cannot mean unlimited use.
export const FREE_PLAN_HARD_CAP = 30;

export const PLAN_UPGRADE_MESSAGE =
  "You've reached the end of the Free plan. Please upgrade in Settings to continue with AI guidance, or choose AI + Strategy to add Live Chat with your consultant.";

const TARGET_SELECTION_RE = /^i'?d like to move forward with:/i;

export function isTargetSelectionMessage(message) {
  return TARGET_SELECTION_RE.test(String(message || '').trim());
}

// Pure rule used by both sides. `count` is the number of messages already sent.
export function freePlanExhausted({ count = 0, profile = {} } = {}) {
  if (count < FREE_PLAN_MESSAGE_LIMIT) return false;
  if (profile?.category === 'Undergraduate') {
    return undergradOnboardingComplete(profile) || count >= FREE_PLAN_HARD_CAP;
  }
  return true;
}

const counterKey = userId => `plan:free:messages:${userId}`;

// Server-side check. Returns { blocked } and counts the message when allowed.
// Saving chosen target schools and the first school list stay available, as
// they always have in the browser.
export async function checkFreePlan(store, user, { message = '', profile = {}, hasPrograms = false, requestsProgramList = false } = {}) {
  if (!user || (user.role && user.role !== 'candidate')) return { blocked: false };
  if ((user.plan || 'free') !== 'free') return { blocked: false };
  const key = counterKey(user.id);
  const count = Number(await store.get(key)) || 0;
  const exempt = isTargetSelectionMessage(message) || (requestsProgramList && !hasPrograms);
  if (!exempt && freePlanExhausted({ count, profile })) return { blocked: true, count };
  await store.set(key, count + 1);
  return { blocked: false, count: count + 1 };
}
