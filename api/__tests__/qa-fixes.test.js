import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';

// Stand-in AI for this whole file: no request leaves the machine.
let aiText = 'Noted.';
const ai = createServer((req, res) => {
  req.resume();
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: aiText }] }));
});
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisorHandler } = await import('../advisor.js');
const { default: sessionHandler } = await import('../session.js');

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const WHERE = 'Where do you want to study? → USA | UK | Europe | Open to anywhere';

async function call(handler, user, body, method = 'POST') {
  let code = 200; let out;
  const res = { setHeader() {}, status(value) { code = value; return this; }, json(value) { out = value; return this; }, end() { return this; } };
  await handler({ method, headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {}, body }, res);
  return { code, body: out };
}

async function newUser(t, data, plan = 'free') {
  const user = await createManagedUser({ name: 'Check Person', email: `qa-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', plan, allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  if (data) await setUserData(user.id, data);
  return user;
}

const profile = { category: 'Graduate', degree: 'MBA', postMbaGoal: 'Product or tech', workYears: 6, gpa: 3.6, academic: 'GPA 3.6', currentRole: 'Product manager', leadershipEvidence: ['Led a team of 8'], achievementsImpact: ['Grew revenue 30%'], careerProgression: ['Analyst to manager'] };
const turn = (user, message) => {
  const messages = [{ role: 'ai', text: WHERE }, { role: 'user', text: message }];
  return call(advisorHandler, user, { message, messages, profile, candidateState: { profile } });
};

test('a goal correction is saved and the location is asked again', async (t) => {
  const user = await newUser(t, { profile });
  const { body } = await turn(user, 'Actually, I meant climate investing, not product');
  const saved = await getUserData(user.id);
  assert.equal(saved.profile.postMbaGoal, 'climate investing');
  assert.ok(!saved.profile.destination);
  assert.ok(!saved.scores);
  assert.ok(String(body.message || body.raw).endsWith(WHERE), JSON.stringify(body));
});

test('asking for schools as a question does the same as saying it', async (t) => {
  aiText = 'Here is some help.';
  const outcome = async (message) => {
    const user = await newUser(t, { profile });
    const { body } = await turn(user, message);
    return { reply: String(body.message || body.raw || body.error), scored: !!(await getUserData(user.id)).scores };
  };
  const said = await outcome('Recommend schools for me');
  const asked = await outcome('Can you recommend schools for me?');
  assert.deepEqual(asked, said);
  assert.ok(!asked.reply.includes('Where do you want to study?'), asked.reply);
});

test('a model reply never overwrites a saved or typed draft', async (t) => {
  const essay = (school, text) => `<ESSAY>${JSON.stringify({ school, question: 'Why?', text })}</ESSAY>Some feedback.`;
  const send = (user, message) => call(advisorHandler, user, { message, messages: [{ role: 'user', text: message }], profile, candidateState: { profile, scores: { overall: 70 } } });
  aiText = essay('Wharton', 'A different text.');
  const saved = await newUser(t, { profile, scores: { overall: 70 }, essays: { Wharton: { question: 'Why?', text: 'My own draft.' } } }, 'ai');
  await send(saved, 'What do you think?');
  assert.equal((await getUserData(saved.id)).essays.Wharton.text, 'My own draft.');
  aiText = essay('Wharton MBA', 'A different text.');
  const typed = await newUser(t, { profile, scores: { overall: 70 }, essayText: 'Typed but never saved.', essaySchool: '' }, 'ai');
  await send(typed, 'What do you think of this:\n\nTyped but never saved.');
  const after = await getUserData(typed.id);
  assert.equal(after.essayText, 'Typed but never saved.');
  assert.ok(!after.essays?.['Wharton MBA']);
});

test('where a suggested essay text goes', async () => {
  const { essayPlacement } = await import('../../lib/essay-drafts.js');
  const essay = { school: 'Wharton MBA', text: 'New text.' };
  const at = (state, message = '') => essayPlacement(essay, state, message).kind;
  assert.equal(at({ essayText: 'My draft.', essaySchool: '' }), 'suggestion');
  assert.equal(at({ essayText: 'My draft.', essaySchool: 'Wharton' }), 'suggestion');
  assert.equal(at({ essayText: 'My draft.', essaySchool: 'Booth' }, 'analyze:\nMy draft.'), 'suggestion');
  assert.equal(at({ essays: { 'Wharton MBA': { text: 'My draft.' } } }), 'suggestion');
  assert.equal(at({ essayText: 'New   text.', essaySchool: '' }), 'same');
  assert.equal(at({ essayText: 'A Booth draft.', essaySchool: 'Booth' }), 'new');
  assert.equal(at({}), 'new');
});

test('feedback is not told to rewrite the draft', () => {
  const prompt = read('api/chat.js');
  assert.doesNotMatch(prompt, /then rewrite\/strengthen it in the same response/);
  assert.match(prompt, /their draft exactly as they wrote it/);
});

test('a deleted essay is gone after a save and reload', async (t) => {
  const user = await newUser(t, { sessionId: 's1', essays: { Wharton: { question: 'q', text: 'one' }, Booth: { question: 'q', text: 'two' } } });
  const save = await call(sessionHandler, user, { partial: true, sessionId: 's1', data: { essays: { Wharton: null } } });
  assert.equal(save.code, 200);
  const loaded = await call(sessionHandler, user, undefined, 'GET');
  assert.deepEqual(Object.keys(loaded.body.data.essays), ['Booth']);
});

test('yes in several words starts the list, a refusal does not', () => {
  const yes = new RegExp(read('src/App.jsx').match(/const LIST_YES = \/(.*)\/i;/)[1], 'i');
  for (const answer of ['please', 'yes, go ahead', 'ok do it', 'yes please do', 'Yes.', 'sure, go for it']) assert.ok(yes.test(answer), answer);
  for (const answer of ['Yes, but not yet', 'please do not', 'ok but first my CV', 'yes and no', 'do not']) assert.ok(!yes.test(answer), answer);
});

test('Analyze and Rewrite are not limited to narrow screens', () => {
  const css = read('src/index.css');
  assert.doesNotMatch(css, /\.pw-sim-mobile-ai-actions,[^{}]*\{[^}]*display: none/);
});

test('undo keeps later typing, and an empty text file is reported', () => {
  const app = read('src/App.jsx');
  assert.match(app, /name: `Before undo - /);
  assert.match(app, /That file is empty, so nothing was added\./);
  assert.match(read('src/components/candidate/Documents.jsx'), /insightCount \? /);
});

