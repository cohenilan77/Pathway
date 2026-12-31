// Feedback takes a while. It is stored with the account as well as returned, so
// a page reloaded or closed in the meantime still gets it. Feedback on an essay
// from a session that "New session" has since replaced is not kept.
import { getUserData, setUserData } from './db.js';
import { withSessionLock } from './session-lock.js';
import { mergeSession } from './session-merge.js';
import { LINES } from './career-path.js';

export const keepReview = (userId, school, review, sessionId) => withSessionLock(userId, async () => {
  const current = (await getUserData(userId)) || {};
  if (sessionId && current.sessionId && current.sessionId !== sessionId) return;
  const next = mergeSession(current, { essayReviews: { [school || '']: review } });
  next.stateVersion = Number(current.stateVersion || 0) + 1;
  await setUserData(userId, next);
});

// The same for what is kept in `planner`, key by key. Gives back what was kept,
// or null when a new session has replaced the one this was worked out from.
export const keepPlanner = (userId, changes, sessionId) => withSessionLock(userId, async () => {
  const current = (await getUserData(userId)) || {};
  if (sessionId && current.sessionId && current.sessionId !== sessionId) return null;
  // Lines marked "Not true" while this was being worked out stay marked.
  const no = current.planner?.[LINES]?.no;
  const kept = changes[LINES] && no?.length ? { ...changes, [LINES]: { ...changes[LINES], no: [...new Set([...(changes[LINES].no || []), ...no])].slice(-30) } } : changes;
  const next = mergeSession(current, { planner: kept });
  next.stateVersion = Number(current.stateVersion || 0) + 1;
  await setUserData(userId, next);
  return kept;
});
