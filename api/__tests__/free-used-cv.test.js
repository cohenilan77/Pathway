import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData, setUserSuspended, updateManagedUser } from '../../lib/db.js';
import { getStore } from '../../lib/store.js';

// Stand-in AI that only counts: none of these paths may call it.
let calls = 0;
const ai = createServer((req, res) => {
  req.resume();
  calls += 1;
  res.statusCode = 529;
  res.setHeader('content-type', 'application/json');
  res.end('{"type":"error"}');
});
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisor } = await import('../advisor.js');
const { default: chat } = await import('../chat.js');
const { default: session } = await import('../session.js');

const cv = `Here is my CV/background:
Test Candidate
EXPERIENCE
Product Lead, Northwind Payments, 2022 - present. Led a team of 6 and grew monthly volume by 40%.
Analyst, Northwind Payments, 2019 - 2022.
EDUCATION
BSc Economics, University of Leeds, 2019. GPA 3.6/4.0
GMAT 710
LANGUAGES English, French
My goal after the MBA is product leadership in fintech. I want to study in the USA and apply in Round 1.`;
const profile = { category: 'Graduate', degree: 'MBA' };
const scores = { academic: 70, overall: 70 };
const programs = Array.from({ length: 10 }, (_, i) => ({ name: `School ${i}`, tier: 'Target', location: 'USA', program: 'MBA' }));

