import test from 'node:test';
import assert from 'node:assert/strict';
import sessionHandler from '../session.js';
import { fileStore } from '../../lib/file-store.js';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';

async function call(req) {
  let code = 200;
  let body;
  const res = {
    setHeader() {},
    status(value) { code = value; return this; },
    json(value) { body = value; return this; },
  };
  await sessionHandler({ headers: {}, query: {}, ...req }, res);
  return { code, body };
}

async function person(t) {
  const user = await createManagedUser({ name: 'Overlap Person', email: `overlap-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, { sessionId: 's1' });
  const headers = { authorization: `Bearer ${await createSessionToken(user.id)}` };
  const save = (data) => call({ method: 'POST', headers, body: { partial: true, sessionId: 's1', data } });
  return { user, save };
}

// A store that takes a moment, as a networked one does.
function slow(t) {
  const { get, set } = fileStore;
  const wait = () => new Promise((resolve) => setTimeout(resolve, 10));
  fileStore.get = async (...args) => { const value = await get(...args); await wait(); return value; };
  fileStore.set = async (...args) => { await wait(); return set(...args); };
  t.after(() => Object.assign(fileStore, { get, set }));
}

test('20 pairs of overlapping saves lose nothing', async (t) => {
  const { user, save } = await person(t);
  slow(t);
  let lost = 0;
  for (let i = 0; i < 20; i += 1) {
    const results = await Promise.all([save({ narrativeText: `narrative ${i}` }), save({ cvText: `The CV of the person, number ${i}` })]);
    assert.deepEqual(results.map((r) => r.code), [200, 200]);
    const data = await getUserData(user.id);
    if (data.narrativeText !== `narrative ${i}` || !data.cvText?.endsWith(`number ${i}`)) lost += 1;
  }
  assert.equal(lost, 0);
});

test('a save that cannot take its turn fails so the browser retries, and works once the hold expires', async (t) => {
  const { user, save } = await person(t);
  const key = `lock:userdata:${user.id}`;
  await fileStore.set(key, 'another save', { ex: 60 });
  t.after(() => fileStore.del(key));

  const held = await save({ narrativeText: 'waiting' });
  assert.equal(held.code, 503);
  assert.notEqual(held.body.ok, true);
  assert.equal((await getUserData(user.id)).narrativeText, undefined);
  assert.equal(await fileStore.get(key), 'another save', 'another save\'s hold is not removed');

  await fileStore.set(key, 'another save', { ex: 1 });
  assert.equal((await save({ narrativeText: 'after' })).code, 200);
  assert.equal((await getUserData(user.id)).narrativeText, 'after');
});
