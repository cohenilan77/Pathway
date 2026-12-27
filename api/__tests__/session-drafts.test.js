import test from 'node:test';
import assert from 'node:assert/strict';
import sessionHandler, { translator, translationsDone } from '../session.js';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';
import { createSessionSaver } from '../../src/lib/sessionSaver.js';
import { unsavedStore, withUnsaved } from '../../src/lib/unsavedDrafts.js';

async function call(req) {
  let code = 200;
  let body;
  const res = { setHeader() {}, status(value) { code = value; return this; }, json(value) { body = value; return this; } };
  await sessionHandler({ headers: {}, query: {}, ...req }, res);
  return { code, body };
}

const start = () => ({ sessionId: 's1', chat: [{ role: 'ai', text: 'Welcome' }, { role: 'user', text: 'MBA' }], profile: { category: 'Graduate', degree: 'MBA' }, essays: { A: { question: 'q', text: 'saved draft' } }, essayText: 'saved draft', essaySchool: 'A' });

async function person(t) {
  const user = await createManagedUser({ name: 'Draft Person', email: `draft-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, start());
  return { user, headers: { authorization: `Bearer ${await createSessionToken(user.id)}` } };
}

const memory = () => { const held = new Map(); return { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, v), removeItem: (k) => held.delete(k), held }; };

// A browser tab with its own saver; `net.down` makes every save fail.
async function openTab(me, storage = memory(), net = {}) {
  const loaded = (await call({ method: 'GET', headers: me.headers })).body.data;
  const statuses = [];
  const conflicts = {};
  const saver = createSessionSaver({
    delayMs: 1, retryMs: 5, store: unsavedStore(me.user.id, storage), onStatus: (s) => statuses.push(s),
    fetchImpl: async (_url, init) => {
      if (net.down) return { ok: false, status: 503, json: async () => ({}) };
      const reply = await call({ method: 'POST', headers: me.headers, body: JSON.parse(init.body) });
      return { ok: reply.code === 200, status: reply.code, json: async () => structuredClone(reply.body) };
    },
    onSaved: (answer) => { if (answer?.latest) { Object.assign(conflicts, answer.latest.draftConflicts); Object.assign(tab.state, saver.absorb(answer.latest, tab.state, {})); } },
  });
  const { data, restored } = withUnsaved(structuredClone(loaded), unsavedStore(me.user.id, storage));
  saver.setBase(structuredClone(loaded), restored);
  const tab = {
    state: structuredClone(data), saver, statuses, conflicts, storage,
    type(text) { tab.state.essayText = text; tab.state.essays = { ...tab.state.essays, A: { question: 'q', text } }; const { draftVersions, draftConflicts, translationSources, translationOriginals, draftAt, draftBy, stateVersion, chatVersion, updatedAt, ...snapshot } = tab.state; saver.schedule('t', structuredClone(snapshot)); },
  };
  return tab;
}

const stored = async (me) => (await getUserData(me.user.id));

test('a save does not wait for translation, and translates only unchanged text', async (t) => {
  const me = await person(t);
  const waiting = [];
  translator.toEnglish = (text) => new Promise((resolve) => { waiting.push({ text, finish: () => resolve(`EN ${text}`) }); });
  t.after(() => { translator.toEnglish = async (text) => text; });
  const tick = () => new Promise((r) => setTimeout(r, 10));
  const finish = async (part) => { for (let i = 0; i < 20; i++) { for (const entry of waiting.filter((e) => e.text.includes(part))) entry.finish(); await tick(); } };
  const tab = await openTab(me);
  tab.type('טקסט ראשון');
  assert.equal(await tab.saver.flush(), 'saved');
  assert.equal((await stored(me)).essays.A.text, 'טקסט ראשון');
  tab.type('טקסט שני');
  await tab.saver.flush();
  await finish('ראשון');
  assert.equal((await stored(me)).essays.A.text, 'טקסט שני', 'an old translation must not land on newer text');
  await finish('שני');
  await translationsDone();
  assert.equal((await stored(me)).essays.A.text, 'EN טקסט שני');
});

test('saving is announced, kept on the device until confirmed, and survives a reload', async (t) => {
  translator.toEnglish = async (text) => text;
  const me = await person(t);
  const net = { down: true };
  const tab = await openTab(me, memory(), net);
  tab.type('newer draft');
  assert.equal(tab.statuses.at(-1), 'saving');
  assert.equal(await tab.saver.flush(), 'failed');
  tab.saver.cancel();
  assert.match([...tab.storage.held.values()].join(), /newer draft/);
  const again = await openTab(me, tab.storage);
  assert.equal(again.state.essays.A.text, 'newer draft');
  assert.equal(again.state.essayText, 'newer draft');
  again.type('newer draft');
  assert.equal(await again.saver.flush(), 'saved');
  assert.equal((await stored(me)).essays.A.text, 'newer draft');
  assert.equal(again.statuses.at(-1), 'saved');
  assert.equal(again.storage.held.size, 0);
});

test('two tabs that both change a draft keep both, the newest shown', async (t) => {
  translator.toEnglish = async (text) => text;
  const me = await person(t);
  const one = await openTab(me);
  const two = await openTab(me);
  one.type('from the first tab');
  await one.saver.flush();
  await new Promise((r) => setTimeout(r, 5));
  two.type('from the second tab');
  await two.saver.flush();
  const data = await stored(me);
  assert.equal(data.essays.A.text, 'from the second tab');
  assert.equal(data.draftConflicts['essays.A'].value.text, 'from the first tab');
  assert.deepEqual(Object.keys(data.draftConflicts), ['essays.A'], 'the editor copy of the draft is not a second conflict');
});

test('an older unsaved copy does not replace a newer saved one', async (t) => {
  translator.toEnglish = async (text) => text;
  const me = await person(t);
  const net = { down: true };
  const old = await openTab(me, memory(), net);
  old.type('typed first, never sent');
  await old.saver.flush();
  old.saver.cancel();
  await new Promise((r) => setTimeout(r, 5));
  const fresh = await openTab(me);
  fresh.type('typed later, saved');
  await fresh.saver.flush();
  const back = await openTab(me, old.storage);
  back.type(back.state.essays.A.text);
  await back.saver.flush();
  const data = await stored(me);
  assert.equal(data.essays.A.text, 'typed later, saved');
  assert.equal(data.draftConflicts['essays.A'].value.text, 'typed first, never sent');
});
