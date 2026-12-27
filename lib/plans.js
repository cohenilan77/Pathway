// Server-side plan rules. The browser hides locked tabs, but only these checks
// actually stop someone using a feature their plan does not include.
import { searchedBefore, searchedMessage } from './places-search.js';
import { getUserData, ROLES } from './db.js';
import { getStore } from './store.js';
import { hasValidProgramList } from './program-validation.js';
import { asksForPlaces } from './school-places.js';
import { isSchoolListRequest } from './candidate-facts.js';
import { PLAN_UPGRADE_MESSAGE, planRequiredMessage } from './plan-catalog.js';
import { undergradFreeExhausted, PLAN_UPGRADE_MESSAGE_UNDERGRAD } from './undergrad-free-tier.js';

export { PLAN_UPGRADE_MESSAGE, planRequiredMessage };

const PLAN_LEVEL = { free: 0, ai: 1, ai_strategy: 2 };

// Staff are never limited by a candidate plan.
export function hasPlan(user, needed) {
  if ((user?.role || ROLES.candidate) !== ROLES.candidate) return true;
  return (PLAN_LEVEL[user?.plan] ?? 0) >= PLAN_LEVEL[needed];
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

// Also true for an account whose work was cleared after the analysis was used.
export async function freeAnalysisUsed(user, data) {
  return freeTrialUsed(data) || !!(await getStore().get(trialKey(user.id)));
}

// Server side of the new journey's switch (VITE_JOURNEY_V2 in the browser).
export const journeyOn = () => process.env.VITE_JOURNEY_V2 !== 'false';

// A graduate on the free plan keeps their work once the analysis is used.
export function keepsWork(user, data) {
  return journeyOn() && !hasPlan(user, 'ai') && data?.profile?.category !== 'Undergraduate' && freeTrialUsed(data);
}

export const FREE_AGAIN_MESSAGE = 'Your free analysis has been used. Add your CV with the paperclip and I will show your result again.';

// Returns the upgrade message when a free candidate may not have another AI
// turn, otherwise null. The first school list stays part of the free plan.
export async function freeTrialBlock(user, message = '', { search = false } = {}) {
  if (hasPlan(user, 'ai')) return null;
  const data = (await getUserData(user.id)) || {};
  if (freeTrialUsed(data)) {
    // A list with no school where the candidate wants to study does not count as theirs.
    if (search && await searchedBefore(user.id, message, data.programs, data.profile)) return searchedMessage(data.profile);
    if (isSchoolListRequest(message) && (!hasValidProgramList(data.programs) || (search && asksForPlaces(message, data.programs, data.profile)))) return null;
  } else if (!(await getStore().get(trialKey(user.id)))) {
    return null;
  } else if (journeyOn() && data.profile?.category !== 'Undergraduate') {
    return FREE_AGAIN_MESSAGE;
  }
  return data.profile?.category === 'Undergraduate' ? PLAN_UPGRADE_MESSAGE_UNDERGRAD : PLAN_UPGRADE_MESSAGE;
}
