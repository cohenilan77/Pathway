import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createAnthropicClient } from '../anthropic-client.js';
import { inRequest, logged, requestIdOf, setLogSink } from '../ai-call.js';

// A local server stands in for the AI: the real SDK talks to it.
async function standIn(handle) {
  let requests = 0;
  const server = http.createServer((req, res) => { requests += 1; req.resume(); req.on('end', () => handle(res, requests)); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    client: createAnthropicClient({ apiKey: 'test', baseURL: `http://127.0.0.1:${server.address().port}` }),
    count: () => requests,
    close: () => { server.closeAllConnections(); server.close(); },
  };
}
const answer = (res, stop = 'end_turn') => {
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'm', content: [{ type: 'text', text: 'private words' }], stop_reason: stop, usage: {} }));
};
const ask = (client) => client.messages.create({ model: 'm', max_tokens: 10, messages: [{ role: 'user', content: 'private words' }] });
const lines = () => { const out = []; setLogSink((line) => out.push(line)); return out; };

test('an AI call logs a start and an end line with the request id and no text', async () => {
  const ai = await standIn((res) => answer(res));
  const out = lines();
  await inRequest({ route: 'advisor', id: 'abc12345', kind: 'cv', callMs: 1000 }, () => ask(ai.client));
  ai.close();
  const parsed = out.map((line) => JSON.parse(line.replace(/^\[ai-call\] /, '')));
  assert.deepEqual(parsed.map((p) => [p.phase, p.route, p.kind, p.id]), [['start', 'advisor', 'cv', 'abc12345'], ['end', 'advisor', 'cv', 'abc12345']]);
  assert.equal(parsed[1].outcome, 'ok');
  assert.ok(Number.isFinite(parsed[1].ms));
  assert.ok(!out.join('').includes('private'));
});

test('a silent AI is given up on once, at the time limit, without SDK retries', async () => {
  const ai = await standIn(() => {});
  const out = lines();
  const started = Date.now();
  await assert.rejects(inRequest({ route: 'advisor', callMs: 300 }, () => ask(ai.client)));
  assert.ok(Date.now() - started < 1500);
  assert.equal(ai.count(), 1);
  assert.match(out.at(-1), /"outcome":"timeout"/);
  ai.close();
});

test('a turn budget ends later calls at once', async () => {
  const ai = await standIn(() => {});
  const out = lines();
  const started = Date.now();
  await inRequest({ route: 'advisor', callMs: 5000, budgetMs: 300 }, async () => {
    await assert.rejects(ask(ai.client));
    await assert.rejects(ask(ai.client));
  });
  assert.ok(Date.now() - started < 1500);
  assert.equal(ai.count(), 1);
  assert.match(out.at(-1), /"outcome":"timeout"/);
  ai.close();
});

test('errors and cut-off replies are named', async () => {
  const ai = await standIn((res, n) => (n === 1 ? (res.statusCode = 529, res.end('{}')) : answer(res, 'max_tokens')));
  const out = lines();
  await assert.rejects(ask(ai.client));
  assert.match(out.at(-1), /"outcome":"529"/);
  assert.equal(ai.count(), 1);
  await ask(ai.client);
  assert.match(out.at(-1), /"outcome":"cut off"/);
  ai.close();
});

test('file reads are logged the same way, and only a safe request id is taken', async () => {
  const out = lines();
  await assert.rejects(inRequest({ route: 'parse-file', id: 'abc12345' }, () => logged('docx-read', async () => { throw Object.assign(new Error('private words'), { code: 'BAD' }); })));
  assert.match(out.at(-1), /"kind":"docx-read".*"outcome":"BAD"/);
  assert.ok(!out.join('').includes('private'));
  assert.equal(requestIdOf({ headers: { 'x-request-id': 'a1b2c3d4-0000' } }), 'a1b2c3d4-0000');
  assert.notEqual(requestIdOf({ headers: { 'x-request-id': 'me@example.test' } }), 'me@example.test');
});
