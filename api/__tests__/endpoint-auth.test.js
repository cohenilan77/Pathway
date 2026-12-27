import test from 'node:test';
import assert from 'node:assert/strict';
import rewriteHandler from '../rewrite.js';
import communityMessagesHandler from '../community-messages.js';
import { createManagedUser, createSessionToken, deleteUser, setUserData } from '../../lib/db.js';
import { checkRateLimit } from '../../lib/rate-limit.js';

function call(handler, req) {
  let code = 200;
  let body;
  const res = {
    setHeader() {},
    status(value) { code = value; return this; },
    json(value) { body = value; return this; },
  };
  return handler({ headers: {}, query: {}, ...req }, res).then(() => ({ code, body }));
}

test('essay rewrite rejects callers without a session', async () => {
  const { code } = await call(rewriteHandler, { method: 'POST', body: { text: 'My essay' } });
  assert.equal(code, 401);
});

test('community messages reject callers without a session', async () => {
  const post = await call(communityMessagesHandler, { method: 'POST', body: { groupId: 'g1', userId: 'someone-else', text: 'hi' } });
  assert.equal(post.code, 401);
  const get = await call(communityMessagesHandler, { method: 'GET', query: { groupId: 'g1' } });
  assert.equal(get.code, 401);
});

test('community messages take the author from the session, not the request body', async () => {
  const email = `endpoint-auth-${Date.now()}@example.test`;
  const user = await createManagedUser({ name: 'Session Author', email, password: 'test-password-1', plan: 'ai', allowUnassigned: true });
  try {
    await setUserData(user.id, { profile: { category: 'Graduate' }, chosenSchools: [{ name: 'Test School' }] });
    const token = await createSessionToken(user.id);
    const { code, body } = await call(communityMessagesHandler, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: { groupId: 'test-school', userId: 'spoofed-id', userName: 'Spoofed Name', text: 'hello' },
    });
    assert.equal(code, 200);
    assert.equal(body.userId, user.id);
    assert.equal(body.userName, 'Session Author');
  } finally {
    await deleteUser(user.id);
  }
});

test('rate limiter blocks once the limit is passed and resets in the next window', async () => {
  const key = `test-${Date.now()}`;
  const base = { name: 'unit', key, limit: 2, windowSeconds: 60 };
  const now = 1_800_000_000_000;
  assert.equal((await checkRateLimit({ ...base, now })).allowed, true);
  assert.equal((await checkRateLimit({ ...base, now })).allowed, true);
  assert.equal((await checkRateLimit({ ...base, now })).allowed, false);
  assert.equal((await checkRateLimit({ ...base, now: now + 61_000 })).allowed, true);
});
