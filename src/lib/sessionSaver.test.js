import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionSaver } from './sessionSaver.js';

const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

function harness(statuses = [], options = {}) {
  const sent = [];
  const seen = [];
  const saver = createSessionSaver({
    delayMs: 1,
    retryMs: 10,
    // 'saving' only announces that something is waiting.
    onStatus: (status) => { if (status !== 'saving') seen.push(status); },
    fetchImpl: async (_url, init) => {
      sent.push({ token: init.headers.Authorization, data: JSON.parse(init.body).data.n, body: JSON.parse(init.body), init });
      await tick(options.latency || 0);
      const status = statuses.length ? statuses.shift() : 200;
      if (status === 'offline') throw new Error('offline');
      return { ok: status === 200, status };
    },
    ...options,
  });
  return { saver, sent, seen };
}

test('groups quick changes and sends only the latest', async () => {
  const { saver, sent } = harness();
  saver.schedule('a', { n: 1 }); saver.schedule('a', { n: 2 });
  assert.equal(await saver.flush(), 'saved');
  assert.deepEqual(sent.map((s) => s.data), [2]);
});

test('never has two saves in flight, so an older one cannot win', async () => {
  const { saver, sent } = harness([], { latency: 10 });
  saver.schedule('a', { n: 1 });
  const first = saver.flush();
  await tick(2);
  saver.schedule('a', { n: 2 });
  await tick(4);
  assert.deepEqual(sent.map((s) => s.data), [1]);
  await first;
  assert.deepEqual(sent.map((s) => s.data), [1, 2]);
});

test('reports a failure and retries until it is saved', async () => {
  const { saver, sent, seen } = harness(['offline', 500]);
  saver.schedule('a', { n: 1 });
  await tick(80);
  assert.deepEqual(seen, ['failed', 'failed', 'saved']);
  assert.deepEqual(sent.map((s) => s.data), [1, 1, 1]);
});

test('reports an ended login without retrying', async () => {
  const { saver, sent, seen } = harness([401]);
  saver.schedule('a', { n: 1 });
  await tick(40);
  assert.deepEqual(seen, ['signed-out']);
  assert.equal(sent.length, 1);
});

test('cancel drops waiting and failing saves but not later ones', async () => {
  const { saver, sent } = harness([500], { latency: 10 });
  saver.schedule('a', { n: 1 });
  saver.flush();
  await tick(2);
  saver.cancel();
  saver.schedule('b', { n: 2 });
  await tick(60);
  assert.deepEqual(sent.map((s) => [s.token, s.data]), [['Bearer a', 1], ['Bearer b', 2]]);
});

const json = (answer) => ({ ok: true, status: 200, json: async () => answer });

function recorder(answers = [], options = {}) {
  const bodies = [];
  const inits = [];
  const saver = createSessionSaver({
    delayMs: 1,
    retryMs: 10,
    fetchImpl: async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      inits.push(init);
      const answer = answers.shift() || { ok: true };
      if (answer === 'offline') throw new Error('offline');
      return json(answer);
    },
    ...options,
  });
  const save = async (data) => { saver.schedule('t', data); return saver.flush(); };
  return { saver, bodies, inits, save };
}

test('sends only what changed since the server last accepted a save', async () => {
  const { saver, bodies, save } = recorder();
  saver.setBase({ sessionId: 's', scores: { a: 1 }, profile: { name: 'N', degree: 'MBA' }, chosenSchools: ['X'], documents: [{ id: 'd1', text: 'one' }] });
  const loaded = { sessionId: 's', scores: { a: 1 }, profile: { degree: 'MBA', name: 'N' }, chosenSchools: ['X'], documents: [{ id: 'd1', text: 'one' }], tasks: null, essays: {} };

  assert.equal(await save(loaded), 'saved');
  assert.equal(bodies.length, 0, 'nothing changed, nothing sent');

  await save({ ...loaded, profile: { degree: 'MBA', name: 'M' }, chosenSchools: [], documents: [{ id: 'd2', text: 'two' }, { id: 'd1', text: 'one' }] });
  assert.equal(bodies[0].partial, true);
  assert.equal(bodies[0].sessionId, 's');
  assert.deepEqual(bodies[0].data, { profile: { name: 'M' }, chosenSchools: [], documents: [{ id: 'd2', text: 'two' }] });
});

