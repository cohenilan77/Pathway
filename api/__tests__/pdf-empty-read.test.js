import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser } from '../../lib/db.js';

// Stand-in AI that answers with nothing.
const ai = createServer((req, res) => {
  req.resume();
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: {}, content: [] }));
});
await new Promise((resolve) => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: parseFile } = await import('../parse-file.js');

test('a PDF the model returns nothing for is a failed read, not an empty file', async (t) => {
  const user = await createManagedUser({ name: 'Pdf Person', email: `pdf-${Date.now()}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  let status = 200;
  let body;
  const res = { setHeader() {}, status(code) { status = code; return this; }, json(value) { body = value; return this; }, end() {} };
  await parseFile({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {}, body: { base64: Buffer.from('%PDF-1.4').toString('base64'), mediaType: 'application/pdf', fileName: 'cv.pdf' } }, res);
  assert.equal(status, 502);
  assert.equal(body.text, undefined);
});
