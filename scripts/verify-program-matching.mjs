import assert from 'node:assert/strict';
import { normalizeProgramList } from '../lib/program-normalizer.js';
import { schoolLevel } from '../lib/level.js';

const adamMbaPrograms = normalizeProgramList([
  {
    name: 'Harvard Business School',
    tier: 'stretch',
    fit: 82,
    admissionStatus: 'Strong',
    programGroup: 'MBA',
    avgGMAT: 730,
    avgGPA: 3.7,
    acceptanceRate: 12,
    evidenceGaps: [],
    riskFlags: [],
  },
  {
    name: 'Stanford GSB',
    tier: 'stretch',
    fit: 84,
    admissionStatus: 'Strong',
    programGroup: 'MBA',
    avgGMAT: 738,
    avgGPA: 3.8,
    acceptanceRate: 6,
  },
  {
    name: 'Wharton',
    tier: 'possible',
    fit: 83,
    admissionStatus: 'Strong',
    programGroup: 'MBA',
    avgGMAT: 728,
    avgGPA: 3.6,
    acceptanceRate: 20,
  },
  {
    name: 'Indiana Kelley',
    tier: 'safe',
    fit: 58,
    admissionStatus: 'Plausible',
    programGroup: 'MBA',
    avgGMAT: 685,
    acceptanceRate: 38,
    notes: 'Lower strategic value for PE/deep-tech outcomes.',
  },
  {
    name: 'Emory Goizueta',
    tier: 'safe',
    fit: 60,
    admissionStatus: 'Plausible',
    programGroup: 'MBA',
    avgGMAT: 700,
    acceptanceRate: 37,
    notes: 'Less aligned with top-tier private equity recruiting.',
  },
  {
    name: 'Regional Part-Time MBA',
    tier: 'safe',
    fit: 65,
    admissionStatus: 'Competitive',
    programGroup: 'MBA',
    avgGMAT: 650,
    acceptanceRate: 70,
    riskFlags: ['Format mismatch for full-time global outcome'],
  },
  {
    name: 'Harvard MBA',
    tier: 'stretch',
    fit: 82,
    admissionStatus: 'Strong',
    programGroup: 'MBA',
    selectivityLabel: 'Accessible',
    selectivitySource: 'llm_wrong',
  },
]);

const byName = new Map(adamMbaPrograms.map((program) => [program.name, program]));

// An AI's fit figure never sets a level: how many a school admits does.
for (const name of ['Harvard Business School', 'Stanford GSB', 'Harvard MBA']) {
  assert.equal(byName.get(name).tier, 'stretch', `${name} admits under 15%, so it is a Reach`);
}
for (const name of ['Harvard Business School', 'Stanford GSB', 'Wharton', 'Harvard MBA']) {
  assert.equal(byName.get(name).selectivityLabel, 'Ultra Competitive', `${name} should carry Ultra Competitive tag`);
}

const strongMba = { category: 'MBA', gpa: 4.0, gmat: 760, workYears: 6 };
const weakMba = { category: 'MBA', gpa: 3.0, gmat: 650, workYears: 6 };
const typical = { medianGPA: 3.7, medianGMAT: 730 };
assert.equal(schoolLevel({ name: 'Harvard Business School', ...typical }, strongMba).level, 'stretch', 'a school that admits under 15% is a Reach for everyone');
assert.equal(schoolLevel({ name: 'Chicago Booth', ...typical }, strongMba).level, 'possible', 'a school that admits 15-39% is never Likely');
assert.equal(schoolLevel({ name: 'Chicago Booth', ...typical }, weakMba).level, 'stretch', 'a score below the typical one is a Reach');

const lowEvidenceLawPrograms = normalizeProgramList([
  {
    name: 'Yale Law LLM',
    fit: 75,
    tier: 'possible',
    admissionStatus: 'Competitive',
    programGroup: 'LLM',
    admitRate: 6.9,
    selectivityLabel: 'Ultra Competitive',
    evidenceGaps: ['Recommendation strategy pending'],
  },
  {
    name: 'Harvard Law LLM',
    fit: 78,
    tier: 'possible',
    admissionStatus: 'Competitive',
    programGroup: 'LLM',
    admitRate: 7.7,
    selectivityLabel: 'Ultra Competitive',
  },
], {
  scores: { overall: 63 },
  scoreDetails: {
    research: { status: 'incomplete' },
    recommenders: { status: 'incomplete' },
    narrative: { status: 'incomplete' },
    testScore: { status: 'incomplete' },
  },
});
const yaleLaw = lowEvidenceLawPrograms.find(program => program.name === 'Yale Law LLM');
const harvardLaw = lowEvidenceLawPrograms.find(program => program.name === 'Harvard Law LLM');
assert.ok(yaleLaw.fit < 40, 'Yale Law under 8% admit rate and under-65 overall should be capped below 40');
assert.equal(yaleLaw.fitIndex, yaleLaw.fit, 'fitIndex should mirror the calibrated fit');
assert.equal(yaleLaw.tier, 'stretch', 'Yale Law should not remain Competitive Fit after calibration');
assert.equal(yaleLaw.admissionStatus, 'Reach', 'Sub-50 calibrated programs should be admissionStatus Reach');
assert.ok(harvardLaw.fit < 40, 'Harvard Law under 8% admit rate and under-65 overall should be capped below 40');

console.log('Program matching regression checks passed.');