test('a change counts as saved only once the server accepts it', async () => {
  const { saver, bodies, save } = recorder(['offline']);
  assert.equal(await save({ essayText: 'draft' }), 'failed');
  assert.equal(await save({ essayText: 'draft' }), 'saved');
  assert.deepEqual(bodies.map((b) => b.data), [{ essayText: 'draft' }, { essayText: 'draft' }]);
  await save({ essayText: 'draft' });
  assert.equal(bodies.length, 2);
  saver.cancel();
});

test('saves small bodies so they can outlive the page, and large ones normally', async () => {
  const { inits, save } = recorder();
  await save({ cvText: 'short' });
  await save({ cvText: 'x'.repeat(70_000) });
  assert.deepEqual(inits.map((i) => !!i.keepalive), [true, false]);
});

test('closing the page sends the waiting change without waiting for the save in flight', async () => {
  let release;
  const bodies = [];
  const saver = createSessionSaver({
    delayMs: 1,
    fetchImpl: async (_url, init) => {
      bodies.push(JSON.parse(init.body).data);
      if (bodies.length === 1) await new Promise((resolve) => { release = resolve; });
      return json({ ok: true });
    },
  });
  saver.schedule('t', { a: 1 });
  const first = saver.flush();
  saver.schedule('t', { a: 1, b: 2 });
  saver.flushOnExit();
  assert.deepEqual(bodies, [{ a: 1 }, { a: 1, b: 2 }]);
  release();
  await first;
});

test('a new session is retried until the server accepts it, before anything typed after it', async () => {
  const { saver, bodies } = recorder(['offline']);
  saver.setBase({ sessionId: 'old', chat: [1], scores: { a: 1 } });
  assert.equal(await saver.reset('t', { sessionId: 'new' }), 'failed');
  saver.schedule('t', { sessionId: 'new', chat: [2], scores: null });
  await saver.flush();
  assert.deepEqual(bodies.map((b) => [!!b.reset, b.data]), [
    [true, { sessionId: 'new' }],
    [true, { sessionId: 'new' }],
    [false, { chat: [2] }],
  ]);
});

test('a tab from a replaced session is told to reload', async () => {
  let stale = 0;
  const { save } = recorder([{ ok: true, stale: true }], { onStale: () => { stale += 1; } });
  assert.equal(await save({ essayText: 'old' }), 'stale');
  assert.equal(stale, 1);
});

test('a newer server copy is shown, but never over unsaved or just-sent work', () => {
  const saver = createSessionSaver();
  const chat = [{ role: 'user', text: 'cv' }];
  saver.setBase({ chat, essayText: 'mine' });
  const latest = { chat, scores: { overall: 70 }, essayText: 'translated', profile: { name: 'N' }, essays: { A: { text: 'a' }, B: { text: 'old' } }, stateVersion: 4, chatVersion: 2 };
  const local = { chat, scores: null, essayText: 'mine', profile: null, essays: { B: { text: 'typing' } } };
  const updates = saver.absorb(latest, local, { essayText: 'mine' });
  assert.deepEqual(updates.scores, { overall: 70 });
  assert.equal(updates.essayText, undefined);
  assert.deepEqual(updates.essays, { A: { text: 'a' }, B: { text: 'typing' } });
  assert.equal(updates.chat, undefined);
  assert.equal(saver.stateVersion(), 4);
});

const essay = (text) => ({ Wharton: { question: 'Why MBA?', text } });
const openEditor = () => {
  const { saver } = harness();
  saver.setBase({ essays: essay('Version one'), essaySchool: 'Wharton', essayText: 'Version one' });
  return saver;
};
const newer = { essays: essay('Version two'), stateVersion: 2 };

test('an untouched essay editor follows a newer copy of its essay', () => {
  const updates = openEditor().absorb(newer, { essays: essay('Version one'), essaySchool: 'Wharton', essayText: 'Version one' });
  assert.deepEqual(updates.editor, { text: 'Version two', question: 'Why MBA?' });
  assert.equal(updates.otherDraft, undefined);
});

