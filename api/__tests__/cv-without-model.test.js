import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';

// Stand-in AI that only fails: no request leaves the machine.
const ai = createServer((req, res) => { req.resume(); res.statusCode = 529; res.setHeader('content-type', 'application/json'); res.end('{"type":"error"}'); });
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisorHandler } = await import('../advisor.js');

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

async function send(t, message) {
  const user = await createManagedUser({ name: 'Cv Person', email: `cv-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  const profile = { category: 'Graduate', degree: 'MBA' };
  await setUserData(user.id, { profile });
  let status = 200;
  let body;
  const res = { setHeader() {}, status(code) { status = code; return this; }, json(value) { body = value; return this; } };
  await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {},
    body: { message, messages: [{ role: 'user', text: message }], profile, candidateState: { profile }, profileSources: { pastedText: message } } }, res);
  return { status, body, saved: await getUserData(user.id) };
}

test('a CV gets the computed result when every model call fails', async (t) => {
  const { status, body, saved } = await send(t, cv);
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.metadata.computedWithoutModel, true);
  assert.match(body.raw, /<SCORES>|\?/);
  assert.ok(saved.profile.candidateFacts);
});

test('an ordinary message that fails is still reported as failed', async (t) => {
  const { status } = await send(t, 'Which of my stories should I lead with?');
  assert.equal(status, 500);
});
