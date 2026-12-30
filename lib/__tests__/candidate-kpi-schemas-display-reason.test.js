import test from 'node:test';
import assert from 'node:assert/strict';
import { getCandidateKpiDisplayItems } from '../candidate-kpi-schemas.js';

test('getCandidateKpiDisplayItems exposes displayReason, never the raw internal reason', () => {
  const scoreDetails = {
    recommenders: {
      reason: 'Already asked once — proceeding with a conservative estimate rather than leaving this blocked.',
      displayReason: 'Recommenders — No direct evaluator confirmed yet — confirm a senior colleague.',
    },
  };
  const items = getCandidateKpiDisplayItems({}, { category: 'Graduate', degree: 'MBA' }, undefined, scoreDetails);
  const goalItem = items.find(item => item.key === 'recommenders');
  assert.ok(goalItem, 'recommenders item must be present for an incomplete score');
  assert.equal(goalItem.reason, scoreDetails.recommenders.displayReason);
  assert.notEqual(goalItem.reason, scoreDetails.recommenders.reason);
  assert.ok(!goalItem.reason.toLowerCase().includes('already asked'));
});

test('getCandidateKpiDisplayItems falls back to a safe generic string when displayReason is missing', () => {
  const scoreDetails = { recommenders: { reason: 'internal debug text that must never render' } };
  const items = getCandidateKpiDisplayItems({}, { category: 'Graduate', degree: 'MBA' }, undefined, scoreDetails);
  const goalItem = items.find(item => item.key === 'recommenders');
  assert.ok(goalItem.reason);
  assert.notEqual(goalItem.reason, scoreDetails.recommenders.reason);
  assert.match(goalItem.reason, /more detail is needed/i);
});
