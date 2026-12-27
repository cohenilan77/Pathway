import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';

let said = '';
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
Test Student
EXPERIENCE
Intern, Northwind Payments, summer 2025. Ran the MBA recruiting event for 40 people.
EDUCATION
Hill High School, expected 2027. GPA 3.9/4.0. SAT 1480.`;

for (const [category, degree] of [['Undergraduate', 'Undergraduate'], ['Postgraduate / Doctoral', 'PhD'], ['Graduate', 'MSc Finance']]) {
  test(`the AI does not turn ${degree} into an MBA`, async (t) => {
    said = `<PROFILE>${JSON.stringify({ name: 'Test', category: 'Graduate', degree: 'MBA' })}</PROFILE>Thanks, I have read it.`;
    const user = await createManagedUser({ name: 'Type Person', email: `type-${Date.now()}-${degree.length}@example.test`, password: 'password123', allowUnassigned: true });
    t.after(() => deleteUser(user.id));
    const profile = { category, degree, firstVisit: true };
    await setUserData(user.id, { profile });
    let body;
    const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
    await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {},
      body: { message: cv, messages: [{ role: 'user', text: cv }], profile, candidateState: { profile }, profileSources: { pastedText: cv } } }, res);
    assert.doesNotMatch(body.raw, /"degree":"MBA"/);
    assert.notEqual(body.statePatch?.profile?.degree, 'MBA');
    const saved = (await getUserData(user.id)).profile;
    assert.deepEqual([saved.category, saved.degree], [category, degree]);
  });
}
