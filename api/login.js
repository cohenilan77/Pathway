import { enforceRateLimit } from '../lib/rate-limit.js';
import { ensureSuperAdminAccount, verifyCredentials, createSessionToken, publicUser, recordLogin, markCandidateLoggedIn } from '../lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    if (!(await enforceRateLimit(req, res, { name: 'login', limit: 20, windowSeconds: 900 }))) return;
    const { email, identifier, password } = req.body || {};
    const loginId = identifier || email;
    if (!loginId || !password) {
      res.status(400).json({ error: 'Email or username and password are required.' });
      return;
    }
    await ensureSuperAdminAccount();
    const user = await verifyCredentials(loginId, password);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
      return;
    }
    const token = await createSessionToken(user.id);
    await recordLogin(user.id);
    // Track login for Telegram routing
    if (user.role === 'candidate') {
      await markCandidateLoggedIn(user.id);
    }
    res.status(200).json({ token, user: publicUser(user) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Login failed.' });
  }
}
