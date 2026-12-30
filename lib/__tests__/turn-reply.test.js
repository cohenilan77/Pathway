import test from 'node:test';
import assert from 'node:assert/strict';
import { readableReply, saveTurnReply } from '../turn-reply.js';
import { mergeChat } from '../session-merge.js';
import { getUserData, setUserData } from '../db.js';
import { turnPatch } from '../../api/agents/orchestrate.js';
import { freeTrialUsed } from '../plans.js';

const sent = { role: 'user', channel: 'web', text: 'Hello', sourceMessageId: 'u-r1' };

test('a reply is kept once, next to its message', async () => {
  await setUserData('turn-1', { sessionId: 's1', chat: [sent, { role: 'user', channel: 'web', text: 'later' }], chatVersion: 3 });
  const turn = { userId: 'turn-1', conversationId: 's1', requestId: 'r1', sent, reply: '<SCORES>{"a":1}</SCORES>Ready.' };
  assert.equal(await saveTurnReply(turn), true);
  assert.equal(await saveTurnReply(turn), false);
  const data = await getUserData('turn-1');
  assert.deepEqual(data.chat.map(m => m.text), ['Hello', 'Ready.', 'later']);
  assert.equal(data.chatVersion, 4);
});

test('the first reply comes after the opening question, also once the page saves', async () => {
  const hello = { role: 'ai', channel: 'web', text: 'What are you applying for?' };
  await setUserData('turn-3', { sessionId: 's3', chat: [] });
  await saveTurnReply({ userId: 'turn-3', conversationId: 's3', requestId: 'r1', sent, reply: 'Nice.', before: [hello] });
  const { chat } = await getUserData('turn-3');
  assert.deepEqual(chat.map(m => m.text), ['What are you applying for?', 'Hello', 'Nice.']);
  assert.deepEqual(mergeChat(chat, [hello, sent, { role: 'ai', text: 'Nice.', sourceMessageId: 'a-r1' }]).map(m => m.text), ['What are you applying for?', 'Hello', 'Nice.']);
});

test('what a turn worked out is kept with its reply', async () => {
  await setUserData('turn-4', { sessionId: 's4', chat: [sent], profile: { name: 'Maya', grade: '11' }, programs: null });
  await saveTurnReply({ userId: 'turn-4', conversationId: 's4', requestId: 'r1', sent, reply: 'Here.', patch: { programs: [{ name: 'Purdue' }], profile: { grade: '12' } } });
  const data = await getUserData('turn-4');
  assert.equal(data.programs[0].name, 'Purdue');
  assert.deepEqual(data.profile, { name: 'Maya', grade: '12' });
  assert.equal(data.chat.length, 2);
});

test('a reply from a replaced session, or with nothing to read, is not kept', async () => {
  await setUserData('turn-2', { sessionId: 's2', chat: [sent] });
  assert.equal(await saveTurnReply({ userId: 'turn-2', conversationId: 'old', requestId: 'r1', sent, reply: 'Ready.' }), false);
  assert.equal(await saveTurnReply({ userId: 'turn-2', conversationId: 's2', requestId: 'r1', sent, reply: '<PROFILE>{}</PROFILE>' }), false);
  assert.equal((await getUserData('turn-2')).chat.length, 1);
});

test('the page\'s own copy replaces the kept one instead of adding a second', () => {
  const kept = { role: 'ai', text: 'Ready.', sourceMessageId: 'a-r1', fromServer: true };
  const own = { role: 'ai', text: 'Ready. Next?', sourceMessageId: 'a-r1' };
  assert.deepEqual(mergeChat([sent, kept], [sent, own]), [sent, own]);
});

test('a screen that does not exist is not mentioned', () => {
  assert.equal(readableReply('Your list is in the Analysis tab. Which school first?'), 'Which school first?');
});

test('a new student who has answered one question is not treated as a used trial', async () => {
  const before = { category: 'Undergraduate' };
  await setUserData('turn-5', { sessionId: 's5', chat: [] });
  const patch = turnPatch({ profile: { ...before, grade: 'Grade 11' }, scores: { overall: 20 } }, before);
  await saveTurnReply({ userId: 'turn-5', conversationId: 's5', requestId: 'r1', sent, reply: 'Nice.', patch });
  const data = await getUserData('turn-5');
  assert.equal(data.profile.category, 'Undergraduate');
  assert.equal(freeTrialUsed(data), false);
});
