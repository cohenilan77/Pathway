// Resolves the signed-in user for an API request from its Bearer session
// token. Returns null when there is no valid session or the account is
// suspended. Any role (candidate, consultant, admin) is accepted.
import { getUserById, getUserIdByToken, ROLES } from './db.js';

export function bearerToken(req) {
  const match = String(req?.headers?.authorization || '').match(/^Bearer (.+)$/i);
  return match ? match[1] : null;
}

export async function getSessionUser(req) {
  const userId = await getUserIdByToken(bearerToken(req));
  if (!userId) return null;
  const user = await getUserById(userId);
  if (!user || user.suspended) return null;
  return { ...user, role: user.role || ROLES.candidate };
}
