import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { appendMessage, countUnread, markAllRead, strategistUnread } from '../../lib/chat.js';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';

// Stand-in AI for this whole file: no request leaves the machine.
const ai = createServer((req, res) => {
  req.resume();
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Happy to help with your CV.' }] }));
});
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisorHandler, answerFirst } = await import('../advisor.js');

const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

test('a request made instead of answering saves nothing, scores nothing and repeats the question', async (t) => {
  const user = await createManagedUser({ name: 'Intake Person', email: `intake-${Date.now()}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  const profile = { category: 'Graduate', degree: 'MBA', postMbaGoal: 'Consulting', workYears: 6 };
  const question = 'Where do you want to study? → USA | UK | Europe | Open to anywhere';
  await setUserData(user.id, { profile });
  let body;
  const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
  const messages = [{ role: 'ai', text: question }, { role: 'user', text: 'Please help me with my CV' }];
  await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {}, body: { message: 'Please help me with my CV', messages, profile, candidateState: { profile } } }, res);

  const saved = await getUserData(user.id);
  assert.ok(!saved.profile?.destination);
  assert.ok(!saved.scores);
  assert.ok(String(body.message || body.raw).endsWith(question), JSON.stringify(body));
});

test('the reply before a question keeps drafts exactly and drops other data blocks', () => {
  const essay = '<ESSAY>{"school":"W","question":"Why MBA?","text":"Why now? Because I lead. What next? More."}</ESSAY>';
  const raw = `<SCORES>{"a":1}</SCORES>${essay}<INSIGHTS>[{"text":"Why?"}]</INSIGHTS>Strong opening. Want to refine it?`;
  const out = answerFirst(raw, 'Please look: why me?');
  assert.ok(out.startsWith(essay), out);
  assert.equal(out.slice(essay.length).trim(), 'Strong opening.');
});

test('advisor turns are unread for nobody; a strategist message is unread for the candidate', async () => {
  const id = `unread-${Date.now()}`;
  await appendMessage(id, { senderId: id, senderRole: 'candidate', channel: 'advisor', text: 'to the advisor' });
  await appendMessage(id, { senderId: 'ai', senderRole: 'ai', text: 'advisor reply' });
  assert.equal(await countUnread(id, 'consultant'), 0);
  assert.equal(await countUnread(id, 'candidate'), 0);
  await appendMessage(id, { senderId: 'c1', senderRole: 'consultant', text: 'Hello' });
  assert.equal((await strategistUnread(id)).count, 1);
  assert.equal(await countUnread(id, 'consultant'), 0);
  await markAllRead(id, 'candidate');
  assert.equal((await strategistUnread(id)).count, 0);
});

test('the school list starts only on a whole confirmation', () => {
  const source = read('App.jsx').match(/const LIST_YES = \/(.*)\/i;/)[1];
  const yes = new RegExp(source, 'i');
  for (const answer of ['yes', 'Yes.', 'ok', 'yes please', 'go ahead', 'do it', 'try again', 'retry']) assert.ok(yes.test(answer), answer);
  for (const answer of ['Yes, but not yet', 'Please help with my essay', 'ok what about my CV', 'sure, later']) assert.ok(!yes.test(answer), answer);
});

test('uploads are limited to the file types named to the candidate', () => {
  const app = read('App.jsx');
  assert.match(app, /if \(!\['pdf', 'docx', 'txt', 'rtf'\]\.includes\(ext\)\) \{\s*showToast\('Upload a PDF, Word or text file\.'\)/);
  assert.match(app, /accept="\.txt,\.rtf,\.pdf,\.docx"/);
});

test('"Clear" drops unsaved picks and never the saved target schools', () => {
  const analysis = read('components/candidate/Analysis.jsx');
  assert.match(analysis, /onClick=\{\(\) => setSelected\(saved\)\}/);
  assert.doesNotMatch(analysis, /setChosenSchools\(\[\]\)/);
  assert.match(analysis, /\{unsaved && \(/);
});
