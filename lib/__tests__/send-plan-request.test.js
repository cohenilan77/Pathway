import test from 'node:test';
import assert from 'node:assert/strict';
import { sendPlanRequest } from '../send-plan-request.js';

const answer = (status, body) => async () => ({ ok: status < 400, status, json: async () => body });
const who = { token: 't', name: 'Test Candidate', email: 'test@example.test', program: 'MBA' };

test('it is sent only when the server says it stored the request', async () => {
  assert.equal(await sendPlanRequest(who, answer(200, { success: true, saved: true })), true);
  assert.equal(await sendPlanRequest(who, answer(200, { success: true, saved: true, emailed: false })), true);
  assert.equal(await sendPlanRequest(who, answer(200, { success: true, saved: false })), false);
  assert.equal(await sendPlanRequest(who, answer(500, { error: 'no' })), false);
  assert.equal(await sendPlanRequest(who, async () => { throw new Error('offline'); }), false);
});

test('it carries the account email and the plan, and gives up in time', async () => {
  let sent;
  await sendPlanRequest(who, async (url, options) => { sent = { url, ...options, body: JSON.parse(options.body) }; return { ok: true, json: async () => ({ saved: true }) }; });
  assert.equal(sent.url, '/api/contact');
  assert.equal(sent.body.email, 'test@example.test');
  assert.equal(sent.body.plan, 'ai');
  assert.equal(sent.headers.Authorization, 'Bearer t');
  const never = (url, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
  assert.equal(await sendPlanRequest(who, never, 20), false);
});
