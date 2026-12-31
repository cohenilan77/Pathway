import test from 'node:test';
import assert from 'node:assert/strict';
import { createManagedUser, createSessionToken, deleteUser, getUserById, getUserData, setUserData, updateManagedUser } from '../../lib/db.js';
import { getStore } from '../../lib/store.js';
import { dropLateWork, storage } from '../../lib/clear-session.js';
import { emptyState, loadState, saveState } from '../../lib/undergrad/state.js';
import { keepReview } from '../../lib/keep-review.js';
import session, { translationsDone } from '../session.js';

const store = getStore();
const WORK = { sessionId: 's1', profile: { category: 'Graduate', degree: 'MBA', gpa: 3.7 }, scores: { overall: 70 }, programs: [{ name: 'School 1' }], chosenSchools: ['School 1'], cvText: 'My CV', documents: [{ id: 'd1', name: 'CV' }], essays: { 'School 1': { text: 'Draft' } }, interviews: { 'School 1': { rating: 7 } }, chat: [{ role: 'user', text: 'old' }, { role: 'ai', channel: 'system', text: 'old note' }] };
const GONE = id => ({ lists: [`user:${id}:transcripts`, `undergrad:transcript:${id}`, `weeklycheckins:${id}`, `monthlyreviews:${id}`, `candidate:activity:${id}`],
  values: [`docs:${id}`, `scholarships:${id}`, `calendar:${id}:events`, `user:${id}:undergrad`, `candidate:clock:${id}`, `candidate:nagger-plan:${id}`, `places-searched:${id}`] });

