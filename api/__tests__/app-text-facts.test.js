import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser } from '../../lib/db.js';
import { buildCandidateFacts } from '../../lib/candidate-facts.js';
import { normalizeProfileFacts } from '../../lib/profile-facts.js';

// The app's instructions to the advisor, as the app words them.
const INSTRUCTION = 'You are an admissions advisor guiding a student through their journey.\n\nNEXT FOCUS: The "Post-MBA goal clarity" dimension (target role after the MBA) has no score yet. Ask ONE direct, specific question to fill this gap before moving on. Other dimensions still needing a missing-data question or score confirmation (address these on later turns, one at a time): Why MBA / why now, Career goal.';
const APP = /admissions advisor|missing-data question|NEXT FOCUS|dimension/;
const FIELDS = ['whyMBA', 'whyNow', 'narrative', 'postMbaGoal', 'goalClarity'];

// Nothing leaves the machine.
const ai = createServer((req, res) => {
  req.on('data', () => {});
  req.on('end', () => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'What did you do there?' }] }));
  });
});
await new Promise((resolve) => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisor } = await import('../advisor.js');
const { default: chat } = await import('../chat.js');

const call = async (handler, userId, body) => {
  let reply; let code = 200;
  const res = { setHeader() {}, status(value) { code = value; return this; }, json(value) { reply = value; return this; }, end() { return this; } };
  await handler({ method: 'POST', query: {}, headers: { authorization: `Bearer ${await createSessionToken(userId)}` }, body }, res);
  assert.equal(code, 200, JSON.stringify(reply));
  return reply;
};

for (const [name, handler] of [['advisor', advisor], ['chat', chat]]) {
  test(`${name}: what the app wrote is not saved as a candidate fact`, async (t) => {
    const user = await createManagedUser({ name: 'Plain Person', email: `apptext-${name}-${Date.now()}@example.test`, password: 'password123', plan: 'ai', allowUnassigned: true });
    t.after(() => deleteUser(user.id));
    const profile = { category: 'Graduate', degree: 'MBA' };
    const reply = await call(handler, user.id, { message: 'Not sure yet', messages: [{ role: 'user', text: 'Not sure yet' }], profile, scores: {}, systemContext: INSTRUCTION, candidateState: { profile, systemContext: INSTRUCTION } });
    const saved = reply.statePatch?.profile || {};
    for (const field of FIELDS) {
      assert.doesNotMatch(String(saved[field] || ''), APP, field);
      assert.doesNotMatch(String(saved.candidateFacts?.[field] || ''), APP, field);
    }
  });
}

test('a saved copy of the app’s wording is ignored, and real answers are kept', () => {
  const stored = 'Other dimensions still needing a missing-data question or score confirmation (address these on later turns, one at a time): Why MBA / why now, Career goal.';
  const profile = { degree: 'MBA', whyMBA: stored, postMbaGoal: 'Consulting', candidateFacts: { goalClarity: stored, narrative: 'I want to lead a payments team after the degree.' } };
  const facts = buildCandidateFacts({ profile });
  assert.equal(facts.whyMBA ?? 'I want to lead a payments team after the degree.', 'I want to lead a payments team after the degree.');
  assert.notEqual(facts.goalClarity, stored);
  assert.equal(facts.postMbaGoal, 'Consulting');
  assert.doesNotMatch(JSON.stringify(normalizeProfileFacts(profile)), APP);
  // The stored record is not edited.
  assert.equal(profile.whyMBA, stored);
  // An answer that only mentions the same words is a real answer.
  const own = 'My other dimensions still needing work are finance and strategy.';
  assert.equal(buildCandidateFacts({ profile: { whyMBA: own } }).whyMBA, own);
});
