import crypto from 'crypto';
// Fixed-window rate limiter backed by the shared store (Upstash Redis in
// production, the JSON file store in development). Fails open: a store error
// never blocks a legitimate request.
import { getStore } from './store.js';

export function clientIp(req) {
  const forwarded = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req?.headers?.['x-real-ip'] || req?.socket?.remoteAddress || 'unknown';
}

export async function checkRateLimit({ name, key, limit, windowSeconds, now = Date.now() }) {
  const windowId = Math.floor(now / (windowSeconds * 1000));
  const storeKey = `ratelimit:${name}:${key}:${windowId}`;
  try {
    const store = getStore();
    let count;
    if (typeof store.incr === 'function') {
      count = await store.incr(storeKey);
      if (count === 1 && typeof store.expire === 'function') await store.expire(storeKey, windowSeconds);
    } else {
      count = (Number(await store.get(storeKey)) || 0) + 1;
      await store.set(storeKey, count, { ex: windowSeconds });
    }
    return { allowed: count <= limit, count, limit };
  } catch {
    return { allowed: true, count: 0, limit };
  }
}

// Returns true when the request may proceed. Otherwise it has already
// answered with 429 and the caller must return.
export async function enforceRateLimit(req, res, { name, limit, windowSeconds, key }) {
  const result = await checkRateLimit({ name, key: key || clientIp(req), limit, windowSeconds });
  if (result.allowed) return true;
  res.setHeader?.('Retry-After', String(windowSeconds));
  res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.', refused: 'rate_limit' });
  return false;
}

// For limits on wrong guesses. What was typed is recorded before it is checked,
// and release() removes it when it was
// right. The same value counts once, so many requests with the correct secret at
// the same moment are one entry. A refused entry stays until the window ends:
// it is not removed early.
// Fails open like checkRateLimit.
const fingerprintKey = crypto.randomBytes(32); // per process

export async function takeAttempt({ name, key, value, limit, windowSeconds, now = Date.now() }) {
  const storeKey = `ratelimit:${name}:${key}:${Math.floor(now / (windowSeconds * 1000))}`;
  const member = crypto.createHmac('sha256', fingerprintKey).update(String(value)).digest('hex');
  try {
    const store = getStore();
    await store.sadd(storeKey, member);
    await store.expire(storeKey, windowSeconds);
    const allowed = (await store.scard(storeKey)) <= limit;
    const remove = async () => { await store.srem(storeKey, member); };
    return { allowed, release: () => remove().catch(() => {}) };
  } catch {
    return { allowed: true, release: async () => {} };
  }
}
