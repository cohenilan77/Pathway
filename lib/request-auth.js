import { getUserById, getUserIdByToken } from './db.js';

// Single place to read the "Authorization: Bearer <token>" header.
export function bearerToken(req) {
  const header = req?.headers?.authorization || '';
  const match = header.match(/^Bearer (.+)$/i);
  return match ? match[1] : null;
}

// Resolves the signed-in, non-suspended user for a request, or null.
export async function getRequestUser(req) {
  const userId = await getUserIdByToken(bearerToken(req));
  if (!userId) return null;
  const user = await getUserById(userId).catch(() => null);
  if (!user || user.suspended) return null;
  return { ...user, id: user.id || userId };
}

// Sends 401 and returns null when the caller is not signed in.
export async function requireUser(req, res) {
  const user = await getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sign in required.' });
    return null;
  }
  return user;
}
