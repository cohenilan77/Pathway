// Covers community privacy, the messaging switches, plan changes, session
// saving and the enquiry form.
import test from 'node:test';
import assert from 'node:assert/strict';
import communityMessages from '../community-messages.js';
import directMessages from '../community-direct-messages.js';
import userDetails from '../user-details.js';
import session from '../session.js';
import contact from '../contact.js';
import telegramInbound from '../telegram/inbound.js';
import whatsappInbound from '../whatsapp/inbound.js';
import telegramSettings from '../candidate/telegram-settings.js';
import whatsappSettings from '../candidate/whatsapp-settings.js';
import {
  blockUser, createManagedUser, sendFriendRequest, createSessionToken, deleteUser, getUserById, getUserData, setUserData, updateManagedUser,
} from '../../lib/db.js';
import { getStore } from '../../lib/store.js';
import { appendMessage } from '../../lib/chat.js';
import { sendViaTelegram } from '../../lib/telegram/outbound.js';
import { sendViaWhatsApp } from '../../lib/whatsapp/outbound.js';
import { directMessageRoomId } from '../../src/lib/communityGroups.js';

let counter = 0;
const unique = () => `${Date.now()}-${counter += 1}`;

async function call(handler, req) {
  let code = 200;
  let body;
  const res = {
    setHeader() {},
    status(value) { code = value; return this; },
    json(value) { body = value; return this; },
    end() { return this; },
  };
  await handler({ headers: {}, query: {}, ...req }, res);
  return { code, body };
}

async function candidate(t, data = { profile: { category: 'Graduate' } }, plan = 'ai') {
  const user = await createManagedUser({
    name: 'Test Person', email: `urgent-${unique()}@example.test`, password: 'password123', allowUnassigned: true, plan,
  });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, data);
  return { id: user.id, headers: { authorization: `Bearer ${await createSessionToken(user.id)}` } };
}

const read = (who, groupId) => call(communityMessages, { method: 'GET', headers: who.headers, query: { groupId } });
const post = (who, groupId, text = 'hello') => call(communityMessages, { method: 'POST', headers: who.headers, body: { groupId, text } });

test('only the two people in a direct chat can read it or post in it', async (t) => {
  const [a, b, outsider] = [await candidate(t), await candidate(t), await candidate(t)];
  const room = directMessageRoomId(a.id, b.id);
  assert.equal((await post(a, room, 'private')).code, 403, 'not partners yet');
  await sendFriendRequest(a.id, b.id);
  await sendFriendRequest(b.id, a.id);
  assert.equal((await post(a, room, 'private')).code, 200);
  assert.deepEqual((await read(b, room)).body.messages.map((m) => m.text), ['private']);
  assert.equal((await read(outsider, room)).code, 403);
  assert.equal((await post(outsider, room)).code, 403);
  await blockUser(b.id, a.id);
  assert.equal((await post(a, room)).code, 403);
});

test('school chats are limited to candidates with that school on their list', async (t) => {
  const school = `Test School ${unique()}`;
  const room = school.toLowerCase().replace(/ /g, '-');
  const member = await candidate(t, { profile: { category: 'Graduate' }, chosenSchools: [{ name: school }] });
  const outsider = await candidate(t);
  const young = await candidate(t, { profile: { category: 'Undergraduate', grade: '9th' }, programs: [{ name: school }] });
  assert.equal((await post(member, room)).code, 200);
  assert.equal((await read(outsider, room)).code, 403);
  assert.equal((await read(young, room)).code, 403);
});

test('messages sent at the same moment are all kept, along with older ones', async (t) => {
  const [a, b] = [await candidate(t), await candidate(t)];
  const room = directMessageRoomId(a.id, b.id);
  await getStore().set(`messages:${room}`, [{ id: 'old', text: 'older message' }]);
  await Promise.all(Array.from({ length: 10 }, (_, i) => post(i % 2 ? a : b, room, `m${i}`)));
  const { messages } = (await read(a, room)).body;
  assert.equal(messages.length, 11);
  assert.equal(messages[0].text, 'older message');
});

