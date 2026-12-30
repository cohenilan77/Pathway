import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import members from '../community-members.js';
import { blockUser, createManagedUser, createSessionToken, deleteUser, getUserById, setUserData } from '../../lib/db.js';
import { getStore } from '../../lib/store.js';
import { directMessageRoomId } from '../../src/lib/communityGroups.js';

let n = 0;
async function person(t, data = {}, extra = {}) {
  const user = await createManagedUser({
    name: 'Peer Person', residency: 'Testland', email: `peers-${Date.now()}-${n++}@example.test`,
    password: 'test-password-1', plan: 'ai', allowUnassigned: true, ...extra,
  });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, data);
  return user;
}

async function listFor(user) {
  let body;
  const res = { status() { return this; }, json(value) { body = value; return this; } };
  await members({ method: 'GET', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` } }, res);
  return body.members;
}

const mba = (schools, extra = {}) => ({ profile: { category: 'Graduate' }, chosenSchools: schools, ...extra });

test('only candidates who share a group or are friends are listed, without residency', async (t) => {
  const school = `Peer School ${Date.now()}`;
  const me = await person(t, mba([school]));
  const sharing = await person(t, mba([{ name: school }]));
  const sharingByList = await person(t, { profile: { category: 'Graduate' }, programs: [{ name: school }] });
  const friend = await person(t, mba(['Somewhere Else']));
  const stranger = await person(t, mba(['Another Place']));
  const otherCohort = await person(t, { profile: { category: 'Undergraduate', grade: '12th' }, chosenSchools: [school] });
  const blocked = await person(t, mba([school]));
  await getStore().sadd(`friendship:friends:${me.id}`, friend.id);
  await blockUser(blocked.id, me.id);

  const listed = await listFor(me);
  assert.deepEqual(listed.map((m) => m.id).sort(), [sharing.id, sharingByList.id, friend.id].sort());
  assert.ok(!listed.some((m) => m.id === stranger.id || m.id === otherCohort.id));
  for (const member of listed) assert.deepEqual(Object.keys(member).sort(), ['id', 'initials']);
  assert.equal((await getUserById(sharing.id)).residency, 'Testland', 'the stored record is not changed');
});

test('a direct chat that already has messages stays reachable', async (t) => {
  const me = await person(t, mba(['Mine Only']));
  const earlier = await person(t, mba(['Theirs Only']));
  const older = await person(t, mba(['Also Theirs']));
  const newRoom = `messages:list:${directMessageRoomId(me.id, earlier.id)}`;
  const oldRoom = `messages:${directMessageRoomId(me.id, older.id)}`;
  await getStore().rpush(newRoom, { id: 'm1', userId: earlier.id, text: 'hello', createdAt: 1 });
  await getStore().set(oldRoom, [{ id: 'm0', userId: older.id, text: 'hi', createdAt: 1 }]);
  t.after(() => Promise.all([getStore().del(newRoom), getStore().del(oldRoom)]));
  assert.deepEqual((await listFor(me)).map((m) => m.id).sort(), [earlier.id, older.id].sort());
});

test('the members panel no longer shows residency', () => {
  const ui = readFileSync(new URL('../../src/components/candidate/Community.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(ui, /residency/i);
});