async function person(t, data) {
  const user = await createManagedUser({ name: 'Used Person', email: `used-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, data);
  return { user, token: await createSessionToken(user.id) };
}

async function post(handler, token, body) {
  let status = 200;
  let out;
  const res = { setHeader() {}, status(code) { status = code; return this; }, json(value) { out = value; return this; } };
  await handler({ method: 'POST', headers: { authorization: `Bearer ${token}` }, query: {}, body }, res);
  return { status, body: out };
}

const say = (token, message, extra = {}) => post(advisor, token, {
  action: 'candidate_message', message, messages: [{ role: 'user', text: message }], profile, candidateState: { profile }, profileSources: { pastedText: message }, ...extra,
});

test('a used free account gets the computed result for another CV, with no AI call', async (t) => {
  const { user, token } = await person(t, { profile, scores, programs });
  calls = 0;
  const { status, body } = await say(token, cv);
  assert.equal(status, 200, JSON.stringify(body));
  assert.notEqual(body.agent, 'AccessGate', body.raw);
  assert.ok(body.statePatch.scores || /[?→]/.test(body.raw), body.raw);
  assert.equal(body.statePatch.profile.computedOnly, true);
  assert.equal((await getUserData(user.id)).programs.length, 10);
  const note = await post(advisor, token, { action: 'cv_notice', cvText: cv });
  assert.equal(note.body.notice, '');
  assert.equal(calls, 0);
});

test('an account whose work was wiped gets its CV read, its answers taken and then the list', async (t) => {
  const { user, token } = await person(t, {});
  await getStore().set(`free-trial-used:${user.id}`, true);
  calls = 0;
  const first = await say(token, `Here is my CV/background:\n${'Operations lead at a logistics firm since 2020. '.repeat(8)}`);
  assert.notEqual(first.body.agent, 'AccessGate', first.body.raw);
  assert.match(first.body.raw, /\?/);
  let asked = first.body.raw;
  let messages = [{ role: 'ai', text: asked }];
  const answers = [[/job now/, 'Operations Manager at Northwind'], [/years/i, '4 to 7 years'], [/proudest|achiev|result/i, 'I led a team of 6 and cut delivery time by 30%'], [/after|goal/i, 'Consulting'], [/study|where/i, 'UK'], [/when|round/i, 'This round (January)'], [/degree|GPA|studied|education/i, 'BSc Economics, 3.6 GPA']];
  for (let turn = 0; turn < 10 && !(await getUserData(user.id)).scores; turn += 1) {
    const answer = answers.find(([about]) => about.test(asked.split('→')[0]))?.[1] || 'I’m not sure yet.';
    messages = [...messages, { role: 'user', text: answer }];
    const next = await say(token, answer, { messages, profile: (await getUserData(user.id)).profile });
    assert.notEqual(next.body.agent, 'AccessGate', `${asked} / ${answer} / ${next.body.raw}`);
    asked = next.body.raw;
    messages = [...messages, { role: 'ai', text: asked }];
  }
  assert.equal(calls, 0);
  assert.ok((await getUserData(user.id)).scores, asked);
  // The one free list is then allowed, as before.
  const { freeTrialBlock } = await import('../../lib/plans.js');
  assert.equal(await freeTrialBlock({ ...user }, 'Recommend my portfolio'), null);
});

test('typing to a wiped account does not claim that anything is saved', async (t) => {
  const { user, token } = await person(t, {});
  await getStore().set(`free-trial-used:${user.id}`, true);
  const { body } = await say(token, 'What can you do?');
  assert.equal(body.agent, 'AccessGate');
  assert.doesNotMatch(body.raw, /saved/i);
  assert.match(body.raw, /CV/);
});

test('the chat endpoint itself stays closed to a used free account', async (t) => {
  const { token } = await person(t, { profile, scores, programs });
  calls = 0;
  const { body } = await post(chat, token, { message: cv, messages: [{ role: 'user', text: cv }] });
  assert.match(body.raw, /free analysis/i);
  assert.equal(calls, 0);
});

test('New session on a used free account keeps the work and clears the chat', async (t) => {
  const kept = { sessionId: 's1', profile, scores, programs, chosenSchools: ['School 1'], cvText: 'My CV', essays: { 'School 1': { text: 'Draft' } }, chat: [{ role: 'user', text: 'old' }] };
  const { user, token } = await person(t, kept);
  const opening = [{ role: 'ai', channel: 'web', text: 'This is a new chat.' }];
  const { body } = await post(session, token, { reset: true, sessionId: 's2', data: { sessionId: 's2', chat: opening, programs: null, scores: null, cvText: '' } });
  assert.equal(body.ok, true);
  const saved = await getUserData(user.id);
  assert.equal(saved.sessionId, 's2');
  assert.deepEqual(saved.chat.map(m => m.text), ['This is a new chat.']);
  for (const field of ['scores', 'programs', 'chosenSchools', 'cvText', 'essays']) assert.ok(saved[field] && JSON.stringify(saved[field]) !== '{}', field);
  // A whole-session save from an old tab cannot empty it either.
  await post(session, token, { sessionId: 's3', data: { sessionId: 's3', chat: [] } });
  assert.equal((await getUserData(user.id)).programs.length, 10);
});

test('New session on a paid account deletes the work, as before', async (t) => {
  const { user, token } = await person(t, { sessionId: 's1', profile, scores, programs, cvText: 'My CV' });
  await updateManagedUser(user.id, { plan: 'ai' });
  await post(session, token, { reset: true, sessionId: 's2', data: { sessionId: 's2' } });
  const saved = await getUserData(user.id);
  assert.equal(saved.programs, undefined);
  assert.equal(saved.scores, undefined);
});

test('a suspended account is signed out, and the refusal says so in a form the screen can read', async (t) => {
  const { user, token } = await person(t, {});
  await setUserSuspended(user.id, true);
  const { status, body } = await say(token, cv);
  assert.equal(status, 401);
  assert.equal(body.refused, 'signed_out');
});

test('a used free account can correct a fact, and it is saved', async (t) => {
  const { user, token } = await person(t, { profile: { ...profile, teamSize: '8' }, scores, programs });
  calls = 0;
  const { body } = await say(token, 'Correct this: my team was 20', { profile: { ...profile, teamSize: '8' }, candidateState: { profile: { ...profile, teamSize: '8' } } });
  assert.match(body.raw, /^Updated: my team was 20\./);
  assert.match(String((await getUserData(user.id)).profile.teamSize), /20/);
  const unclear = await say(token, 'Correct this: it is wrong');
  assert.match(unclear.body.raw, /could not change/);
  assert.equal(calls, 0);
});
