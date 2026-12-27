import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';
import { analysisSummary } from '../../lib/analysis-summary.js';
import { firstWorkQuestion, noCvStep, workField } from '../../lib/first-visit.js';

// Stand-in AI: it only counts, and it must never be reached on this path.
let calls = 0;
const ai = createServer((req, res) => { req.resume(); calls += 1; res.statusCode = 529; res.end('{}'); });
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisorHandler } = await import('../advisor.js');

const HOW_LONG = 'How long have you worked?';

test('no question is asked more than twice, and the last one ends', () => {
  const chat = [{ role: 'ai', text: firstWorkQuestion() }];
  const asked = {};
  let done = false;
  for (let turn = 0; turn < 12 && !done; turn += 1) {
    const question = chat.at(-1).text;
    asked[workField(question)] = (asked[workField(question)] || 0) + 1;
    const step = noCvStep('what?', chat);
    done = !!step.done;
    if (!done) chat.push({ role: 'user', text: 'what?' }, { role: 'ai', text: step.reply });
  }
  assert.ok(done);
  assert.deepEqual(asked, { currentRole: 2, workYears: 2, achievementsImpact: 2 });
});

test('an answer that is not understood is told what is needed, with choices', () => {
  const step = noCvStep('a while', [{ role: 'ai', text: `${HOW_LONG} → Under 2 years | 2 to 4 years` }]);
  assert.match(step.reply, /number of years/i);
  assert.match(step.reply, /→ .*5 to 7 years.*Not sure yet/);
});

test('a question the model put on this path is replaced by the next fixed one', () => {
  const step = noCvStep('Not sure yet', [{ role: 'ai', text: firstWorkQuestion() }, { role: 'ai', text: 'What concrete impact do you want in 5-10 years?' }]);
  assert.equal(workField(step.reply), 'workYears');
});

async function person(t, plan) {
  const user = await createManagedUser({ name: 'No Cv', email: `nocv-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true, ...(plan ? { plan } : {}) });
  t.after(() => deleteUser(user.id));
  const chat = [{ role: 'ai', text: firstWorkQuestion() }];
  let profile = { category: 'Graduate', degree: 'MBA', firstVisit: true, noCv: true };
  await setUserData(user.id, { profile, chat });
  const token = await createSessionToken(user.id);
  return async (message) => {
    let body;
    const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
    chat.push({ role: 'user', text: message });
    await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${token}` }, query: {}, body: { message, messages: chat, profile, candidateState: { profile } } }, res);
    chat.push({ role: 'ai', text: body.message || body.raw });
    profile = { ...profile, ...body.statePatch?.profile };
    return { body, saved: await getUserData(user.id) };
  };
}

for (const answers of [['Accountant', 'six years', 'about six'], ['Not sure yet', 'Not sure yet', 'Not sure yet'], ['Accountant', 'ages', 'ages', 'why?', 'no']]) {
  test(`without a CV, "${answers.join(', ')}" ends in a result with no AI call`, async (t) => {
    const say = await person(t);
    calls = 0;
    let turn;
    for (const answer of answers) {
      turn = await say(answer);
      if (turn.saved.scores && Object.keys(turn.saved.scores).length) break;
    }
    assert.equal(calls, 0);
    const summary = analysisSummary({ scores: turn.saved.scores, profile: turn.saved.profile, chat: turn.saved.chat });
    assert.ok(summary, 'there is a result to show');
    assert.ok(summary.weak.length, 'it says what is missing');
    assert.match(turn.body.message, /recommend schools/i);
  });
}