async function person(t, { plan = 'free' } = {}) {
  const user = await createManagedUser({ name: 'Fresh Start', email: `fresh-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  if (plan !== 'free') await updateManagedUser(user.id, { plan });
  await setUserData(user.id, structuredClone(WORK));
  const { lists, values } = GONE(user.id);
  for (const key of lists) await store.rpush(key, { text: 'old' });
  for (const key of values) await store.set(key, [{ text: 'old' }]);
  await store.rpush(`chat:${user.id}:messages`, { text: 'to my strategist' });
  await store.set(`free-turns:${user.id}`, 4);
  await store.set(`user:${user.id}`, { ...(await store.get(`user:${user.id}`)), gpa: 3.7, degree: 'MBA', phone: '555' });
  t.after(async () => { await Promise.all([...lists, ...values].map(key => store.del(key))); await deleteUser(user.id); });
  return { id: user.id, token: await createSessionToken(user.id) };
}
async function call(token, body, method = 'POST') {
  let status = 200; let out;
  const res = { setHeader() {}, status(code) { status = code; return this; }, json(value) { out = value; return this; } };
  await session({ method, headers: { authorization: `Bearer ${token}` }, query: {}, body }, res);
  return { status, body: out };
}
const fresh = (token, sessionId = 's2') => call(token, { partial: true, reset: true, clear: true, sessionId, data: { sessionId } });
const left = async (id) => {
  const { lists, values } = GONE(id);
  return [...(await Promise.all(lists.map(async key => (await store.lrange(key, 0, -1))?.length && key))), ...(await Promise.all(values.map(async key => await store.get(key) && key)))].filter(Boolean);
};

for (const plan of ['free', 'ai']) test(`New session deletes everything on the ${plan} plan and touches nobody else`, async (t) => {
  const me = await person(t, { plan });
  const other = await person(t);
  assert.equal((await fresh(me.token)).status, 200);
  const saved = await getUserData(me.id);
  assert.deepEqual(Object.keys(saved).sort(), ['chatVersion', 'sessionId', 'startedAt', 'stateVersion', 'updatedAt']);
  assert.deepEqual(await left(me.id), []);
  const user = await getUserById(me.id);
  assert.equal(user.gpa, undefined);
  assert.equal(user.degree, undefined);
  assert.equal(user.phone, '555');
  assert.equal(user.plan, plan);
  assert.equal((await store.lrange(`chat:${me.id}:messages`, 0, -1)).length, 1);
  assert.equal(await store.get(`free-turns:${me.id}`), 4);
  assert.equal(!!(await store.get(`free-trial-used:${me.id}`)), plan === 'free');
  assert.equal((await getUserData(other.id)).cvText, 'My CV');
  assert.equal((await left(other.id)).length, 12);
  // The next visit is a first visit.
  const { body } = await call(me.token, null, 'GET');
  for (const field of ['chat', 'profile', 'scores', 'documents', 'cvText']) assert.ok(!body.data[field], field);
});

test('sent again after a lost answer, it does not delete what came after', async (t) => {
  const me = await person(t);
  await fresh(me.token);
  await call(me.token, { partial: true, sessionId: 's2', data: { cvText: 'New CV' } });
  await store.set(`docs:${me.id}`, [{ text: 'new' }]);
  await fresh(me.token);
  assert.equal((await getUserData(me.id)).cvText, 'New CV');
  assert.equal((await store.get(`docs:${me.id}`)).length, 1);
});

test('a page still open on the old session cannot bring it back', async (t) => {
  const me = await person(t);
  await fresh(me.token);
  const { body } = await call(me.token, { partial: true, sessionId: 's1', data: { cvText: 'My CV', chat: WORK.chat } });
  assert.equal(body.stale, true);
  assert.equal((await getUserData(me.id)).cvText, undefined);
});

test('a failure keeps the session, and trying again finishes', async (t) => {
  const me = await person(t);
  const del = store.del;
  store.del = async (key) => { if (key === `docs:${me.id}`) throw new Error('storage is away'); return del.call(store, key); };
  try { assert.equal((await fresh(me.token)).status, 503); } finally { store.del = del; }
  assert.equal((await getUserData(me.id)).sessionId, 's1');
  assert.equal((await fresh(me.token)).status, 200);
  assert.deepEqual(await left(me.id), []);
});

test('uploaded files are deleted: only this person\'s, only older ones, again if storage was away', async (t) => {
  const me = await person(t);
  const now = Date.now();
  const mine = `candidate-uploads/${me.id}/`;
  const old = `candidate-uploads/${now - 9e9}-cv-Ab12.pdf`;
  await setUserData(me.id, { ...WORK, cvFile: { pathname: old } });
  const kept = { ...storage };
  const removed = []; const prefixes = []; let away = true;
  Object.assign(storage, { on: () => true,
    list: async ({ prefix, cursor }) => { if (away) throw new Error('away'); prefixes.push(prefix); return cursor ? { blobs: [{ pathname: `${mine}${now - 5000}-b.pdf`, url: 'b' }], hasMore: false } : { blobs: [{ pathname: `${mine}${now - 9000}-a.pdf`, url: 'a' }, { pathname: `${mine}${now + 9e6}-new.pdf`, url: 'new' }], hasMore: true, cursor: 'c' }; },
    del: async (urls) => { removed.push(...urls); } });
  t.after(() => Object.assign(storage, kept));
  assert.equal((await fresh(me.token)).status, 200);
  assert.ok((await getUserData(me.id)).filesToDelete);
  away = false;
  const { body } = await call(me.token, null, 'GET');
  assert.equal(body.data.filesToDelete, undefined);
  await translationsDone();
  assert.deepEqual(removed.sort(), ['a', 'b', old].sort());
  assert.deepEqual([...new Set(prefixes)], [mine]);
  assert.equal((await getUserData(me.id)).filesToDelete, undefined);
});

test('messages from other apps are put aside once, not lost', async (t) => {
  const me = await person(t);
  const key = `other-app-messages:${me.id}`;
  t.after(() => store.del(key));
  await fresh(me.token);
  assert.deepEqual((await store.get(key)).map(message => message.text), ['old note']);
});

test('a reply still being written when the session was cleared leaves nothing behind', async (t) => {
  const me = await person(t);
  const late = emptyState(me.id, 'Fresh', '11');
  await new Promise(resolve => setTimeout(resolve, 5));
  await fresh(me.token);
  await store.set(`docs:${me.id}`, [{ text: 'late' }]);
  await saveState(late);
  assert.equal(await loadState(me.id), null);
  await dropLateWork(me.id, 's2'); // This session's own turn clears nothing.
  assert.ok(await store.get(`docs:${me.id}`));
  await dropLateWork(me.id, 's1');
  assert.deepEqual(await left(me.id), []);
  // Work already begun in the new session is never touched.
  await call(me.token, { partial: true, sessionId: 's2', data: { cvText: 'New CV' } });
  await store.set(`docs:${me.id}`, [{ text: 'new' }]);
  await dropLateWork(me.id, 's1');
  assert.ok(await store.get(`docs:${me.id}`));
});

test('feedback on an old essay does not reach the new session', async (t) => {
  const me = await person(t);
  await fresh(me.token);
  await keepReview(me.id, 'School 1', { reviewedAt: 5, verdict: 'late' }, 's1');
  assert.equal((await getUserData(me.id)).essayReviews, undefined);
  await keepReview(me.id, 'School 1', { reviewedAt: 6, verdict: 'mine' }, 's2');
  assert.equal((await getUserData(me.id)).essayReviews['School 1'].verdict, 'mine');
});

test('a retry finishes its own delete, never a newer session', async (t) => {
  const me = await person(t);
  const again = (sessionId, replaces) => call(me.token, { reset: true, clear: true, again: true, sessionId, replaces, data: {} });
  await fresh(me.token, 's3');
  await call(me.token, { partial: true, sessionId: 's3', data: { cvText: 'Newer CV' } });
  assert.equal((await again('s2', 's1')).body.stale, true);
  assert.equal((await getUserData(me.id)).cvText, 'Newer CV');
  await again('s4', 's3');
  assert.equal((await getUserData(me.id)).cvText, undefined);
});
