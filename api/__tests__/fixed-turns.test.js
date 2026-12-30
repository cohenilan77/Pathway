// Through the advisor handler. No question here may reach a model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';
import { nextStep } from '../../lib/next-step.js';
import { goalState } from '../../lib/goal.js';
import { analysisSummary } from '../../lib/analysis-summary.js';

let calls = 0;
const ai = createServer((req, res) => { req.resume(); calls += 1; res.statusCode = 529; res.end('{}'); });
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: handler } = await import('../advisor.js');

async function person(t, data, plan = 'ai') {
  const user = await createManagedUser({ name: 'Fixed Turns', email: `fixed-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true, ...(plan ? { plan } : {}) });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, data);
  const token = await createSessionToken(user.id);
  const chat = [...(data.chat || [])];
  const state = { ...data };
  const say = async (message) => {
    let body;
    const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
    chat.push({ role: 'user', text: message });
    await handler({ method: 'POST', headers: { authorization: `Bearer ${token}` }, query: {}, body: { message, messages: chat, profile: state.profile, candidateState: state } }, res);
    const reply = body.message || body.raw;
    chat.push({ role: 'ai', text: reply });
    Object.assign(state, body.statePatch || {});
    return reply;
  };
  return { say, state, chat, ask: text => chat.push({ role: 'ai', text }), saved: () => getUserData(user.id) };
}

const scored = { scores: { overall: 55 }, cvText: 'cv' };

test('an app choice is never saved as a degree, and the degree is asked', async (t) => {
  for (const degree of ['Personal Development', 'Recommend my portfolio', 'Graduate']) {
    const p = await person(t, { ...scored, profile: { category: 'Graduate', degree } });
    assert.match(await p.say('Recommend my portfolio'), /Which degree are you targeting/);
    assert.match(await p.say('Recommend my portfolio'), /Which degree are you targeting/);
    assert.equal(p.state.profile.degree, degree);
    assert.equal(await p.say('LLM'), "Done, we'll work on your LLM.");
    assert.equal((await p.saved()).profile.degree, 'LLM');
  }
});

test('a change of degree at the first question is not saved as the goal', async (t) => {
  const p = await person(t, { cvText: 'cv', profile: { category: 'Graduate', degree: 'LLM' } });
  p.ask('What do you want to do right after the program? → Law firm | Academia');
  assert.match(await p.say('I want to do a PhD instead'), /^Done, we'll work on your PhD\./);
  const { profile } = await p.saved();
  assert.equal(profile.degree, 'PhD');
  assert.equal(profile.category, 'Postgraduate / Doctoral');
  assert.equal(profile.postMbaGoal, undefined);
});

test('a change after the result keeps the list and marks it out of date', async (t) => {
  for (const plan of ['ai', undefined]) {
    const p = await person(t, { ...scored, programs: [{ name: 'A' }], profile: { category: 'Graduate', degree: 'LLM' } }, plan);
    assert.equal(await p.say('I want to do an MBA instead'), "Done, we'll work on your MBA.");
    const saved = await p.saved();
    assert.equal(saved.profile.degree, 'MBA');
    assert.equal(saved.profile.listOutdated, true);
    assert.equal(saved.programs.length, 1);
  }
});

test('a direction is picked, tried and turned into a degree plan', async (t) => {
  const p = await person(t, { ...scored, profile: { category: 'Personal Development', degree: 'Personal Development', goalStep: 5, currentRole: 'Analyst' },
    chat: [{ role: 'user', text: 'Help me explore career directions' }, { role: 'ai', text: 'Two ideas for you. → Product design | Data work | Show me more' }] });
  assert.match(nextStep({ ...p.state, chat: p.chat, plan: 'ai' }).ask ?? '', /\? → Product design \| Data work$/);
  assert.match(await p.say('Product design'), /Try one small thing in Product design/);
  assert.equal((await p.saved()).profile.careerDirection, 'Product design');
  p.ask(nextStep({ ...p.state, chat: p.chat, plan: 'ai' }).ask);
  const chosen = await p.say('Yes, I liked it');
  assert.match(chosen, /^You chose Product design\./);
  assert.match(await p.say('Plan a degree for it'), /Which degree are you targeting/);
  assert.equal(await p.say('MSc'), "Done, we'll work on your MSc.");
  const { profile } = await p.saved();
  assert.deepEqual([profile.category, profile.degree, profile.postMbaGoal, profile.currentRole], ['Graduate', 'MSc', 'Product design', 'Analyst']);
  assert.match(goalState({ profile }).title, /^Goal: MSc/);
});

test('a typed first pick is saved and nothing else is asked', async (t) => {
  const p = await person(t, { ...scored, profile: { category: 'Personal Development' } });
  p.ask('Which direction do you want to try first?');
  assert.equal(await p.say('Teaching'), 'Good. Try one small thing in Teaching, then tell me how it went.');
});

test('a typed answer completes the lines about work', async (t) => {
  for (const degree of ['MBA', 'JD', 'PhD']) {
    const profile = { category: degree === 'PhD' ? 'Postgraduate / Doctoral' : 'Graduate', degree, noCv: true };
    const p = await person(t, { ...scored, cvText: '', profile, programs: [{ name: 'A' }], chosenSchools: ['A'], narrativeText: 'story' });
    const step = nextStep({ ...p.state, plan: 'ai' });
    assert.equal(step.title, 'Add a few lines about your work');
    assert.ok(step.ask && !step.cv);
    p.ask(step.ask);
    assert.equal(await p.say('I have worked as an analyst for three years.'), 'Thank you. I saved that.');
    assert.notEqual(nextStep({ ...p.state, plan: 'ai' }).title, 'Add a few lines about your work');
  }
});

test('a school reply is asked about and answered by code, for students too', async (t) => {
  for (const profile of [{ category: 'Graduate', degree: 'LLM' }, { category: 'Undergraduate', grade: 12 }]) {
    for (const answer of ['Interview', 'Offer', 'Waitlist', 'Rejected']) {
      const p = await person(t, { ...scored, profile });
      assert.equal(await p.say('A school replied.'), 'What did they say? → Interview | Offer | Waitlist | Rejected');
      assert.match(await p.say(answer), answer === 'Rejected' ? /^That is one school\./ : /\w/);
    }
  }
});

test('corrections replace the old words, or ask for them', async (t) => {
  for (const plan of ['ai', undefined]) {
    const p = await person(t, { ...scored, cvText: 'Led a team of 8', strategy: { admissionsProposition: 'At Northwind I led a team of 8.' },
      profile: { category: 'Graduate', degree: 'MBA', leadershipEvidence: 'Led a team of 8', currentRole: 'Analyst at Northwind' } }, plan);
    assert.equal(await p.say('Correct this: my team was 20'), 'Updated: my team was 20.');
    assert.equal(await p.say('Correct this: I work at Barclays, not Northwind'), 'Updated: I work at Barclays, not Northwind.');
    assert.equal(await p.say('Correct this: change 20 to 25'), 'Updated: change 20 to 25.');
    const saved = await p.saved();
    assert.equal(saved.strategy.admissionsProposition, 'At Barclays I led a team of 25.');
    assert.equal(saved.profile.currentRole, 'Analyst at Barclays');
    const card = JSON.stringify(analysisSummary({ scores: saved.scores, profile: saved.profile, cvText: 'Led a team of 8', chat: p.chat }));
    assert.doesNotMatch(card, /team of 8/);
    assert.match(await p.say('Correct this: Oxford, not Cambridge'), /Tell me the old words and the new words/);
  }
  assert.equal(calls, 0);
});

test('each school gets its own document before people and sending', () => {
  const state = { ...scored, plan: 'ai', profile: { category: 'Graduate', degree: 'LLM' }, narrative: 'x', programs: [{ name: 'A' }], chosenSchools: ['A', 'B'],
    planner: { 'date:B': '2027-01-05', 'date:A': '2027-03-01' }, essays: { B: { text: 'draft' } } };
  assert.equal(nextStep(state).title, 'Ask your referees for B');
  const sentB = { ...state, planner: { ...state.planner, 'recommenders:B': true, 'sent:B': true } };
  assert.equal(nextStep(sentB).title, 'Write your personal statement for A');
});

test('every reply to a school answer that offers a next step shows it as a button', async () => {
  const { fixedReply, REPLY_QUESTION } = await import('../../lib/fixed-turns.js');
  const { parseOptions } = await import('../../lib/advisor-turn.js');
  for (const category of ['Undergraduate', 'Graduate', 'Postgraduate / Doctoral']) {
    const { reply } = fixedReply('Interview', [{ role: 'ai', text: REPLY_QUESTION }], { profile: { category, degree: 'MBA' } });
    assert.deepEqual(parseOptions(reply)?.options, ['I’d like to do my mock interview']);
    assert.equal(parseOptions(reply).mainText, 'Good news. Practise it next.');
  }
});
