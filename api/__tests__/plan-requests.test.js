import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import contactHandler from '../contact.js';
import adminUsersHandler from '../admin-users.js';
import adminActionHandler from '../admin-user-action.js';
import { createManagedUser, createSessionToken, deleteUser, ROLES } from '../../lib/db.js';
import { listPlanRequests, openPlanRequest } from '../../lib/plan-requests.js';

function call(handler, req) {
  let code = 200;
  let body;
  const res = {
    setHeader() {},
    status(value) { code = value; return this; },
    json(value) { body = value; return this; },
    end() { return this; },
  };
  return handler({ headers: {}, query: {}, ...req }, res).then(() => ({ code, body }));
}

let ip = 0;
const send = (token, body) => call(contactHandler, {
  method: 'POST',
  headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'x-forwarded-for': `plan-test-${Date.now()}-${ip++}` },
  body: { name: 'Plan Asker', email: 'asker@example.test', ...body },
});

const person = (role, extra = {}) => createManagedUser({
  name: `${role} person`,
  email: `plan-${role}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
  password: 'test-password-1', role, allowUnassigned: true, ...extra,
});

const mine = async (userId) => (await listPlanRequests()).filter((r) => r.userId === userId);

test('a plan request is saved when the email cannot be sent, and the reply says so', async () => {
  const key = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  const user = await person(ROLES.candidate);
  try {
    const { code, body } = await send(await createSessionToken(user.id), { plan: 'ai', message: '<b>hi</b>' });
    assert.equal(code, 200);
    assert.deepEqual(body, { success: true, saved: true, emailed: false });
    const [saved] = await mine(user.id);
    assert.equal(saved.plan, 'ai');
    assert.equal(saved.status, 'new');
    assert.equal(saved.emailSent, false);
    assert.equal(saved.email, user.email);
    assert.equal(saved.message, '<b>hi</b>');
    assert.ok(saved.createdAt > 0);
  } finally {
    await deleteUser(user.id);
    if (key !== undefined) process.env.RESEND_API_KEY = key;
  }
  assert.equal((await mine(user.id)).length, 0, 'deleting the account removes its requests');
});

test('a sent email is recorded on the saved request', async () => {
  const key = process.env.RESEND_API_KEY;
  const realFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 're_test_placeholder';
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'email-1' }), { status: 200, headers: { 'content-type': 'application/json' } });
  const user = await person(ROLES.candidate);
  try {
    const { body } = await send(await createSessionToken(user.id), { plan: 'ai_strategy' });
    assert.deepEqual(body, { success: true, saved: true, emailed: true });
    assert.equal((await mine(user.id))[0].emailSent, true);
  } finally {
    globalThis.fetch = realFetch;
    if (key === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = key;
    await deleteUser(user.id);
  }
});

test('asking again for the same plan updates the open request instead of adding one', async () => {
  const key = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  const admin = await person(ROLES.admin);
  const user = await person(ROLES.candidate);
  try {
    const token = await createSessionToken(user.id);
    await send(token, { plan: 'ai', message: 'first' });
    await send(token, { plan: 'ai', message: 'second' });
    let rows = await mine(user.id);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].message, 'second');

    // Another plan, or asking again after staff closed it, is a new request.
    await send(token, { plan: 'ai_strategy' });
    assert.equal((await mine(user.id)).length, 2);
    const headers = { authorization: `Bearer ${await createSessionToken(admin.id)}` };
    await call(adminActionHandler, { method: 'POST', headers, body: { action: 'handle_plan_request', requestId: rows[0].id } });
    await send(token, { plan: 'ai' });
    rows = await mine(user.id);
    assert.equal(rows.length, 3);
  } finally {
    await deleteUser(user.id);
    await deleteUser(admin.id);
    if (key !== undefined) process.env.RESEND_API_KEY = key;
  }
});

test('general enquiries and signed-out senders are not stored and still report a failed email', async () => {
  const key = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  const user = await person(ROLES.candidate);
  try {
    const token = await createSessionToken(user.id);
    assert.equal((await send(token, {})).code, 500);
    assert.equal((await send(token, { plan: 'not-a-plan' })).code, 500);
    assert.equal((await send(null, { plan: 'ai' })).code, 500);
    assert.equal((await mine(user.id)).length, 0);
  } finally {
    await deleteUser(user.id);
    if (key !== undefined) process.env.RESEND_API_KEY = key;
  }
});

test('admins see and close requests; consultants see only their candidates and cannot close', async () => {
  const key = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  const admin = await person(ROLES.admin);
  const consultant = await person(ROLES.consultant);
  const assigned = await person(ROLES.candidate, { consultantId: consultant.id });
  const other = await person(ROLES.candidate);
  try {
    await send(await createSessionToken(assigned.id), { plan: 'ai' });
    await send(await createSessionToken(other.id), { plan: 'ai' });
    const auth = async (user) => ({ authorization: `Bearer ${await createSessionToken(user.id)}` });
    const list = async (user) => (await call(adminUsersHandler, { method: 'GET', headers: await auth(user) })).body.planRequests.map((r) => r.userId);

    const all = await list(admin);
    assert.ok(all.includes(assigned.id) && all.includes(other.id));
    assert.deepEqual(await list(consultant), [assigned.id]);

    const requestId = (await mine(assigned.id))[0].id;
    const act = async (user) => call(adminActionHandler, { method: 'POST', headers: await auth(user), body: { action: 'handle_plan_request', requestId } });
    assert.equal((await act(consultant)).code, 403);
    assert.equal((await act(admin)).code, 200);
    assert.equal((await mine(assigned.id))[0].status, 'handled');
  } finally {
    for (const user of [assigned, other, consultant, admin]) await deleteUser(user.id);
    if (key !== undefined) process.env.RESEND_API_KEY = key;
  }
});

test('the candidate and admin screens are wired to stored requests', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const modal = read('../../src/components/ContactModal.jsx');
  assert.match(modal, /Authorization: `Bearer \$\{token\}`/);
  assert.match(modal, /data\.saved && data\.emailed === false \? 'saved' : 'sent'/);
  assert.match(modal, /the email alerting them did not send/);
  assert.match(read('../../src/components/admin/AdminPortal.jsx'), /<PlanRequestsCard requests=\{planRequests\}/);
});

test('the candidate sees their own waiting request and no one else\'s', async () => {
  const [user, other] = [await person(ROLES.candidate), await person(ROLES.candidate)];
  try {
    await send(await createSessionToken(user.id), { plan: 'ai' });
    assert.equal((await openPlanRequest(user.id)).plan, 'ai');
    assert.equal(await openPlanRequest(other.id), null);
  } finally {
    await deleteUser(user.id);
    await deleteUser(other.id);
  }
});
