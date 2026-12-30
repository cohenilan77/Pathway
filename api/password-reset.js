import { enforceRateLimit } from '../lib/rate-limit.js';
import { requestPasswordReset, completePasswordReset } from '../lib/password-recovery.js';
import { publicMessage } from '../lib/user-error.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    if (!(await enforceRateLimit(req, res, { name: 'password-reset', limit: 10, windowSeconds: 3600 }))) return;
    const { action, email, token, password } = req.body || {};
    if (action === 'request') {
      if (!process.env.RESEND_API_KEY) {
        return res.status(503).json({ error: 'Password reset email is not configured. Please contact support.' });
      }
      const message = await requestPasswordReset(email);
      return res.status(200).json({ message });
    }
    if (action === 'confirm') {
      await completePasswordReset(token, password);
      return res.status(200).json({ message: 'Password updated. Sign in with your new password.' });
    }
    return res.status(400).json({ error: 'Unknown password reset action.' });
  } catch (error) {
    return res.status(400).json({ error: publicMessage(error, 'Password reset failed. Please try again.') });
  }
}
