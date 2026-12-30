import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptFriendRequest, createManagedUser, deleteUser, getUserData, sendFriendRequest, setUserData } from '../db.js';
import { getStore } from '../store.js';
import { saveTurnReply } from '../turn-reply.js';
import { cleanSessionData } from '../safe-text.js';
import { keptCvFile } from '../cv-files.js';
import { initials } from '../community-access.js';
import { communityGrade } from '../../src/lib/communityGroups.js';

test('a reply saved by the server keeps only printable messages', async () => {
  await setUserData('merge-1', { sessionId: 's1', chat: [] });
  await saveTurnReply({ userId: 'merge-1', conversationId: 's1', requestId: 'r1', reply: 'Hello.',
    before: [{ role: 'ai', text: { odd: 1 } }], sent: { role: 'user', sourceMessageId: 'u-r1', text: { odd: 2 } } });
  const { chat } = await getUserData('merge-1');
  assert.ok(chat.length >= 2);
  assert.ok(chat.every(message => typeof message.text === 'string'));
});

test('tidying a save keeps everything the new screens store', () => {
  const data = {
    undergrad: { tasks: [{ id: 't', title: 'Book the SAT', status: 'todo' }], practice: { sat: { score: 700, at: 1 } }, applications: [{ id: 'a', schoolName: 'Purdue' }] },
    planner: { Purdue: { dueDate: '2027-01-05' } }, reminders: [{ id: 'r', title: 'Essay', dueAt: 5 }],
    essays: { Purdue: { question: 'Why?', text: 'Because.', updatedAt: 3 } }, essayReviews: { Purdue: { score: 7 } },
    chosenSchools: ['Purdue'], programs: [{ name: 'Purdue', tier: 'safe', location: 'US', fit: 80, scholarshipNote: 'Merit' }],
    chat: [{ role: 'ai', channel: 'web', text: 'Hi', sourceMessageId: 'a-1', fromServer: true }],
    interviews: [{ school: 'Purdue', score: 6 }], scholarships: { items: [{ name: 'X' }] }, completedTasks: { a: true }, narrativeText: 'My story',
  };
  assert.deepEqual(cleanSessionData(data), data);
});

test('a new CV that was read but not stored is not swapped for the old one', () => {
  const old = { name: 'old.pdf', pathname: 'candidate-uploads/u1/1-old.pdf' };
  assert.deepEqual(keptCvFile('u1', { name: 'new.txt' }, old), { name: 'new.txt' });
  assert.deepEqual(keptCvFile('u1', { name: 'x', pathname: 'candidate-uploads/u2/1-x.pdf' }, old), old);
});

test('grades and initials read the same however they are written', () => {
  for (const grade of ['11th', 'Grade 11', '11', 11]) assert.equal(communityGrade(grade), '11th');
  for (const grade of ['9th', 'Grade 10', '', null, '2011']) assert.equal(communityGrade(grade), null);
  assert.equal(initials(initials('דנה כהן')), 'דכ');
  assert.equal(initials(initials('Maya Rao')), 'MR');
});

test('an answered request cannot be used again, and either side can ask anew', async (t) => {
  const person = async (grade) => {
    const user = await createManagedUser({ name: 'Pair Person', email: `pair-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
    t.after(() => deleteUser(user.id));
    await setUserData(user.id, { profile: { category: 'Undergraduate', grade } });
    return user.id;
  };
  const one = await person('Grade 11');
  const two = await person('11th');
  await getStore().set(`friendship:request:${one}:${two}`, { id: 'old', fromUserId: one, toUserId: two, status: 'accepted' });
  await assert.rejects(acceptFriendRequest(two, one));
  assert.equal((await sendFriendRequest(one, two)).status, 'pending');
  await sendFriendRequest(two, one);
  assert.ok(await getStore().sismember(`friendship:friends:${one}`, two));
});
