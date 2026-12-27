import test from 'node:test';
import assert from 'node:assert/strict';
import { analysisSummary } from '../../lib/analysis-summary.js';

const strengths = (key, field, words) => analysisSummary({ scores: { [key]: 85, overall: 85 }, profile: { category: 'Graduate', degree: 'MBA', [field]: words }, cvText: '', chat: [{ role: 'user', text: words }] }).strong;

const cases = [
  ['careerProgression', 'careerProgression', 'Accountant', 'Promoted from analyst to manager in two years'],
  ['professional', 'currentRole', 'Accountant', 'Accountant for six years at a bank'],
  ['leadership', 'leadershipEvidence', 'Product manager', 'Led a team of 6 engineers'],
  ['achievementsImpact', 'achievementsImpact', 'about six', 'Cut the month end close from 10 days to 4'],
  ['academic', 'academic', 'Accountant', 'BSc Economics, GPA 3.6'],
  ['testScore', 'testScore', 'soon', 'GMAT 710'],
  ['internationalExposure', 'internationalExposure', 'Accountant', 'Worked two years abroad in Singapore'],
  ['community', 'community', 'Accountant', 'I volunteer at a food bank every week'],
  ['narrative', 'whyMBA', 'MBA', 'I want an MBA because I need finance skills to run a company'],
];

for (const [key, field, weak, real] of cases) {
  test(`${key} is a strength only with evidence of it`, () => {
    assert.deepEqual(strengths(key, field, weak), []);
    const [shown] = strengths(key, field, real);
    assert.equal(shown.key, key);
    assert.match(shown.detail, new RegExp(real.slice(0, 20)));
  });
}