test('the older direct message endpoint hides other people\'s conversations', async (t) => {
  const outsider = await candidate(t);
  const id = `dm-${unique()}`;
  await getStore().set(`community:dm:${id}`, { id, fromUserId: 'x', toUserId: 'y', text: 'secret' });
  await getStore().sadd(`community:conversation:${id}`, id);
  const { body } = await call(directMessages, { method: 'GET', headers: outsider.headers, query: { conversationId: id } });
  assert.deepEqual(body.messages, []);
});

test('WhatsApp and Telegram do nothing while turned off', async (t) => {
  for (const name of ['WHATSAPP_ENABLED', 'TELEGRAM_ENABLED']) delete process.env[name];
  const secrets = { TELEGRAM_BOT_TOKEN: 'x', TWILIO_ACCOUNT_SID: 'ACx', TWILIO_AUTH_TOKEN: 'x', TWILIO_WHATSAPP_FROM: '+15550000000' };
  Object.assign(process.env, secrets);
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error('no network in tests'); };
  t.after(() => {
    globalThis.fetch = realFetch;
    for (const name of Object.keys(secrets)) delete process.env[name];
  });

  const person = await candidate(t);
  const store = getStore();
  await store.set(`user:${person.id}`, { ...(await getUserById(person.id)), telegramOptIn: true, telegramUserId: '123', lastActiveAt: 0 });
  const before = await getUserById(person.id);

  const tg = await call(telegramInbound, { method: 'POST', body: { message: { from: { id: 123 }, text: 'STOP' } } });
  const wa = await call(whatsappInbound, { method: 'POST', body: { From: '+15551234567', Body: 'hi' } });
  assert.deepEqual([tg.code, tg.body.status, wa.code, wa.body.status], [200, 'disabled', 200, 'disabled']);
  assert.equal((await call(telegramSettings, { method: 'POST', headers: person.headers, body: { telegramOptIn: true, telegramUserId: '123' } })).code, 403);
  assert.equal((await call(whatsappSettings, { method: 'POST', headers: person.headers, body: { whatsappOptIn: true } })).code, 403);
  assert.equal((await sendViaTelegram('123', 'hi')).success, false);
  assert.equal((await sendViaWhatsApp('+15551234567', 'hi')).success, false);

  const message = await appendMessage(person.id, { senderId: 'staff', senderRole: 'consultant', text: 'in-app message' });
  assert.equal(message.text, 'in-app message');
  assert.equal(message.telegramDelivery, undefined);
  assert.equal(calls, 0);
  assert.deepEqual(await getUserById(person.id), before);
});

test('a candidate cannot change their own plan, but an admin can', async (t) => {
  const person = await candidate(t, undefined, 'free');
  await call(userDetails, { method: 'POST', headers: person.headers, body: { plan: 'ai_strategy' } });
  assert.equal((await getUserById(person.id)).plan, 'free');
  const { code } = await call(userDetails, {
    method: 'POST', headers: person.headers, body: { name: 'New Name', residency: 'Israel', age: 30, plan: 'ai' },
  });
  assert.equal(code, 200);
  assert.deepEqual([(await getUserById(person.id)).name, (await getUserById(person.id)).plan], ['New Name', 'free']);
  await updateManagedUser(person.id, { plan: 'ai', consultantId: 'test-consultant' });
  await call(userDetails, { method: 'POST', headers: person.headers, body: { name: 'New Name', residency: 'Israel', age: 30 } });
  assert.equal((await getUserById(person.id)).plan, 'ai');
});

test('a long English CV is saved in full without a model call', async (t) => {
  const person = await candidate(t);
  const cvText = 'I led the team and worked with clients from all of the regions to grow revenue. '.repeat(600);
  const { code } = await call(session, { method: 'POST', headers: person.headers, body: { data: { chat: [], cvText } } });
  assert.equal(code, 200);
  assert.equal((await getUserData(person.id)).cvText, cvText);
});

test('the enquiry form reports failure and validates input', async () => {
  delete process.env.RESEND_API_KEY;
  const headers = { 'x-forwarded-for': `test-${unique()}` };
  assert.equal((await call(contact, { method: 'POST', headers, body: { name: 'A', email: 'a@example.test' } })).code, 500);
  assert.equal((await call(contact, { method: 'POST', headers, body: { name: '', email: 'nope' } })).code, 400);
});
