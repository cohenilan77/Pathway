// How often each paid-for helper may run. Counted apart from the saved session,
// so starting a new session does not reset it. When the count cannot be read
// nothing is run.
import { getStore } from '../store.js';

const DAY = 86400;
export const LIMITS = {
  roles: { free: [3, 'ever'], ai: [15, 'month'], ai_strategy: [30, 'month'] },
  jobs: { free: [1, 'ever'], ai: [3, 'week'], ai_strategy: [5, 'week'] },
  prepare: { free: [1, 'ever'], ai: [10, 'month'], ai_strategy: [25, 'month'] },
  lines: { free: [2, 'ever'], ai: [20, 'month'], ai_strategy: [40, 'month'] },
  facts: { free: [1, 'ever'], ai: [15, 'month'], ai_strategy: [15, 'month'] },
};
// All accounts together, per day. These two pay for every search.
const EVERYONE = { jobs: 150, facts: 150 };
// One person per day, runs that found nothing included.
const TRIES = { jobs: 10, facts: 10 };

const windowOf = (span, now) => {
  const date = new Date(now);
  if (span === 'month') return date.toISOString().slice(0, 7);
  if (span === 'week') return `w${Math.floor((now / 1000 / DAY + 3) / 7)}`;
  return 'ever';
};
const KEEP = { week: 8 * DAY, month: 32 * DAY };

async function take(key, max, seconds) {
  const store = getStore();
  const count = await store.incr(key);
  if (count === 1 && seconds) await store.expire(key, seconds);
  if (count <= max) return true;
  await store.decr(key);
  return false;
}

// { ok, reason?, release } : a run that gave nothing is handed back.
export async function useOne(kind, user, now = Date.now()) {
  // Staff are not on a plan and have everything, as in lib/plans.js.
  const plan = user?.role && user.role !== 'candidate' ? 'ai_strategy' : LIMITS[kind][user?.plan] ? user.plan : 'free';
  const [max, span] = LIMITS[kind][plan];
  const key = `assist-use:${kind}:${user.id}:${plan}:${windowOf(span, now)}`;
  const none = async () => {};
  const day = new Date(now).toISOString().slice(0, 10);
  let release = none;
  try {
    if (!(await take(key, max, KEEP[span]))) return { ok: false, reason: 'plan', plan, max, span, release: none };
    release = () => getStore().decr(key).catch(() => {});
    if (EVERYONE[kind] && !(await take(`assist-try:${kind}:${user.id}:${day}`, TRIES[kind], 2 * DAY) && await take(`assist-day:${kind}:${day}`, EVERYONE[kind], 2 * DAY))) {
      await release();
      return { ok: false, reason: 'busy', release: none };
    }
    return { ok: true, release };
  } catch (error) {
    console.error('[assist] count unavailable:', error.message);
    await release();
    return { ok: false, reason: 'unavailable', release: none };
  }
}
