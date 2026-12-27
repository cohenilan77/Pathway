import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';

// Stand-in translator: no request leaves the machine.
const ai = createServer((req, res) => {
  req.resume();
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'My draft' }] }));
});
await new Promise((resolve) => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: sessionHandler, translationsDone } = await import('../session.js');

test('a save stores what was typed, translates it after, and says so when it is sent again', async (t) => {
  const user = await createManagedUser({ name: 'Essay Writer', email: `writer-${Date.now()}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, { sessionId: 's1' });
  let body;
  const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
  const headers = { authorization: `Bearer ${await createSessionToken(user.id)}` };
  const save = () => sessionHandler({ method: 'POST', headers, query: {}, body: { partial: true, sessionId: 's1', data: { essays: { Wharton: { question: 'q', text: 'Mi borrador' } } } } }, res);
  await save();
  assert.equal(body.translated, undefined);
  await translationsDone();
  assert.equal((await getUserData(user.id)).essays.Wharton.text, 'My draft');
  await save();
  assert.deepEqual(body.translated, { Wharton: 'My draft' });
});
