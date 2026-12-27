// Server-side plan rules. The browser hides locked tabs, but only these checks
// actually stop someone using a feature their plan does not include.
import { getUserData, ROLES } from './db.js';
import { getStore } from './store.js';
import { hasValidProgramList } from './program-validation.js';
import { isSchoolListRequest } from './candidate-facts.js';
import { undergradFreeExhausted, PLAN_UPGRADE_MESSAGE_UNDERGRAD } from './undergrad-free-tier.js';

export const PLAN_UPGRADE_MESSAGE = "You've reached the end of the Free plan. Please upgrade in Settings to continue with AI guidance, or choose AI + Strategy to add Live Chat with your consultant.";

const PLAN_LEVEL = { free: 0, ai: 1, ai_strategy: 2 };
const PLAN_LABEL = { ai: 'AI', ai_strategy: 'AI + Strategy' };

// Staff are never limited by a candidate plan.
export function hasPlan(user, needed) {
  if ((user?.role || ROLES.candidate) !== ROLES.candidate) return true;
  return (PLAN_LEVEL[user?.plan] ?? 0) >= PLAN_LEVEL[needed];
}

export function planRequiredMessage(needed) {
  return `This feature is part of the ${PLAN_LABEL[needed]} plan. You can request it in Settings.`;
}

// Mirrors the browser rule: graduate trials end once there is an analysis,
// undergraduate trials after real use plus completed onboarding.
export function freeTrialUsed(data) {
  if (data?.profile?.category === 'Undergraduate') return undergradFreeExhausted(data.chat, data.profile);
  return !!(data?.scores && Object.keys(data.scores).length);
}

const trialKey = (userId) => `free-trial-used:${userId}`;

// "New session" empties the saved data, so the used trial is remembered apart from it.
export async function rememberFreeTrial(user, before, after) {
  if (hasPlan(user, 'ai') || !freeTrialUsed(before) || freeTrialUsed(after)) return;
  await getStore().set(trialKey(user.id), true);
}

// Returns the upgrade message when a free candidate may not have another AI
// turn, otherwise null. The first school list stays part of the free plan.
export async function freeTrialBlock(user, message = '') {
  if (hasPlan(user, 'ai')) return null;
  const data = (await getUserData(user.id)) || {};
  if (freeTrialUsed(data)) {
    if (isSchoolListRequest(message) && !hasValidProgramList(data.programs)) return null;
  } else if (!(await getStore().get(trialKey(user.id)))) {
    return null;
  }
  return data.profile?.category === 'Undergraduate' ? PLAN_UPGRADE_MESSAGE_UNDERGRAD : PLAN_UPGRADE_MESSAGE;
}
