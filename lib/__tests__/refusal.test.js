import test from 'node:test';
import assert from 'node:assert/strict';
import { refusalOf, refusedCard } from '../../src/lib/refusal.js';
import { newSessionKeeps, newSessionText } from '../../src/lib/new-session.js';

test('a refusal is named from the reply or its status', () => {
  assert.equal(refusalOf(200, { agent: 'AccessGate', metadata: { refused: 'daily_limit' } }), 'daily_limit');
  assert.equal(refusalOf(429, { refused: 'daily_limit' }), 'daily_limit');
  assert.equal(refusalOf(429, {}), 'rate_limit');
  assert.equal(refusalOf(401, {}), 'signed_out');
  assert.equal(refusalOf(503, {}), null);
  assert.equal(refusalOf(200, { agent: 'AccessGate' }), null);
});

test('each refusal offers one thing that works and claims nothing was saved', () => {
  const actions = { signed_out: 'sign_in', daily_limit: 'contact', suspended: 'contact', unavailable: 'contact', rate_limit: 'retry' };
  for (const [refused, action] of Object.entries(actions)) {
    for (const kind of ['cv', 'message', 'essay']) {
      const card = refusedCard({ refused, kind, problem: 'Why.' });
      assert.equal(card.action, action);
      assert.doesNotMatch(`${card.title} ${card.text}`, /saved/i);
    }
  }
  // A file that never reached the server has to be chosen again.
  assert.equal(refusedCard({ refused: 'rate_limit', kind: 'cv', fileName: 'cv.pdf', unsent: true }).action, 'choose');
  assert.match(refusedCard({ refused: 'rate_limit', kind: 'cv', fileName: 'cv.pdf', unsent: true }).title, /cv\.pdf was not read/);
});

test('New session keeps the work of a used free account only, and says what goes', () => {
  assert.equal(newSessionKeeps({ plan: 'free', scores: { a: 1 }, trackKey: 'graduate' }), true);
  assert.equal(newSessionKeeps({ plan: 'free', scores: null, trackKey: 'graduate' }), false);
  assert.equal(newSessionKeeps({ plan: 'ai', scores: { a: 1 }, trackKey: 'graduate' }), false);
  assert.equal(newSessionKeeps({ plan: 'free', scores: { a: 1 }, trackKey: 'undergraduate' }), false);
  assert.match(newSessionText(true), /kept/);
  for (const word of ['chat', 'result', 'school list', 'documents', 'essays', 'cannot be undone']) assert.match(newSessionText(false), new RegExp(word));
});
