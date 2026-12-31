// Feedback takes a while. It is stored with the account as well as returned, so
// a page reloaded or closed in the meantime still gets it.
import { getUserData, setUserData } from './db.js';
import { withSessionLock } from './session-lock.js';
import { mergeSession } from './session-merge.js';

export const keepReview = (userId, school, review) => withSessionLock(userId, async () => {
  const current = (await getUserData(userId)) || {};
  const next = mergeSession(current, { essayReviews: { [school || '']: review } });
  next.stateVersion = Number(current.stateVersion || 0) + 1;
  await setUserData(userId, next);
});

// The same for what is kept in `planner`, key by key.
export const keepPlanner = (userId, changes) => withSessionLock(userId, async () => {
  const current = (await getUserData(userId)) || {};
  const next = mergeSession(current, { planner: changes });
  next.stateVersion = Number(current.stateVersion || 0) + 1;
  await setUserData(userId, next);
});
