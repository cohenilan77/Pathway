import { bearerToken as getToken } from '../lib/request-auth.js';
import { destroySessionToken, getUserIdByToken, markCandidateLoggedOut, getUserById } from '../lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const token = getToken(req);

  // Track logout for Telegram routing
  if (token) {
    try {
      const userId = await getUserIdByToken(token);
      if (userId) {
        const user = await getUserById(userId);
        if (user && user.role === 'candidate') {
          await markCandidateLoggedOut(userId);
        }
      }
    } catch (err) {
      console.error('Error tracking logout:', err.message);
      // Continue with logout even if tracking fails
    }
  }

  await destroySessionToken(token);
  return res.status(200).json({ ok: true });
}
