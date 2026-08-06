import crypto from 'crypto';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function newId() {
  return crypto.randomBytes(12).toString('hex');
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// POC-grade format check: local@domain.tld, no spaces, TLD >= 2 chars.
// Deliberately simple — catches missing-TLD typos like "x@gmail" without
// rejecting valid unusual addresses.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email) {
  return EMAIL_RE.test(normalizeEmail(email));
}

// For near-duplicate detection: the part before the @.
export function emailLocalPart(email) {
  return normalizeEmail(email).split('@')[0] || '';
}