test('typing is left in the editor and the newer copy is handed back to keep', () => {
  const updates = openEditor().absorb(newer, { essays: essay('Version one'), essaySchool: 'Wharton', essayText: 'Typed here' });
  assert.equal(updates.editor, undefined);
  assert.deepEqual(updates.otherDraft, { school: 'Wharton', text: 'Version two' });
});

test('an essay that did not change elsewhere leaves the editor alone', () => {
  const updates = openEditor().absorb({ essays: essay('Version one'), stateVersion: 2 }, { essays: essay('Version one'), essaySchool: 'Wharton', essayText: 'Typed here' });
  assert.equal(updates.editor, undefined);
  assert.equal(updates.otherDraft, undefined);
});

for (const [name, statuses] of [['once', [500]], ['twice', [500, 500]]]) {
  test(`"New session" during a save that fails is still sent (failing ${name})`, async () => {
    const { saver, sent, seen } = harness(statuses, { latency: 10 });
    saver.schedule('a', { n: 1 });
    saver.flush();
    await tick(2);
    saver.reset('a', { n: 2 });
    await tick(90);
    assert.equal(sent.at(-1).data, 2);
    assert.equal(seen.at(-1), 'saved');
    assert.equal(seen.includes('failed'), name === 'twice');
  });
}

test('a replaced tab is told which typed messages were never saved', async () => {
  const told = [];
  const saver = createSessionSaver({
    delayMs: 1,
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, stale: true }) }),
    onStale: (info) => told.push(info),
  });
  const chat = [{ role: 'user', text: 'yes' }, { role: 'ai', text: 'Tell me more.' }];
  saver.setBase({ chat });
  saver.schedule('a', { chat: [...chat, { role: 'ai', text: 'Welcome back.' }, { role: 'user', text: 'yes' }, { role: 'user', text: 'and this' }] });
  await saver.flush();
  assert.deepEqual(told, [{ unsent: 'yes\nand this' }]);
});

// The server stores essays in English; the writer's tab keeps their own words.
test('the English copy of your own essay is not taken for another tab\'s work', async () => {
  const spanish = { essays: essay('Mi borrador'), essaySchool: 'Wharton', essayText: 'Mi borrador' };
  const english = { essays: essay('My draft'), stateVersion: 3 };
  for (const answer of [{ ok: true, translated: { Wharton: 'My draft' } }, { ok: true, latest: english }]) {
    const saver = createSessionSaver({ delayMs: 1, fetchImpl: async () => ({ ok: true, status: 200, json: async () => answer }), onSaved: (body, _token, sent) => { if (body.latest) saver.absorb(body.latest, spanish, sent); } });
    saver.setBase({});
    saver.schedule('a', spanish);
    await saver.flush();
    const later = saver.absorb(english, { ...spanish, essayText: 'Mi borrador, con más' });
    assert.equal(later.otherDraft, undefined, JSON.stringify(answer));
    assert.equal(later.editor, undefined);
    // A real change made elsewhere is still noticed.
    const changed = saver.absorb({ essays: essay('Written elsewhere'), stateVersion: 4 }, { ...spanish, essayText: 'Mi borrador, con más' });
    assert.deepEqual(changed.otherDraft, { school: 'Wharton', text: 'Written elsewhere' });
  }
});

test('an unconfirmed "New session" is remembered until the server confirms it', async () => {
  const notes = []; const sent = []; const answers = [{ ok: false, status: 500 }, { ok: true, status: 200, json: async () => ({ ok: true }) }];
  const saver = createSessionSaver({ retryMs: 1e6, unfinished: note => notes.push(note), fetchImpl: async (_url, options) => { sent.push(JSON.parse(options.body)); return answers.shift(); } });
  saver.setBase({ sessionId: 'old' });
  await saver.reset('t', { sessionId: 'new' });
  assert.deepEqual(notes, [{ sessionId: 'new', replaces: 'old' }]);
  await saver.flush();
  assert.equal(notes.at(-1), null);
  assert.deepEqual(sent.map(body => [body.replaces, body.again]), [['old', false], ['old', true]]);
  saver.cancel?.();
});
