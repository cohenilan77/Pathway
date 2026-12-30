import test from 'node:test';
import assert from 'node:assert/strict';
import members from '../community-members.js';
import messages from '../community-messages.js';
import { createManagedUser, createSessionToken, deleteUser, setUserData } from '../../lib/db.js';
import { getStore } from '../../lib/store.js';
import { directMessageRoomId } from '../../src/lib/communityGroups.js';

let n = 0;
async function person(t, school) {
  const user = await createManagedUser({
    name: 'Private Person', residency: 'Testland', email: `private-${Date.now()}-${n++}@example.test`,
    password: 'test-password-1', plan: 'ai', allowUnassigned: true,
  });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, { profile: { category: 'Graduate' }, chosenSchools: [school] });
  return { ...user, token: await createSessionToken(user.id) };
}

async function call(handler, user, request = {}) {
  const out = { status: 200 };
  const res = { status(code) { out.status = code; return this; }, json(value) { out.body = value; return this; } };
  await handler({ method: 'GET', query: {}, ...request, headers: { authorization: `Bearer ${user.token}` } }, res);
  return out;
}

test('a private chat shows to its two people, unread until opened, and to nobody else', async (t) => {
  const school = `Private School ${Date.now()}`;
  const sender = await person(t, school);
  const recipient = await person(t, school);
  const third = await person(t, school);
  await getStore().sadd(`friendship:friends:${sender.id}`, recipient.id);
  await getStore().sadd(`friendship:friends:${recipient.id}`, sender.id);
  const room = directMessageRoomId(sender.id, recipient.id);
  t.after(() => getStore().del(`messages:list:${room}`));
  const chats = async (user) => (await call(members, user)).body.chats;

  // The browser's claim about who is speaking or reading is not used.
  const sent = await call(messages, sender, { method: 'POST', body: { groupId: room, text: 'hello', userId: third.id } });
  assert.equal(sent.body.userId, sender.id);
  assert.deepEqual(await chats(sender), [{ id: recipient.id, unread: false }]);
  assert.deepEqual(await chats(recipient), [{ id: sender.id, unread: true }]);
  assert.deepEqual(await chats(third), []);

  const refused = await call(messages, third, { query: { groupId: room, userId: sender.id } });
  assert.equal(refused.status, 403);
  assert.equal(refused.body.messages, undefined);

  assert.equal((await call(messages, recipient, { query: { groupId: room } })).body.messages.length, 1);
  assert.deepEqual(await chats(recipient), [{ id: sender.id, unread: false }]);
  // Still listed after signing in again.
  assert.equal((await chats({ ...sender, token: await createSessionToken(sender.id) })).length, 1);
});

test('a chat saved in the old form is listed', async (t) => {
  const me = await person(t, 'Old Mine');
  const other = await person(t, 'Old Theirs');
  const key = `messages:${directMessageRoomId(me.id, other.id)}`;
  await getStore().set(key, [{ id: 'm0', userId: other.id, text: 'hi', createdAt: 1 }]);
  t.after(() => getStore().del(key));
  assert.deepEqual((await call(members, me)).body.chats, [{ id: other.id, unread: true }]);
});
