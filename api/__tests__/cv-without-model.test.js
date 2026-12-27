import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';

// Stand-in AI: no request leaves the machine. It fails unless a test says otherwise.
let reply = null;
let calls = 0;
const ai = createServer((req, res) => {
  req.resume();
  calls += 1;
  res.setHeader('content-type', 'application/json');
  if (reply === null) { res.statusCode = 529; return res.end('{"type":"error"}'); }
  return res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: {}, content: reply ? [{ type: 'text', text: reply }] : [] }));
});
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

async function send(t, message, extra = {}) {
  const user = await createManagedUser({ name: 'Cv Person', email: `cv-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  const profile = { category: 'Graduate', degree: 'MBA' };
  await setUserData(user.id, { profile });
  let status = 200;
  let body;
  const res = { setHeader() {}, status(code) { status = code; return this; }, json(value) { body = value; return this; } };
  await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {},
    body: { message, messages: [{ role: 'user', text: message }], profile, candidateState: { profile }, profileSources: { pastedText: message }, ...extra } }, res);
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

for (const [name, text] of [['empty text', ''], ['only tags', '<PROFILE>{}</PROFILE>'], ['no question', 'Thank you, I have read it.']]) {
  test(`a CV reply of ${name} still ends in the result or a question`, async (t) => {
    reply = text;
    for (const message of [cv, 'Here is my CV/background:\n' + 'Hello there. '.repeat(40)]) {
      const { status, body } = await send(t, message);
      assert.equal(status, 200, JSON.stringify(body));
      assert.ok(body.statePatch.scores || /<SCORES>|[?→]/.test(body.raw), body.raw);
    }
    reply = null;
  });
}

test('the notice is returned only when it passes the checks', async (t) => {
  const good = 'A school will see that you "grew monthly volume by 40%" while leading people. Your goal is clear, and choosing schools is what turns it into a plan.';
  reply = good;
  assert.equal((await send(t, cv, { action: 'cv_notice', cvText: cv })).body.notice, good);
  reply = 'Your chances are strong, since you "grew monthly volume by 40%".';
  assert.equal((await send(t, cv, { action: 'cv_notice', cvText: cv })).body.notice, '');
  reply = null;
  assert.equal((await send(t, cv, { action: 'cv_notice', cvText: cv })).body.notice, '');
});
