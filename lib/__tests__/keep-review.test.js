import test from 'node:test';
import assert from 'node:assert/strict';
import { getUserData, setUserData } from '../db.js';
import { keepReview } from '../keep-review.js';

test('a review is stored beside the draft, for a page that was reloaded', async () => {
  await setUserData('keep-review-1', { stateVersion: 3, essays: { LBS: { text: 'My draft.' } }, essayReviews: { LBS: { reviewedAt: 1, verdict: 'old' } } });
  await keepReview('keep-review-1', 'LBS', { reviewedAt: 5, askedAt: 4, verdict: 'new' });
  const data = await getUserData('keep-review-1');
  assert.equal(data.essayReviews.LBS.verdict, 'new');
  assert.equal(data.essayReviews.LBS.askedAt, 4);
  assert.equal(data.essays.LBS.text, 'My draft.');
  assert.equal(data.stateVersion, 4);
});

test('an answer that arrives late does not replace a newer one', async () => {
  await setUserData('keep-review-2', { essayReviews: { LBS: { reviewedAt: 9, verdict: 'newer' } } });
  await keepReview('keep-review-2', 'LBS', { reviewedAt: 5, verdict: 'late' });
  assert.equal((await getUserData('keep-review-2')).essayReviews.LBS.verdict, 'newer');
});
