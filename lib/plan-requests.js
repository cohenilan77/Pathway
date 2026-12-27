// Plan requests are stored so staff can see them even when the email alert
// fails. Asking again for the same plan updates the open request. Newest first
// when listed.
import crypto from 'crypto';
import { getStore } from './store.js';

const ALL = 'planRequests:all';
const byUser = (userId) => `planRequests:byUser:${userId}`;
const keyFor = (id) => `planRequest:${id}`;

export async function createPlanRequest({ userId, name, email, contactEmail, phone, plan, message }, now = Date.now()) {
  const store = getStore();
  const mine = await Promise.all(((await store.smembers(byUser(userId))) || []).map((id) => store.get(keyFor(id))));
  const open = mine.find((item) => item?.plan === plan && item.status === 'new');
  const request = { id: open?.id || crypto.randomUUID(), userId, name, email, contactEmail, phone, plan, message, status: 'new', emailSent: false, createdAt: now };
  await store.set(keyFor(request.id), request);
  await store.sadd(ALL, request.id);
  await store.sadd(byUser(userId), request.id);
  return request;
}

export async function updatePlanRequest(id, patch) {
  const store = getStore();
  const request = id ? await store.get(keyFor(id)) : null;
  if (!request) return null;
  const next = { ...request, ...patch };
  await store.set(keyFor(id), next);
  return next;
}

export async function listPlanRequests() {
  const store = getStore();
  const ids = (await store.smembers(ALL)) || [];
  const requests = await Promise.all(ids.map((id) => store.get(keyFor(id))));
  return requests.filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
}

export async function deletePlanRequestsForUser(userId) {
  const store = getStore();
  const ids = (await store.smembers(byUser(userId))) || [];
  await Promise.all(ids.map(async (id) => {
    await store.srem(ALL, id);
    await store.del(keyFor(id));
  }));
  await store.del(byUser(userId));
}

// The candidate's own latest request that staff have not acted on.
export async function openPlanRequest(userId) {
  const store = getStore();
  const ids = (await store.smembers(byUser(userId))) || [];
  const mine = (await Promise.all(ids.map((id) => store.get(keyFor(id))))).filter((item) => item?.status === 'new');
  const latest = mine.sort((a, b) => b.createdAt - a.createdAt)[0];
  return latest ? { plan: latest.plan, createdAt: latest.createdAt } : null;
}
