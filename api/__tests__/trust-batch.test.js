// Covers who may use the AI and paid features, signing out old sessions,
// consultant edits, and claims the product must not make.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import chat from '../chat.js';
import advisor from '../advisor.js';
import orchestrate from '../agents/orchestrate.js';
import rewrite from '../rewrite.js';
import parseFile from '../parse-file.js';
import help from '../help.js';
import summarize from '../summarize.js';
import simulation from '../test-simulation.js';
import undergrad from '../undergrad.js';
import greeting from '../greeting.js';
import sendLiveChat from '../chat/send.js';
import members from '../community-members.js';
import session from '../session.js';
import adminSession from '../admin-session.js';
import adminUserAction from '../admin-user-action.js';
import changePassword from '../change-password.js';
import {
  createManagedUser, createSessionToken, deleteUser, getUserData, getUserIdByToken, setUserData, updateManagedUser,
} from '../../lib/db.js';
import { getStore } from '../../lib/store.js';
import { recordUsage } from '../../lib/usage.js';
import { requireAiAccess } from '../../lib/ai-access.js';
import { createSessionSaver } from '../../src/lib/sessionSaver.js';

let counter = 0;

async function call(handler, req) {
  let code = 200;
  let body;
  const res = {
    setHeader() {},
    status(value) { code = value; return this; },
    json(value) { body = value; return this; },
    end() { return this; },
  };
  await handler({ headers: {}, query: {}, url: '/', body: {}, ...req }, res);
  return { code, body };
}

async function person(t, options = {}, data = null) {
  counter += 1;
  const user = await createManagedUser({
    name: 'Test Person', email: `trust-${Date.now()}-${counter}@example.test`, password: 'password123', allowUnassigned: true, ...options,
  });
  t.after(() => deleteUser(user.id));
  if (data) await setUserData(user.id, data);
  const token = await createSessionToken(user.id);
  return { id: user.id, token, headers: { authorization: `Bearer ${token}` } };
}

const say = (text) => ({ message: text, messages: [{ role: 'user', text }] });
const analysed = { profile: { category: 'Graduate' }, scores: { overall: 71 }, programs: Array.from({ length: 12 }, (_, i) => ({ name: `School ${i}` })) };
const save = (who, data) => call(session, { method: 'POST', headers: who.headers, body: { data } });

test('no AI endpoint answers someone who is not signed in', async () => {
  const body = { ...say('hello'), chat: [], text: 'essay', testType: 'sat', base64: 'AA==', mediaType: 'application/pdf', action: 'turn' };
  for (const [name, handler] of Object.entries({ chat, advisor, orchestrate, rewrite, parseFile, help, summarize, simulation, undergrad })) {
    assert.equal((await call(handler, { method: 'POST', body })).code, 401, name);
  }
  assert.equal((await call(greeting, { method: 'GET' })).code, 401);
});

test('the server refuses paid features on a plan that does not include them', async (t) => {
  const free = await person(t);
  const ai = await person(t, { plan: 'ai' });
  assert.equal((await call(rewrite, { method: 'POST', headers: free.headers, body: { text: 'essay' } })).code, 403);
  assert.equal((await call(simulation, { method: 'POST', headers: free.headers, body: { testType: 'sat' } })).code, 403);
  assert.equal((await call(members, { method: 'GET', headers: free.headers })).code, 403);
  assert.equal((await call(members, { method: 'GET', headers: ai.headers })).code, 200);
  const message = (who) => call(sendLiveChat, { method: 'POST', headers: who.headers, body: { candidateId: who.id, text: 'hi' } });
  assert.equal((await message(ai)).code, 403);
  await updateManagedUser(ai.id, { plan: 'ai_strategy', consultantId: 'someone' });
  assert.equal((await message(ai)).code, 200);
});

test('a free account gets no more AI turns after its analysis, even after starting a new session', async (t) => {
  const who = await person(t, {}, { sessionId: 'one', ...analysed });
  const ask = (handler, text) => call(handler, { method: 'POST', headers: who.headers, body: say(text) });
  for (const handler of [chat, advisor]) assert.match((await ask(handler, 'more advice')).body.raw, /free analysis is complete/);
  assert.match((await ask(orchestrate, 'more advice')).body.text, /free analysis is complete/);
  assert.equal((await ask(chat, '__idle_checkin__')).body.raw, '');

  await save(who, { sessionId: 'two' });
  // The used analysis stays with the account.
  assert.ok((await getUserData(who.id)).scores);
  assert.match((await ask(chat, 'start again')).body.raw, /free analysis is complete/);
});

test('free accounts keep their trial and first school list; paid accounts are not limited', async (t) => {
  const allowed = async (who, text) => !!(await requireAiAccess({ headers: who.headers }, { setHeader() {}, status() { return this; }, json() {} }, { name: 'chat', chat: text }));
  const fresh = await person(t, {}, { profile: { category: 'Graduate' } });
  assert.equal(await allowed(fresh, 'hello'), true);
  const scored = await person(t, {}, { ...analysed, programs: null });
  assert.equal(await allowed(scored, 'continue'), true);
  assert.equal(await allowed(scored, 'write my essay'), false);
  assert.equal(await allowed(await person(t, { plan: 'ai' }, analysed), 'write my essay'), true);
});

