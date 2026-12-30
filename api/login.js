import { clientIp, enforceRateLimit, takeAttempt } from '../lib/rate-limit.js';
import { ensureSuperAdminAccount, verifyCredentials, loginLimitKey, createSessionToken, publicUser, recordLogin, markCandidateLoggedIn } from '../lib/db.js';
import { publicMessage } from '../lib/user-error.js';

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
    // Wrong passwords for one account: 10 from one address, and 50 from all
    // addresses together.
    // The key follows the password, so a password reset lifts both.
    const account = await loginLimitKey(loginId);
    const limit = (name, key, max) => takeAttempt({ name, key, value: password, limit: max, windowSeconds: 900 });
    const here = await limit('login-account-address', `${account}:${clientIp(req)}`, 10);
    const overall = here.allowed ? await limit('login-account', account, 50) : null;
    if (!overall?.allowed) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
      return;
    }
    const user = await verifyCredentials(loginId, password);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    await here.release();
    await overall.release();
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
    res.status(400).json({ error: publicMessage(err, 'Login failed.') });
  }
}
