import test from 'node:test';
import assert from 'node:assert/strict';
import { createManagedUser, deleteUser, ROLES } from '../db.js';
import { needsCandidateDetailsConfirm } from '../onboarding.js';

const UNIQ = `odtest${process.pid}${Date.now().toString(36)}`;
const created = [];
async function make(email, extra = {}) {
  const user = await createManagedUser({ name: 'Test User', email, password: 'password123', ...extra });
  created.push(user.id);
  return user;
}
test.after(async () => {
  for (const id of created) { try { await deleteUser(id); } catch { /* gone */ } }
});

// --- db flag behavior -----------------------------------------------------

test('new candidate is created needing first-login setup (both flags false)', async () => {
  const user = await make(`${UNIQ}-cand@example.com`, { role: ROLES.candidate, allowUnassigned: true });
  assert.equal(user.firstLoginSetupComplete, false);
  assert.equal(user.oauthDetailsConfirmed, false);
});

test('new staff account skips the details step (both flags true)', async () => {
  const consultant = await make(`${UNIQ}-staff@example.com`, { role: ROLES.consultant });
  assert.equal(consultant.firstLoginSetupComplete, true);
  assert.equal(consultant.oauthDetailsConfirmed, true);
});

// --- gate predicate -------------------------------------------------------

test('gate is true only after a track is picked for an unconfirmed password candidate', () => {
  const user = { firstLoginSetupComplete: false };
  assert.equal(needsCandidateDetailsConfirm(user, { category: '' }), false, 'no track yet → type selection first');
  assert.equal(needsCandidateDetailsConfirm(user, { category: 'Undergraduate' }), true, 'track picked → confirm details');
});

test('gate never fires once setup is complete', () => {
  const user = { firstLoginSetupComplete: true };
  assert.equal(needsCandidateDetailsConfirm(user, { category: 'Undergraduate' }), false);
});

test('gate excludes OAuth users (they use the Settings-tab flow)', () => {
  const user = { firstLoginSetupComplete: false, oauthProvider: 'google' };
  assert.equal(needsCandidateDetailsConfirm(user, { category: 'Graduate' }), false);
});

test('gate is safe with missing user/profile', () => {
  assert.equal(needsCandidateDetailsConfirm(null, { category: 'Undergraduate' }), false);
  assert.equal(needsCandidateDetailsConfirm({ firstLoginSetupComplete: false }, null), false);
});

test('gate does not ask again for details the sign-up form already collected', () => {
  const user = { firstLoginSetupComplete: false, name: 'Test User', residency: 'UK', age: 28 };
  assert.equal(needsCandidateDetailsConfirm(user, { category: 'Graduate' }), false);
  assert.equal(needsCandidateDetailsConfirm({ ...user, age: null }, { category: 'Graduate' }), true);
});
