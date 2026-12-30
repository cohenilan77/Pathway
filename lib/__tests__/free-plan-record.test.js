import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData, updateManagedUser } from '../db.js';
import { getStore } from '../store.js';
import { FREE_LISTS, FREE_TURNS, countFreeTurn, freeTrialBlock, noteFreeResult } from '../plans.js';

const LIST = 'Recommend my portfolio';
const scores = { academic: 70, overall: 70 };
const programs = [{ name: 'School 1' }];
const graduate = { profile: { category: 'Graduate' } };
const undergraduate = { profile: { category: 'Undergraduate' } };
const result = (patch) => ({ agent: 'AdvisorAgent', raw: 'Here it is.', statePatch: patch });

async function person(t, data = {}, plan) {
  let user = await createManagedUser({ name: 'Free Person', email: `free-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  if (plan) user = await updateManagedUser(user.id, { plan });
  await setUserData(user.id, data);
  return user;
}

test('a result counts as the free analysis', async (t) => {
  const user = await person(t, graduate);
  assert.equal(await freeTrialBlock(user, 'Hello'), null);
  await noteFreeResult(user, graduate, result({ scores }));
  assert.ok(await freeTrialBlock(user, 'Hello'));
  const inText = await person(t, graduate);
  await noteFreeResult(inText, graduate, { raw: 'Done <SCORES>{"overall":70}</SCORES>' });
  assert.ok(await freeTrialBlock(inText, 'Hello'));
});

test('a turn without a result, and an early undergraduate score, end nothing', async (t) => {
  const user = await person(t, graduate);
  await noteFreeResult(user, graduate, result({ profile: graduate.profile, scores: {} }));
  assert.equal(await freeTrialBlock(user, 'Hello'), null);
  const student = await person(t, undergraduate);
  await noteFreeResult(student, undergraduate, result({ scores }));
  assert.equal(await freeTrialBlock(student, 'Hello'), null);
});

test('the first school list stays free, and lists stop after a few', async (t) => {
  const user = await person(t, { ...graduate, scores });
  await noteFreeResult(user, { message: 'Hello' }, result({ programs }));
  for (let made = 0; made < FREE_LISTS; made += 1) {
    assert.equal(await freeTrialBlock(user, LIST), null, `list ${made + 1}`);
    await noteFreeResult(user, { message: LIST }, result({ scores, programs }));
  }
  assert.ok(await freeTrialBlock(user, LIST));
});

test('free messages are counted on the server, for free accounts only', async (t) => {
  const student = await person(t, undergraduate);
  const paid = await person(t, undergraduate, 'ai');
  for (let sent = 0; sent < FREE_TURNS; sent += 1) {
    assert.equal(await freeTrialBlock(student, 'Hello'), null);
    await countFreeTurn(student);
    await countFreeTurn(paid);
  }
  assert.match(await freeTrialBlock(student, 'Hello'), /Choose a plan to keep going/);
  assert.equal(await freeTrialBlock(paid, 'Hello'), null);
  assert.equal(await getStore().get(`free-turns:${paid.id}`), null);
});

test('choosing a plan opens everything again', async (t) => {
  const user = await person(t, graduate);
  await noteFreeResult(user, graduate, result({ scores }));
  assert.equal(await freeTrialBlock(await updateManagedUser(user.id, { plan: 'ai' }), 'Hello'), null);
});

test('the advisor and chat endpoints note what they send', async (t) => {
  const ai = createServer((req, res) => {
    req.resume();
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'm', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Your result. <SCORES>{"academic":70,"overall":70}</SCORES>' }] }));
  });
  await new Promise((resolve) => ai.listen(0, '127.0.0.1', resolve));
  t.after(() => { ai.closeAllConnections(); ai.close(); });
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
  process.env.ANTHROPIC_API_KEY = 'test-placeholder';
  const { default: chat } = await import('../../api/chat.js');
  const { default: advisor } = await import('../../api/advisor.js');
  const post = async (handler, user, body) => {
    let out;
    const res = { setHeader() {}, status() { return this; }, json(value) { out = value; return this; } };
    await handler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {}, body }, res);
    return out;
  };
  const cv = 'Here is my CV/background:\nTest Candidate\nEXPERIENCE\nProduct Lead, Northwind Payments, 2022 - present. Led a team of 6 and grew monthly volume by 40%.\nAnalyst, Northwind Payments, 2019 - 2022.\nEDUCATION\nBSc Economics, University of Leeds, 2019. GPA 3.6/4.0\nGMAT 710\nLANGUAGES English, French\nMy goal after the MBA is product leadership in fintech. I want to study in the USA and apply in Round 1.';
  const direct = await person(t, graduate);
  const facts = { category: 'Graduate', degree: 'MBA', gpa: '3.6/4.0', testScore: 'GMAT 710', goals: 'Product leadership in fintech', geography: 'USA', targetRound: 'Round 1' };
  const ask = { messages: [{ role: 'user', text: cv }], profile: facts, profileSources: { pastedText: cv } };
  assert.match((await post(chat, direct, ask)).raw, /SCORES/);
  assert.equal(await getStore().get(`free-trial-used:${direct.id}`), true);
  assert.equal(await getStore().get(`free-turns:${direct.id}`), 1);
  assert.doesNotMatch((await post(chat, direct, ask)).raw, /SCORES/);

  // A turn in another conversation counts too.
  const other = await person(t, { ...graduate, sessionId: 's1' });
  const profile = { category: 'Graduate', degree: 'MBA', recommenders: 'A manager who knows my work well' };
  const answer = await post(advisor, other, { action: 'candidate_message', conversationId: 's2', message: cv, messages: [{ role: 'user', text: cv }], profile, candidateState: { profile }, profileSources: { pastedText: cv } });
  assert.ok(answer.statePatch.scores, answer.raw);
  assert.equal((await getUserData(other.id)).scores, undefined);
  assert.equal(await getStore().get(`free-trial-used:${other.id}`), true);
});
