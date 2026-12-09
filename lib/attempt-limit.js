import crypto from 'crypto';
import { getStore } from './store.js';

// Simple failed-attempt limiter for login-style endpoints.
// Counts failures per key inside a fixed window; successful attempts clear it.
const WINDOW_SECONDS = 15 * 60;
const MAX_FAILURES = 10;

export function clientIp(req) {
  const forwarded = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req?.headers?.['x-real-ip'] || req?.socket?.remoteAddress || 'unknown';
}

function keyFor(scope, parts) {
  const digest = crypto.createHash('sha256').update(parts.map(p => String(p || '').toLowerCase()).join('|')).digest('hex');
  return `attempts:${scope}:${digest}`;
}

export async function isLocked(scope, parts) {
  const count = Number(await getStore().get(keyFor(scope, parts))) || 0;
  return count >= MAX_FAILURES;
}

export async function recordFailure(scope, parts) {
  const store = getStore();
  const key = keyFor(scope, parts);
  const count = (Number(await store.get(key)) || 0) + 1;
  await store.set(key, count, { ex: WINDOW_SECONDS });
  return count;
}

export async function clearFailures(scope, parts) {
  await getStore().del(keyFor(scope, parts));
}

export const LOCKED_MESSAGE = 'Too many failed attempts. Please wait 15 minutes and try again.';
