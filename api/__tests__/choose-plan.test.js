import test from 'node:test';
import assert from 'node:assert/strict';
import choosePlan from '../choose-plan.js';
import { createManagedUser, createSessionToken, deleteUser, getUserById, ROLES } from '../../lib/db.js';
import { listPlanRequests } from '../../lib/plan-requests.js';
import { instantPlans } from '../../lib/instant-plans.js';

async function choose(token, plan) {
  let code = 200; let body;
  const res = { setHeader() {}, status(value) { code = value; return this; }, json(value) { body = value; return this; }, end() { return this; } };
  await choosePlan({ method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, query: {}, body: { plan } }, res);
  return { code, body };
}

test('plans open at once unless that is switched off', () => {
  assert.equal(instantPlans({ VERCEL_ENV: 'production' }), true);
  assert.equal(instantPlans({}), true);
  assert.equal(instantPlans({ VERCEL_ENV: 'preview' }), true);
  assert.equal(instantPlans({ VERCEL_ENV: 'preview', INSTANT_PLANS: 'false' }), false);
});

test('choosing a plan switches it on where allowed, and nowhere else', async () => {
  const before = process.env.INSTANT_PLANS;
  const stamp = Date.now();
  const user = await createManagedUser({ name: 'Chooser', email: `choose-${stamp}@example.test`, password: 'password123', role: ROLES.candidate, allowUnassigned: true });
  const staff = await createManagedUser({ name: 'Staff', email: `choose-staff-${stamp}@example.test`, password: 'password123', role: ROLES.consultant });
  try {
    const token = await createSessionToken(user.id);
    process.env.INSTANT_PLANS = 'false';
    assert.equal((await choose(token, 'ai')).code, 403);
    assert.equal((await getUserById(user.id)).plan, 'free');

    process.env.INSTANT_PLANS = 'true';
    for (const plan of ['ai', 'ai_strategy', 'free']) {
      const { code, body } = await choose(token, plan);
      assert.equal(code, 200);
      assert.equal(body.plan, plan);
      assert.equal((await getUserById(user.id)).plan, plan);
    }
    // Staff see each paid choice once, to arrange payment.
    const listed = (await listPlanRequests()).filter((item) => item.userId === user.id);
    assert.deepEqual(listed.map((item) => item.plan).sort(), ['ai', 'ai_strategy']);
    assert.match(listed[0].message, /already switched on/);
    assert.equal((await choose(token, 'gold')).code, 400);
    assert.equal((await choose('', 'ai')).code, 401);
    assert.equal((await choose(await createSessionToken(staff.id), 'ai')).code, 403);
  } finally {
    if (before === undefined) delete process.env.INSTANT_PLANS; else process.env.INSTANT_PLANS = before;
    await deleteUser(user.id); await deleteUser(staff.id);
  }
});
