import test from 'node:test';
import assert from 'node:assert/strict';
import activity from '../activity.js';
import { createManagedUser, createSessionToken, deleteUser, updateManagedUser, ROLES } from '../../lib/db.js';
import { createPlanRequest, deletePlanRequestsForUser } from '../../lib/plan-requests.js';

async function beat(token) {
  let body;
  const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; }, end() { return this; } };
  await activity({ method: 'POST', headers: { authorization: `Bearer ${token}` }, query: {}, body: {} }, res);
  return body;
}

test('an open page is told when a plan is requested and when it is switched on', async () => {
  const stamp = Date.now();
  const advisor = await createManagedUser({ name: 'Plan Advisor', email: `beat-advisor-${stamp}@example.test`, password: 'password123', role: ROLES.consultant });
  const user = await createManagedUser({ name: 'Plan Watcher', email: `beat-${stamp}@example.test`, password: 'password123', role: ROLES.candidate, consultantId: advisor.id });
  try {
    const token = await createSessionToken(user.id);
    let body = await beat(token);
    assert.equal(body.plan, 'free');
    assert.equal(body.planRequest, null);

    await createPlanRequest({ userId: user.id, name: 'Plan Watcher', plan: 'ai' });
    body = await beat(token);
    assert.equal(body.plan, 'free', 'asking for a plan does not switch it on');
    assert.equal(body.planRequest.plan, 'ai');

    await updateManagedUser(user.id, { plan: 'ai_strategy' });
    body = await beat(token);
    assert.equal(body.plan, 'ai_strategy');
    assert.equal(body.strategist, 'Plan Advisor');
  } finally {
    await deletePlanRequestsForUser(user.id);
    await deleteUser(user.id);
    await deleteUser(advisor.id);
  }
});
