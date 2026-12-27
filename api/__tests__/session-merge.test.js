import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sessionHandler from '../session.js';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData, updateManagedUser } from '../../lib/db.js';
import { markStaffEdit } from '../../lib/staff-edits.js';
import { mergeChat } from '../../lib/session-merge.js';
import { createSessionSaver } from '../../src/lib/sessionSaver.js';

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

async function person(t, data) {
  const user = await createManagedUser({ name: 'Merge Person', email: `merge-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  if (data) await setUserData(user.id, data);
  const headers = { authorization: `Bearer ${await createSessionToken(user.id)}` };
  return { user, headers };
}

// A browser tab: loads the session, then saves its whole state through the real
// saver and the real endpoint.
async function openTab({ headers }) {
  const { body } = await call({ method: 'GET', headers });
  const answers = [];
  let stale = false;
  const saver = createSessionSaver({
    delayMs: 1,
    fetchImpl: async (_url, init) => {
      const reply = await call({ method: 'POST', headers, body: JSON.parse(init.body) });
      return { ok: reply.code === 200, status: reply.code, json: async () => structuredClone(reply.body) };
    },
    onStale: () => { stale = true; },
    onSaved: (answer) => answers.push(answer),
  });
  const data = structuredClone(body.data || {});
  saver.setBase(data);
  const tab = {
    state: structuredClone(data),
    saver,
    answers,
    stale: () => stale,
    async save(changes = {}) {
      Object.assign(tab.state, changes);
      const { stateVersion, chatVersion, updatedAt, translationSources, ...snapshot } = tab.state;
      saver.schedule('t', structuredClone(snapshot));
      const status = await saver.flush();
      const answer = answers.at(-1);
      if (answer?.latest) Object.assign(tab.state, saver.absorb(answer.latest, snapshot));
      return status;
    },
  };
  return tab;
}

const say = (role, text) => ({ role, channel: 'web', text });
const hello = [say('ai', 'Welcome'), say('user', 'MBA')];
const start = () => ({ sessionId: 's1', chat: hello, profile: { category: 'Graduate', degree: 'MBA' } });

test('a tab that gave up on a reply cannot erase the result, and then receives it', async (t) => {
  const me = await person(t, start());
  const tab = await openTab(me);
  // The server finishes the CV turn after the tab has stopped waiting.
  await setUserData(me.user.id, {
    ...(await getUserData(me.user.id)),
    scores: { overall: 70 }, strengths: ['Leadership'], weaknesses: ['GMAT'], stateVersion: 1,
  });
  await tab.save({ chat: [...hello, say('user', 'Here is my CV'), say('ai', 'That took too long.')] });

  const saved = await getUserData(me.user.id);
  assert.deepEqual(saved.scores, { overall: 70 });
  assert.deepEqual(saved.strengths, ['Leadership']);
  assert.deepEqual(saved.weaknesses, ['GMAT']);
  assert.equal(saved.chat.length, 4);
  assert.deepEqual(tab.state.scores, { overall: 70 });
  assert.deepEqual(tab.state.strengths, ['Leadership']);
});

test('a second, older tab adds its message and removes nothing', async (t) => {
  const me = await person(t, start());
  const a = await openTab(me);
  const b = await openTab(me);
  await a.save({
    chat: [...hello, say('user', 'from A'), say('ai', 'reply to A')],
    essays: { Wharton: { question: 'q', text: 'essay from A' } },
    documents: [{ id: 'd1', name: 'Essay', updatedAt: 1 }],
    chosenSchools: ['Wharton'],
    scores: { overall: 60 },
  });
  await b.save({ chat: [...hello, say('user', 'from B')], essays: { INSEAD: { question: 'q', text: 'essay from B' } } });

  const saved = await getUserData(me.user.id);
  assert.deepEqual(saved.chat.map((m) => m.text), ['Welcome', 'MBA', 'from A', 'reply to A', 'from B']);
  assert.deepEqual(Object.keys(saved.essays).sort(), ['INSEAD', 'Wharton']);
  assert.equal(saved.documents.length, 1);
  assert.deepEqual(saved.chosenSchools, ['Wharton']);
  assert.deepEqual(saved.scores, { overall: 60 });
  // The older tab now shows it all, and saving again changes nothing.
  assert.deepEqual(b.state.chat, saved.chat);
  assert.deepEqual(b.state.chosenSchools, ['Wharton']);
  await b.save();
  assert.deepEqual((await getUserData(me.user.id)).chat, saved.chat);
});

test('a tab left open across "New session" cannot write the old one back', async (t) => {
  const me = await person(t, { ...start(), scores: { overall: 50 }, essays: { A: { text: 'old' } } });
  // A paid account's "New session" empties everything.
  await updateManagedUser(me.user.id, { plan: 'ai' });
  const old = await openTab(me);
  const fresh = await openTab(me);
  assert.equal(await fresh.saver.reset('t', { sessionId: 's2' }), 'saved');

  assert.equal(await old.save({ essays: { A: { text: 'edited in old tab' } } }), 'stale');
  assert.equal(old.stale(), true);
  const saved = await getUserData(me.user.id);
  assert.equal(saved.sessionId, 's2');
  assert.equal(saved.scores, undefined);
  assert.equal(saved.essays, undefined);
});

test("a consultant's edit survives an older candidate tab that changes the same field", async (t) => {
  const me = await person(t, { ...start(), narrativeText: 'candidate draft', scores: { overall: 50 } });
  const tab = await openTab(me);
  await setUserData(me.user.id, markStaffEdit({
    ...(await getUserData(me.user.id)), narrativeText: 'consultant version', scores: { overall: 80 },
  }, ['narrativeText', 'scores']));
  await tab.save({ narrativeText: 'candidate again', scores: { overall: 51 } });

  const saved = await getUserData(me.user.id);
  assert.equal(saved.narrativeText, 'consultant version');
  assert.deepEqual(saved.scores, { overall: 80 });
  assert.equal(tab.answers.at(-1).staffUpdates.narrativeText, 'consultant version');
});

test('translated text is not translated again or reverted by a later unrelated save', async (t) => {
  const me = await person(t, start());
  const tab = await openTab(me);
  const original = 'Quiero liderar equipos';
  // Stand in for the translator: the server holds English and remembers its source.
  const { createHash } = await import('node:crypto');
  const source = createHash('sha256').update(original).digest('hex').slice(0, 32);
  await setUserData(me.user.id, {
    ...start(),
    essays: { A: { question: '', text: 'I want to lead teams' } },
    translationSources: { 'essays.A.text': source },
  });
  tab.saver.setBase({ ...start(), essays: { A: { question: '', text: original } } });
  tab.state = { ...start(), essays: { A: { question: '', text: original } } };

  await tab.save({ chosenSchools: ['X'] });
  let saved = await getUserData(me.user.id);
  assert.equal(saved.essays.A.text, 'I want to lead teams');
  assert.equal(saved.translationSources['essays.A.text'], source);

  // Sending the same original again reuses the stored translation.
  const reply = await call({ method: 'POST', headers: me.headers, body: { partial: true, sessionId: 's1', data: { essays: { A: { question: '', text: original } } } } });
  assert.equal(reply.code, 200);
  saved = await getUserData(me.user.id);
  assert.equal(saved.essays.A.text, 'I want to lead teams');
});

test('a tab opened before the update still saves as it did', async (t) => {
  const me = await person(t, { ...start(), stateVersion: 3, chatVersion: 2 });
  const reply = await call({ method: 'POST', headers: me.headers, body: { data: { sessionId: 's1', chat: [say('user', 'only this')] } } });
  assert.equal(reply.code, 200);
  const saved = await getUserData(me.user.id);
  assert.equal(saved.chat.length, 1);
  assert.equal(saved.scores, undefined);
  assert.equal(saved.stateVersion, 4);
  assert.equal(saved.chatVersion, 3);
});

test('repeated messages are counted when two chats are combined', () => {
  const yes = say('user', 'yes');
  assert.deepEqual(mergeChat([yes], [yes, yes]), [yes, yes]);
  assert.deepEqual(mergeChat([yes, yes], [yes]), [yes, yes]);
});

test('only a refused login signs the candidate out', () => {
  const app = readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
  const load = app.slice(app.indexOf("fetch('/api/session', { headers", app.indexOf('Hydrate the candidate')), app.indexOf('// First-time candidates must confirm'));
  assert.match(load, /if \(res\.status === 401 \|\| res\.status === 403\) \{[\s\S]{0,120}setAuth\(null\)/);
  assert.match(load, /catch \(error\) \{[\s\S]{0,90}if \(!cancelled\) setLoadFailed\(true\);/);
  assert.equal(load.match(/setAuth\(null\)/g).length, 1);
});
