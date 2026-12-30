import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfileFacts, testScoreFields, testScoreText } from '../profile-facts.js';
import { mergeUndergrad } from '../undergrad-merge.js';
import { buildProfileSourceBundle, withoutSourceMarkers } from '../profile-source-bundle.js';
import { shownFromStudent } from '../shown-text.js';
import { watchLogin, onLoginEnded } from '../../src/lib/loginWatch.js';
import { runStep } from '../../src/lib/runStep.js';

const testing = profile => normalizeProfileFacts(profile).testing;

test('a typed test score keeps the name of its test', () => {
  const saved = { gmat: '700' };
  const next = { ...saved, ...testScoreFields('LSAT 168', saved) };
  assert.equal(testing(next).testType, 'LSAT');
  assert.equal(testing(next).testScore, 168);
  assert.equal(testScoreText(next), 'LSAT 168');
  assert.equal(next.gmat, '');
  assert.equal(testScoreText({ ...next, ...testScoreFields('GRE 320', next) }), 'GRE 320');
});

test('a bare number is saved with no test type', () => {
  const next = { gre: 310, ...testScoreFields('320', { gre: 310 }) };
  assert.deepEqual([testing(next).testType, testing(next).testScore], [null, 320]);
});

test('scores saved before still read as they did', () => {
  assert.equal(testScoreText({ gmat: 720 }), 'GMAT 720');
  assert.equal(testScoreText({}), '');
});

test('tasks saved on the server are kept beside those made here', () => {
  const local = { tasks: [{ id: 'a', title: 'Here', status: 'open' }], practice: { sat: 1 } };
  const merged = mergeUndergrad(local, { tasks: [{ id: 'a', status: 'done' }, { id: 'b', title: 'Server' }] }, local);
  assert.deepEqual(merged.tasks, [{ id: 'a', title: 'Here', status: 'done' }, { id: 'b', title: 'Server' }]);
  assert.deepEqual(merged.practice, { sat: 1 });
});

test('a tick made while the reply was on its way survives it', () => {
  const sent = { tasks: [{ id: 'a', status: 'open', updatedAt: 10 }, { id: 'b', status: 'open' }, { id: 'c', status: 'open', updatedAt: 10 }], practice: { sat: 1 } };
  const local = { tasks: [{ id: 'a', status: 'done', updatedAt: 30 }, { id: 'b', status: 'done' }, { id: 'c', status: 'open', updatedAt: 10 }], practice: { sat: 1 } };
  const server = { tasks: [{ id: 'a', status: 'open', updatedAt: 10 }, { id: 'b', status: 'open' }, { id: 'c', status: 'done', updatedAt: 40 }], practice: { sat: 2 } };
  const merged = mergeUndergrad(local, server, sent);
  assert.deepEqual(merged.tasks.map(task => task.status), ['done', 'done', 'done']);
  assert.deepEqual(merged.practice, { sat: 2 });
});

test('section labels are not shown or exported', () => {
  const { combinedOriginal } = buildProfileSourceBundle({ fileText: 'One', pastedText: 'Two --- not a label', additionalText: 'Three' });
  assert.equal(withoutSourceMarkers(combinedOriginal), 'One\n\nTwo --- not a label\n\nThree');
});

test('asking about files reads as the question', () => {
  assert.equal(shownFromStudent('Please review these selected documents and tell me what to improve:\n\n# cv\nSource: Upload'), 'What should I improve?');
});

test('only a refused login on our own server is reported', async () => {
  const heard = [];
  const stop = onLoginEnded(token => heard.push(token));
  const target = { fetch: async url => ({ status: String(url).includes('fine') ? 200 : 401 }) };
  watchLogin(target);
  const headers = { Authorization: 'Bearer abc' };
  await target.fetch('/api/login', { method: 'POST' });
  await target.fetch('https://elsewhere.test/api/x', { headers });
  await target.fetch('/api/fine', { headers });
  await target.fetch('/api/session', { headers });
  stop();
  assert.deepEqual(heard, ['abc']);
});

test('a plan step opens the plans, never chooses one', () => {
  let tab = null;
  runStep({ request: 'ai' }, { setCandTab: value => { tab = value; }, setShowContactModal: () => assert.fail('chose a plan') });
  assert.equal(tab, 'settings');
});
