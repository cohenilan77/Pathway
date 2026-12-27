import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedReasons, workOnLine } from '../platform-view.js';

const row = (helps, holds) => ({ helps, holds });

test('what most schools share is said once, and each row keeps what differs', () => {
  const rows = [row(['Leadership', 'Results'], ['No recommender']), row(['Leadership'], ['No recommender', 'No score']), row(['Leadership'], ['No recommender']), row([], [])];
  const view = sharedReasons(rows);
  assert.deepEqual(view.helps, [{ text: 'Leadership', count: 3 }]);
  assert.deepEqual(view.holds, [{ text: 'No recommender', count: 3 }]);
  assert.deepEqual(view.rows.map(item => [item.helps, item.holds]), [[['Results'], []], [[], ['No score']], [[], []], [[], []]]);
});

test('a short list, or an even split, repeats in the rows', () => {
  for (const rows of [[row(['A'], []), row(['A'], [])], [row(['A'], []), row(['A'], []), row(['B'], []), row(['B'], [])]]) {
    const view = sharedReasons(rows);
    assert.deepEqual(view.helps, []);
    assert.deepEqual(view.rows.map(item => item.helps), rows.map(item => item.helps));
  }
});

test('what most schools still need reads as one sentence', () => {
  const texts = list => list.map(text => ({ text, count: 3 }));
  assert.equal(workOnLine(texts(['No recommender confirmed yet', 'GMAT'])), 'a GMAT score and a confirmed recommender.');
  assert.equal(workOnLine(texts(['GRE score'])), 'a GRE score.');
  assert.equal(workOnLine(texts(['A career gap is not explained yet', 'IELTS'])), 'an IELTS score. A career gap is not explained yet.');
  assert.equal(workOnLine([]), '');
});
