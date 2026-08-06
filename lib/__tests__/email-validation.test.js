import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidEmail, emailLocalPart } from '../auth.js';
import {
  createManagedUser,
  updateManagedUser,
  deleteUser,
  findPossibleDuplicates,
  ROLES,
} from '../db.js';
import { getStore } from '../store.js';

// Unique-per-run base so reruns / real data never collide with these fixtures.
const UNIQ = `evtest${process.pid}${Date.now().toString(36)}`;
const created = [];
async function makeUser(email, extra = {}) {
  const user = await createManagedUser({
    name: 'Test User',
    email,
    password: 'password123',
    role: ROLES.candidate,
    allowUnassigned: true,
    ...extra,
  });
  created.push(user.id);
  return user;
}

test.after(async () => {
  for (const id of created) {
    try { await deleteUser(id); } catch { /* already gone */ }
  }
});

// --- isValidEmail: pure format checks -------------------------------------

test('isValidEmail rejects the exact production typo (missing .com)', () => {
  assert.equal(isValidEmail('dlevy727@gmail'), false);
});

test('isValidEmail accepts a well-formed address', () => {
  assert.equal(isValidEmail('dlevy727@gmail.com'), true);
});

test('isValidEmail normalizes (trim + lowercase) before validating', () => {
  assert.equal(isValidEmail(' DLevy727@Gmail.COM '), true);
});

test('isValidEmail rejects spaces, missing local part, and empty', () => {
  assert.equal(isValidEmail('a b@gmail.com'), false);
  assert.equal(isValidEmail('@gmail.com'), false);
  assert.equal(isValidEmail(''), false);
});

// --- enforcement at the db entry points -----------------------------------

test('createManagedUser rejects an invalid email format', async () => {
  await assert.rejects(
    () => makeUser(`${UNIQ}@gmail`),
    /valid email/i,
  );
});

test('updateManagedUser rejects changing an email to an invalid format', async () => {
  const user = await makeUser(`${UNIQ}-upd@gmail.com`);
  await assert.rejects(
    () => updateManagedUser(user.id, { email: `${UNIQ}-upd@gmail` }),
    /valid email/i,
  );
});

// --- near-duplicate detection: warn, never block --------------------------

test('a near-duplicate (same local part, different domain) is allowed and surfaced', async () => {
  const local = `${UNIQ}dup`;
  const gmail = await makeUser(`${local}@gmail.com`);
  const yahoo = await makeUser(`${local}@yahoo.com`); // succeeds — never blocked

  const dupes = await findPossibleDuplicates(`${local}@yahoo.com`, yahoo.id);
  assert.equal(dupes.length, 1);
  assert.equal(dupes[0].id, gmail.id);
  assert.equal(dupes[0].email, `${local}@gmail.com`);
});

test('deleteUser removes the id from the local-part index', async () => {
  const local = `${UNIQ}del`;
  const user = await makeUser(`${local}@gmail.com`);
  const store = getStore();

  let members = await store.smembers(`user:byLocalPart:${local}`);
  assert.ok(members.includes(user.id), 'id indexed on create');

  await deleteUser(user.id);
  created.splice(created.indexOf(user.id), 1); // already deleted

  members = await store.smembers(`user:byLocalPart:${local}`);
  assert.ok(!members.includes(user.id), 'id removed on delete');
  assert.equal(emailLocalPart(`${local}@gmail.com`), local);
});
