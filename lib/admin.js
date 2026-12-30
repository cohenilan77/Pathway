import { getUserById, getUserIdByToken, ROLES, SUPER_ADMIN_EMAIL } from './db.js';
import crypto from 'crypto';
import { normalizeEmail } from './auth.js';
import { clientIp, takeAttempt } from './rate-limit.js';

function safeEqual(a, b) {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}

function checkAdminSecret(req) {
  const expected = process.env.ADMIN_SECRET;
  if (!expected) return false;
  const provided = req.headers['x-admin-secret'];
  return !!provided && safeEqual(provided, expected);
}

function getToken(req) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer (.+)$/i);
  return match ? match[1] : null;
}

export function isSuperAdmin(user) {
  return normalizeEmail(user?.email) === SUPER_ADMIN_EMAIL || !!user?.isSuperAdmin;
}

// Ten wrong access codes from one address in 15 minutes, then the code is not
// accepted from there until the window ends. Signed-in staff are not affected.
async function usesAdminCode(req) {
  if (!process.env.ADMIN_SECRET || !req.headers['x-admin-secret']) return false;
  const attempt = await takeAttempt({ name: 'admin-code', key: clientIp(req), value: req.headers['x-admin-secret'], limit: 10, windowSeconds: 900 });
  if (!attempt.allowed) {
    req.adminCodeLocked = true;
    return false;
  }
  if (!checkAdminSecret(req)) return false;
  await attempt.release();
  return true;
}

// The answer for a request getActor did not accept.
export function refuseActor(req, res, status = 401, error = 'Unauthorized.') {
  if (req.adminCodeLocked) return res.status(429).json({ error: 'Too many wrong access codes. Please wait 15 minutes and try again.' });
  return res.status(status).json({ error });
}

export async function getActor(req) {
  if (await usesAdminCode(req)) {
    return { id: 'legacy-admin', role: ROLES.admin, isLegacyAdmin: true, isSuperAdmin: false };
  }
  const userId = await getUserIdByToken(getToken(req));
  if (!userId) return null;
  const user = await getUserById(userId);
  if (!user || user.suspended) return null;
  const role = user.role || ROLES.candidate;
  if (![ROLES.consultant, ROLES.admin].includes(role)) return null;
  return { ...user, role, isSuperAdmin: isSuperAdmin(user) };
}

export function canManageUsers(actor) {
  return actor?.role === ROLES.admin;
}

export function canAccessCandidate(actor, candidate) {
  if (!actor || !candidate) return false;
  if (actor.role === ROLES.admin) return true;
  if (actor.role === ROLES.consultant) return candidate.role === ROLES.candidate && candidate.consultantId === actor.id;
  return false;
}
