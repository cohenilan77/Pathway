import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Use an isolated local database; never touch configured remote accounts.
const originalCwd = process.cwd();
const temporary = mkdtempSync(join(tmpdir(), 'pathway-admin-login-'));
process.chdir(temporary);
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.SUPER_ADMIN_INITIAL_PASSWORD;
const db = await import('../../lib/db.js');
const { getStore } = await import('../../lib/store.js');
const { default: login } = await import('../login.js');

after(() => {
  process.chdir(originalCwd);
  rmSync(temporary, { recursive: true, force: true });
});

// An owner account left by Google sign-in before that route was closed to the
// owner address: no password, candidate role.
async function legacyOwner(name) {
  const user = await db.findOrCreateOAuthUser({ email: 'legacy-owner@example.test', name, provider: 'google' });
  const owner = { ...user, email: db.SUPER_ADMIN_EMAIL };
  await getStore().set(`user:${user.id}`, owner);
  await getStore().set(`user:byEmail:${db.SUPER_ADMIN_EMAIL}`, user.id);
  await getStore().del(`user:byEmail:${user.email}`);
  return owner;
}

async function signIn(password) {
  let status, body;
  await login({ method: 'POST', body: { identifier: db.SUPER_ADMIN_EMAIL, password } }, {
    status(value) { status = value; return this; },
    json(value) { body = value; return this; },
  });
  return { status, body };
}

test('admin bootstrap repairs a Google-only account without replacing existing passwords', async () => {
  const user = await legacyOwner('Admin test');
  assert.equal(user.passwordHash, null);
  assert.equal(await db.ensureSuperAdminAccount(), null);
  assert.equal((await signIn('test-bootstrap-password')).status, 401);

  process.env.SUPER_ADMIN_INITIAL_PASSWORD = 'test-bootstrap-password';
  const result = await signIn('test-bootstrap-password');
  assert.equal(result.status, 200);
  assert.equal(result.body.user.id, user.id);
  assert.equal(result.body.user.role, 'admin');
  assert.equal(result.body.user.isSuperAdmin, true);
  assert.equal(await db.getUserIdByToken(result.body.token), user.id);
  assert.equal('passwordHash' in result.body.user, false);
  assert.equal((await signIn('wrong-password')).status, 401);

  await db.resetUserPassword(user.id, 'test-changed-password');
  assert.equal((await signIn('test-bootstrap-password')).status, 401);
  assert.equal((await signIn('test-changed-password')).status, 200);

  // Repair accounts that were already promoted by the previous implementation.
  const admin = await db.getUserById(user.id);
  await getStore().set(`user:${user.id}`, { ...admin, passwordHash: null });
  assert.equal((await signIn('test-bootstrap-password')).status, 200);
  const hash = (await db.getUserById(user.id)).passwordHash;
  await db.ensureSuperAdminAccount();
  assert.equal((await db.getUserById(user.id)).passwordHash, hash);
});
