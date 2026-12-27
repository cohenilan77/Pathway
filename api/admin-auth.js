import crypto from 'crypto';
import { enforceRateLimit } from '../lib/rate-limit.js';

function safeEqual(a, b) {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (!(await enforceRateLimit(req, res, { name: 'admin-auth', limit: 10, windowSeconds: 900 }))) return;
  const expected = process.env.ADMIN_SECRET;
  const { secret } = req.body || {};
  if (!expected) {
    res.status(500).json({ error: 'Admin access is not configured on this server.' });
    return;
  }
  if (!secret || !safeEqual(secret, expected)) {
    res.status(401).json({ error: 'Invalid access code.' });
    return;
  }
  res.status(200).json({ ok: true });
}
