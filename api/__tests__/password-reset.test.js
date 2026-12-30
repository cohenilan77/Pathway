import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const originalCwd = process.cwd();
const temporary = mkdtempSync(join(tmpdir(), 'pathway-password-reset-'));
process.chdir(temporary);
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
const db = await import('../../lib/db.js');
const { getStore } = await import('../../lib/store.js');
const { requestPasswordReset, completePasswordReset, RESET_MESSAGE } = await import('../../lib/password-recovery.js');
const { default: handler } = await import('../password-reset.js');
after(() => { process.chdir(originalCwd); rmSync(temporary, { recursive: true, force: true }); });
const keyFor = token => `password-reset:${crypto.createHash('sha256').update(token).digest('hex')}`;
const create = email => db.createManagedUser({ name: 'Reset test', email, password: 'original-password', allowUnassigned: true });

test('reset preserves account, changes password, revokes sessions and rejects replay', async () => {
  const user = await create('reset@example.com');
  const session = await db.createSessionToken(user.id);
  await db.setUserData(user.id, { profile: { category: 'Graduate' } });
  let token;
  assert.equal(await requestPasswordReset(' RESET@example.com ', async message => { token = message.token; }), RESET_MESSAGE);
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(await getStore().get(`password-reset:${token}`), null);
  await assert.rejects(completePasswordReset(token, 'short'), /Password must/);
  await completePasswordReset(token, 'replacement-password');
  assert.equal(await db.verifyCredentials(user.email, 'original-password'), null);
  assert.equal((await db.verifyCredentials(user.email, 'replacement-password')).id, user.id);
  assert.equal(await db.getUserIdByToken(session), null);
  assert.deepEqual(await db.getUserData(user.id), { profile: { category: 'Graduate' } });
  await assert.rejects(completePasswordReset(token, 'another-password'), /invalid or expired/);
});

test('unknown accounts receive the same message without sending email; repeated requests are throttled', async () => {
  let sent = 0;
  const send = async () => { sent++; };
  assert.equal(await requestPasswordReset('unknown@example.com', send), RESET_MESSAGE);
  assert.equal(sent, 0);
  await create('limited@example.com');
  await requestPasswordReset('limited@example.com', send);
  await requestPasswordReset('limited@example.com', send);
  assert.equal(sent, 1);
});

test('expired, suspended, and superseded reset links are rejected', async () => {
  for (const scenario of ['expired', 'suspended', 'changed']) {
    const user = await create(`${scenario}@example.com`);
    let token;
    await requestPasswordReset(user.email, async message => { token = message.token; });
    if (scenario === 'expired') await getStore().set(keyFor(token), await getStore().get(keyFor(token)), { ex: -1 });
    if (scenario === 'suspended') await db.setUserSuspended(user.id, true);
    if (scenario === 'changed') await db.resetUserPassword(user.id, 'changed-outside-reset');
    await assert.rejects(completePasswordReset(token, 'replacement-password'), /invalid or expired/);
  }
});

test('delivery errors invalidate the token and allow retry', async () => {
  await create('mail-failure@example.com');
  let token;
  await assert.rejects(requestPasswordReset('mail-failure@example.com', async message => { token = message.token; throw new Error('Delivery failed'); }), /Delivery failed/);
  assert.equal(await getStore().get(keyFor(token)), null);
  let retried = false;
  await requestPasswordReset('mail-failure@example.com', async () => { retried = true; });
  assert.equal(retried, true);
});

test('Google-only admin can establish a password without changing role', async () => {
    // A Google-only owner account from before that route was closed to the owner address.
  const google = await db.findOrCreateOAuthUser({ email: 'legacy-owner@example.test', name: 'Admin', provider: 'google' });
  const user = { ...google, email: db.SUPER_ADMIN_EMAIL };
  await getStore().set(`user:${user.id}`, user);
  await getStore().set(`user:byEmail:${user.email}`, user.id);
  await db.updateManagedUser(user.id, { role: 'admin' });
  let token;
  await requestPasswordReset(user.email, async message => { token = message.token; });
  await completePasswordReset(token, 'new-admin-password');
  const loggedIn = await db.verifyCredentials(user.email, 'new-admin-password');
  assert.equal(loggedIn.id, user.id);
  assert.equal(loggedIn.role, 'admin');
});

test('missing email configuration reports failure instead of claiming an email was sent', async () => {
  delete process.env.RESEND_API_KEY;
  let status, body;
  await handler({ method: 'POST', body: { action: 'request', email: 'reset@example.com' } }, {
    setHeader() {}, status(value) { status = value; return this; }, json(value) { body = value; },
  });
  assert.equal(status, 503);
  assert.match(body.error, /not configured/);
});
