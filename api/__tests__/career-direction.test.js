import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';
import { analysisSummary } from '../../lib/analysis-summary.js';
import { goalState } from '../../lib/goal.js';
import { nextStep } from '../../lib/next-step.js';

// Stand-in AI: it says what the test tells it to.
let said = 'What concrete impact do you want in 5-10 years?';
const ai = createServer((req, res) => {
  req.resume();
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: said }] }));
});
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisorHandler } = await import('../advisor.js');

const cv = `Here is my CV/background:
Test Candidate
EXPERIENCE
Analyst, Northwind Payments, 2019 - present. Led a team of 3 and cut reporting time by 40%.
EDUCATION
BSc Economics, University of Leeds, 2019.`;
const profile = { category: 'Personal Development', degree: 'Personal Development', firstVisit: true };

test('a CV ends in a result for someone exploring, with no schools and no model question', async (t) => {
  const user = await createManagedUser({ name: 'Career Person', email: `career-${Date.now()}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, { profile });
  let body;
  const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
  await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {},
    body: { message: cv, messages: [{ role: 'user', text: cv }], profile, candidateState: { profile }, profileSources: { pastedText: cv } } }, res);
  const saved = await getUserData(user.id);
  assert.ok(analysisSummary({ scores: saved.scores, profile: saved.profile, cvText: cv, chat: [] }), body.message);
  assert.match(body.message, /analysis is ready/i);
  assert.doesNotMatch(body.message, /school|\?/i);
});

test('the goal and the next step suit someone exploring', () => {
  const saved = { profile, scores: { professional: 70, overall: 70 }, cvText: cv };
  const goal = goalState(saved);
  assert.equal(goal.title, 'Goal: find your career direction');
  assert.ok(!goal.steps.some(step => /school|essay|apply/i.test(step.label)), goal.steps.map(step => step.label).join());
  assert.equal(nextStep({ ...saved, plan: 'free' }).id, 'request');
  const paid = nextStep({ ...saved, plan: 'ai' });
  assert.equal(paid.id, 'explore');
  assert.ok(paid.message);
});

test('a model that writes scores itself does not add a school question', async (t) => {
  said = '<PROFILE>{"category":"Graduate","degree":"MBA"}</PROFILE><SCORES>{"professional":76,"leadership":70}</SCORES>Your analysis is ready. Do you want me to recommend a school portfolio, or do you already have specific schools? → Recommend my portfolio | I have schools in mind';
  const user = await createManagedUser({ name: 'Career Person', email: `career2-${Date.now()}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, { profile });
  let body;
  const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
  await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {},
    body: { message: cv, messages: [{ role: 'user', text: cv }], profile, candidateState: { profile }, profileSources: { pastedText: cv } } }, res);
  const shown = body.raw.replace(/<([A-Z_]+)>[\s\S]*?<\/\1>/g, '');
  assert.doesNotMatch(shown, /school/i, shown);
});
