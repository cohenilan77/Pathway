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
