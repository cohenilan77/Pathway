import { ensureSuperAdminAccount, verifyCredentials, createSessionToken, publicUser, recordLogin, markCandidateLoggedIn } from '../lib/db.js';
import { clearFailures, clientIp, isLocked, LOCKED_MESSAGE, recordFailure } from '../lib/attempt-limit.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const { email, identifier, password } = req.body || {};
    const loginId = identifier || email;
    if (!loginId || !password) {
      res.status(400).json({ error: 'Email or username and password are required.' });
      return;
    }
    const limitKey = [clientIp(req), loginId];
    if (await isLocked('login', limitKey)) {
      res.status(429).json({ error: LOCKED_MESSAGE });
      return;
    }
    await ensureSuperAdminAccount();
    const user = await verifyCredentials(loginId, password);
    if (!user) {
      await recordFailure('login', limitKey);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
      return;
    }
    await clearFailures('login', limitKey);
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
