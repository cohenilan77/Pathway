import crypto from 'node:crypto';
import { Resend } from 'resend';
import { getStore } from './store.js';
import { normalizeEmail, isValidEmail, hashPassword } from './auth.js';
import { UserError } from './user-error.js';

export const RESET_MESSAGE = 'If an account exists for that email, a password reset link has been sent. Check your inbox and spam folder.';
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const tokenKey = token => `password-reset:${digest(token)}`;

export async function sendResetEmail({ email, token }) {
  const configured = process.env.PASSWORD_RESET_ORIGIN || process.env.OAUTH_REDIRECT_ORIGIN
    || process.env.VERCEL_PROJECT_PRODUCTION_URL || 'https://pathway-lovat.vercel.app';
  const origin = new URL(configured.includes('://') ? configured : `https://${configured}`).origin;
  const url = `${origin}/#reset_token=${encodeURIComponent(token)}`;
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: process.env.RESEND_FROM_EMAIL || 'Pathway Admissions <onboarding@resend.dev>',
    to: email,
    subject: 'Reset your Pathway password',
    text: `Open this link to choose a new Pathway password:\n\n${url}\n\nThis link expires in 15 minutes and can only be used once. If you did not request it, ignore this email.`,
  });
  if (error) throw new UserError('Password reset email could not be delivered. Please contact support.');
}

export async function requestPasswordReset(email, send = sendResetEmail) {
  const normalized = normalizeEmail(email);
  if (!isValidEmail(normalized)) throw new UserError('Please enter a valid email address.');
  const store = getStore();
  const throttle = `password-reset-limit:${digest(normalized)}`;
  if (!await store.set(throttle, true, { nx: true, ex: 60 })) return RESET_MESSAGE;
  const id = await store.get(`user:byEmail:${normalized}`);
  const user = id && await store.get(`user:${id}`);
  if (!user || user.suspended) return RESET_MESSAGE;
  const token = crypto.randomBytes(32).toString('hex');
  const key = tokenKey(token);
  await store.set(key, { userId: id, passwordVersion: digest(user.passwordHash || '') }, { ex: 900 });
  try {
    await send({ email: normalized, token });
  } catch (error) {
    await store.del(key);
    await store.del(throttle);
    throw error;
  }
  return RESET_MESSAGE;
}

export async function completePasswordReset(token, password) {
  if (typeof password !== 'string' || password.length < 6 || password.length > 1024) {
    throw new UserError('Password must be between 6 and 1024 characters.');
  }
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new UserError('This reset link is invalid or expired. Request a new one.');
  const store = getStore();
  // GETDEL consumes the token atomically, including on concurrent requests.
  const reset = await store.getdel(tokenKey(token));
  const user = reset && await store.get(`user:${reset.userId}`);
  if (!user || user.suspended || digest(user.passwordHash || '') !== reset.passwordVersion) {
    throw new UserError('This reset link is invalid or expired. Request a new one.');
  }
  await store.set(`user:${user.id}`, { ...user, passwordHash: hashPassword(password), emailVerified: true, updatedAt: Date.now() });
  const tokens = await store.smembers(`sessions:byUser:${user.id}`);
  await Promise.all((tokens || []).map(session => store.del(`session:${session}`)));
  await store.del(`sessions:byUser:${user.id}`);
}
