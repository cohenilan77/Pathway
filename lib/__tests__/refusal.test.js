import test from 'node:test';
import assert from 'node:assert/strict';
import { refusalOf, refusedCard } from '../../src/lib/refusal.js';
import { freeIsUsed, NEW_SESSION } from '../../src/lib/new-session.js';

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

test('the "New session" question names a used free analysis only when there is one', () => {
  assert.equal(freeIsUsed({ plan: 'free', scores: { a: 1 }, profile: { category: 'Graduate' } }), true);
  assert.equal(freeIsUsed({ plan: 'free', scores: null }), false);
  assert.equal(freeIsUsed({ plan: 'ai', scores: { a: 1 } }), false);
  assert.equal(freeIsUsed({ plan: 'free', scores: { a: 1 }, chat: [], profile: { category: 'Undergraduate' } }), false);
  assert.match(NEW_SESSION.text, /history and files.*cannot undo/);
});