test('the daily spend limit covers every AI feature', async (t) => {
  const who = await person(t, { plan: 'ai' });
  await recordUsage({ userId: who.id, feature: 'test', model: 'claude-haiku-4-5-20251001', inputTokens: 50_000_000, outputTokens: 0 });
  assert.equal((await call(rewrite, { method: 'POST', headers: who.headers, body: { text: 'essay' } })).code, 429);
  assert.match((await call(orchestrate, { method: 'POST', headers: who.headers, body: say('hello') })).body.text, /usage limit/);
});

test('a consultant cannot run the AI on, or summarise, a candidate who is not theirs', async (t) => {
  const consultant = await person(t, { role: 'consultant' });
  const candidate = await person(t);
  assert.equal((await call(orchestrate, { method: 'POST', headers: consultant.headers, body: { ...say('hi'), candidateId: candidate.id } })).code, 403);
  assert.equal((await call(summarize, { method: 'POST', headers: consultant.headers, body: { chat: [], candidateId: candidate.id } })).code, 403);
  assert.equal((await call(summarize, { method: 'POST', headers: candidate.headers, body: { chat: [] } })).code, 401);
});

test('changing a password signs out other devices but not this one', async (t) => {
  const who = await person(t);
  const other = await createSessionToken(who.id);
  const { code } = await call(changePassword, { method: 'POST', headers: who.headers, body: { currentPassword: 'password123', newPassword: 'password456' } });
  assert.equal(code, 200);
  assert.equal(await getUserIdByToken(other), null);
  assert.equal(await getUserIdByToken(who.token), who.id);
});

test('an admin reset or suspension signs the account out', async (t) => {
  const admin = await person(t, { role: 'admin' });
  const act = (body) => call(adminUserAction, { method: 'POST', headers: admin.headers, body });
  const who = await person(t);
  await act({ userId: who.id, action: 'resetPassword', password: 'password789' });
  assert.equal(await getUserIdByToken(who.token), null);

  const again = await createSessionToken(who.id);
  await act({ userId: who.id, action: 'suspend' });
  await act({ userId: who.id, action: 'unsuspend' });
  assert.equal(await getUserIdByToken(again), null, 'old sessions stay closed after reinstating');

  // Accounts suspended before this change may still have an open session.
  const old = await createSessionToken(who.id);
  await getStore().set(`user:${who.id}`, { ...(await getStore().get(`user:${who.id}`)), suspended: true });
  assert.equal(await getUserIdByToken(old), null);
});

test('a consultant edit survives the candidate\'s open tab, and later candidate changes still save', async (t) => {
  const consultant = await person(t, { role: 'consultant' });
  const who = await person(t, { consultantId: consultant.id }, { sessionId: 's', profile: { category: 'Graduate' }, scores: { overall: 60, academic: 50 }, override: 60 });
  const tab = { ...(await getUserData(who.id)) };

  // The consultant's screen holds older scores; only the overall score is theirs.
  await call(adminSession, { method: 'POST', headers: consultant.headers, body: { userId: who.id, patch: { override: 80, scores: { overall: 80, academic: 1 } } } });
  await call(adminUserAction, { method: 'POST', headers: consultant.headers, body: { userId: who.id, action: 'set_ai_instruction', aiInstruction: 'Focus on Europe' } });

  const { body } = await save(who, { ...tab, cvText: '' });
  let stored = await getUserData(who.id);
  assert.equal(stored.override, 80);
  assert.deepEqual(stored.scores, { overall: 80, academic: 50 });
  assert.equal(stored.profile.consultantNotes.aiInstruction, 'Focus on Europe');
  assert.equal(body.staffUpdates.override, 80);

  // The tab has now seen those edits, so its own newer values are accepted.
  await save(who, { ...tab, profile: stored.profile, scores: { overall: 85 }, override: 85, staffEdits: body.staffEdits });
  stored = await getUserData(who.id);
  assert.equal(stored.override, 85);
  assert.equal(stored.profile.consultantNotes.aiInstruction, 'Focus on Europe');
});

test('the browser hands staff changes from a save back to the page', async () => {
  const seen = [];
  const saver = createSessionSaver({
    fetchImpl: async () => ({ ok: true, json: async () => ({ ok: true, staffUpdates: { override: 80 } }) }),
    onSaved: (body, token) => seen.push([body.staffUpdates.override, token]),
  });
  saver.schedule('token', { override: 70 });
  assert.equal(await saver.flush(), 'saved');
  assert.deepEqual(seen, [[80, 'token']]);
});

test('unproven or untrue claims are not in the product', () => {
  const read = (path) => fs.readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');
  assert.match(read('data/editorialContent.js'), /SHOW_SUCCESS_CLAIMS = false/);
  for (const file of ['Advisor', 'AdvisorConversational', 'AdvisorChatFirst']) assert.doesNotMatch(read(`components/candidate/${file}.jsx`), /end-to-end encrypted/i);
  assert.doesNotMatch(read('components/admin/AdminPortal.jsx'), /18\.4K|\$26\.3K|\.length \|\| \d/);
});

test('Talk to Human goes through the plan lock on the undergraduate dashboard', () => {
  const read = (file) => fs.readFileSync(new URL(`../../src/components/candidate/${file}.jsx`, import.meta.url), 'utf8');
  assert.match(read('CandidatePortal'), /<Dashboard [^>]*onTalkToHuman=\{\(\) => handleNavClick\('chat'\)\}/);
  assert.match(read('Dashboard'), /function UndergradJourneyDashboard\(\{[^}]*onTalkToHuman[^}]*\}\)/);
  assert.match(read('Dashboard'), /<UndergradJourneyDashboard onTalkToHuman=\{onTalkToHuman\}/);
});
