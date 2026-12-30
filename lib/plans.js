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
const turnsKey = (userId) => `free-turns:${userId}`;
const listsKey = (userId) => `free-lists:${userId}`;

// Well above what a free plan takes: undergraduates finish theirs in about 12
// messages, and a list is normally made once.
export const FREE_TURNS = 60;
export const FREE_LISTS = 3;

const count = async (key) => Number(await getStore().get(key)) || 0;

export async function countFreeTurn(user) {
  if (!hasPlan(user, 'ai')) await getStore().incr(turnsKey(user.id));
}

// What a free turn produced is noted here as it is sent.
export async function noteFreeResult(user, body = {}, answer = {}) {
  if (!user || hasPlan(user, 'ai') || answer?.agent === 'AccessGate') return;
  const patch = answer?.statePatch || {};
  const raw = String(answer?.raw || '');
  const scored = Object.keys(patch.scores || {}).length > 0 || /<SCORES>\s*\{\s*"/.test(raw);
  const listed = (Array.isArray(patch.programs) && patch.programs.length > 0) || /<PROGRAMS>\s*\[\s*\{/.test(raw);
  if (!scored && !listed) return;
  const category = patch.profile?.category || body.profile?.category || body.candidateState?.profile?.category
    || (await getUserData(user.id))?.profile?.category;
  // An undergraduate has scores from the first answer, so those end nothing.
  if (scored && category !== 'Undergraduate') await getStore().set(trialKey(user.id), true);
  const message = body.message || [...(body.messages || [])].reverse().find((item) => item?.role === 'user')?.text;
  if (listed && isSchoolListRequest(message)) await getStore().incr(listsKey(user.id));
}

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
  const turnsLeft = (await count(turnsKey(user.id))) < FREE_TURNS;
  if (freeTrialUsed(data)) {
    // A list with no school where the candidate wants to study does not count as theirs.
    if (search && await searchedBefore(user.id, message, data.programs, data.profile)) return searchedMessage(data.profile);
    if (isSchoolListRequest(message) && (!hasValidProgramList(data.programs) || (search && asksForPlaces(message, data.programs, data.profile)))
      && turnsLeft && (await count(listsKey(user.id))) < FREE_LISTS) return null;
  } else if (!(await getStore().get(trialKey(user.id)))) {
    if (turnsLeft) return null;
  } else if (journeyOn() && data.profile?.category !== 'Undergraduate') {
    return FREE_AGAIN_MESSAGE;
  }
  return data.profile?.category === 'Undergraduate' ? PLAN_UPGRADE_MESSAGE_UNDERGRAD : PLAN_UPGRADE_MESSAGE;
}
