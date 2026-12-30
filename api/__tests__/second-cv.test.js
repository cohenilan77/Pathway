import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';

const ai = createServer((req, res) => { req.resume(); res.statusCode = 529; res.end('{}'); });
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisorHandler } = await import('../advisor.js');

const cv = `Here is my CV/background:
Test Candidate
EXPERIENCE
Product Lead, Northwind Payments, 2022 - present. Led a team of 6 and grew monthly volume by 40%.
EDUCATION
BSc Economics, University of Leeds, 2019. GPA 3.6/4.0
GMAT 710
My goal after the MBA is product leadership in fintech. I want to study in the UK.`;
const programs = ['London Business School MBA', 'Cambridge Judge MBA', 'Oxford Said MBA', 'Imperial MBA', 'Warwick MBA'].map(name => ({ name, location: 'UK', tier: 'target' }));

for (const [what, chosen] of [['chosen schools', programs.slice(0, 3).map(p => p.name)], ['a school list', []]]) {
  test(`a second CV with ${what} does not ask about schools again`, async (t) => {
    const user = await createManagedUser({ name: 'Cv Person', email: `second-${Date.now()}-${chosen.length}@example.test`, password: 'password123', allowUnassigned: true });
    t.after(() => deleteUser(user.id));
    const profile = { category: 'Graduate', degree: 'MBA', firstVisit: true, applicationRound: 'Next autumn', postMbaGoal: 'Product leadership', targetRegion: 'UK' };
    await setUserData(user.id, { profile, programs, chosenSchools: chosen, scores: { professional: 70, overall: 70 }, chat: [{ role: 'user', text: cv }] });
    const send = async (message, messages) => {
      let body;
      const now = await getUserData(user.id);
      const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
      await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {},
        body: { message, messages, profile: now.profile, programs, chosenSchools: chosen, candidateState: { profile: now.profile, programs, chosenSchools: chosen, scores: { professional: 70, overall: 70 } }, profileSources: { pastedText: cv } } }, res);
      return body;
    };
    // The file names nobody who could recommend them, so that is asked first.
    const first = await send(cv, [{ role: 'user', text: cv }]);
    assert.match(first.message, /^I read your CV\. .*Who could recommend you\?/);
    const answer = 'A manager who knows my work well';
    const body = await send(answer, [{ role: 'user', text: cv }, { role: 'ai', text: first.message }, { role: 'user', text: answer }]);
    assert.doesNotMatch(body.message, /recommend schools|some in mind|\?/i);
    assert.match(body.message, /analysis is updated/i);
    const saved = await getUserData(user.id);
    assert.equal(saved.profile.recommenders, answer);
    assert.equal(saved.programs.length, 5);
    assert.deepEqual(saved.chosenSchools, chosen);
  });
}
