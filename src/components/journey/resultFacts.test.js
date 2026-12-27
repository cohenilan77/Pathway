import test from 'node:test';
import assert from 'node:assert/strict';
import { mainInsight, ownStrengths } from './resultFacts.js';

const summary = { strong: [
  { key: 'professional', label: 'Work experience', detail: 'From your CV: "Senior Product Manager"' },
  { key: 'careerProgression', label: 'Growth in your role', detail: '' },
  { key: 'potential', label: 'Room to grow', detail: '' },
] };

test('a strength without their own words is left out; a promotion line is their own', () => {
  assert.deepEqual(ownStrengths(summary, '- Promoted after 20 months').map(item => item.quote), ['Senior Product Manager', 'Promoted after 20 months']);
  assert.equal(ownStrengths(summary, '').length, 1);
});

test('the main insight is the personal note, or a line computed from them', () => {
  assert.deepEqual(mainInsight('You led well. Add a score.', [], []), { headline: 'You led well.', detail: 'Add a score.' });
  const computed = mainInsight('', ownStrengths(summary, ''), [{ label: 'Test score', detail: 'Add your score' }]);
  assert.equal(computed.headline, 'Strongest so far: work experience. First gap: test score.');
  assert.match(computed.detail, /Senior Product Manager/);
});