test('an unclear reply offers choices once, then the question is left, and nothing is kept', async (t) => {
  aiText = '<PROFILE>{"destination":"Mars","postMbaGoal":"nah"}</PROFILE>No problem.';
  const bare = { ...profile, postMbaGoal: undefined };
  const user = await newUser(t, { profile: bare });
  const messages = [{ role: 'ai', text: WHERE }];
  const say = async (message) => {
    messages.push({ role: 'user', text: message });
    const { body } = await call(advisorHandler, user, { message, messages: [...messages], profile: bare, candidateState: { profile: bare } });
    const reply = String(body.message || body.raw || body.error);
    messages.push({ role: 'ai', text: reply });
    return reply;
  };
  const second = await say('Somewhere warm');
  assert.ok(second.endsWith('Where do you want to study? → USA | UK | Europe | Open to anywhere | Not sure yet'), second);
  const third = await say('nah');
  assert.ok(!third.includes('Where do you want to study?'), third);
  const saved = (await getUserData(user.id)).profile;
  assert.ok(!saved.destination && !saved.postMbaGoal && !saved.targetCountries?.length, JSON.stringify(saved));
});

test('a reply that names places without settling them is asked back with those places', async (t) => {
  aiText = 'Happy to help.';
  const user = await newUser(t, { profile });
  const { body } = await turn(user, "I can't decide between the US and Europe");
  const reply = String(body.message || body.raw);
  assert.ok(reply.endsWith('Just to check. Where do you want to study? → USA | Europe | Open to anywhere | Not sure yet'), reply);
  assert.ok(!(await getUserData(user.id)).profile.destination);
});
