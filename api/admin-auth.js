import crypto from 'crypto';
import { clearFailures, clientIp, isLocked, LOCKED_MESSAGE, recordFailure } from '../lib/attempt-limit.js';

function sameSecret(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const expected = process.env.ADMIN_SECRET;
  const { secret } = req.body || {};
  if (!expected) {
    res.status(500).json({ error: 'Admin access is not configured on this server.' });
    return;
  }
  const limitKey = [clientIp(req)];
  if (await isLocked('admin-auth', limitKey)) {
    res.status(429).json({ error: LOCKED_MESSAGE });
    return;
  }
  if (!secret || !sameSecret(secret, expected)) {
    await recordFailure('admin-auth', limitKey);
    res.status(401).json({ error: 'Invalid access code.' });
    return;
  }
  await clearFailures('admin-auth', limitKey);
  res.status(200).json({ ok: true });
}
