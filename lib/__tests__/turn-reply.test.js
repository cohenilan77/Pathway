import test from 'node:test';
import assert from 'node:assert/strict';
import { readableReply, saveTurnReply } from '../turn-reply.js';
import { mergeChat } from '../session-merge.js';
import { getUserData, setUserData } from '../db.js';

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
