import test from 'node:test';
import assert from 'node:assert/strict';
import { daysUntil, formatDue, isDate, profileView, schoolRows, withSchoolDate } from '../platform-view.js';
import { mergeSession, diffSession } from '../session-merge.js';

const programs = [
  { name: 'Alpha School', fit: 61, fitDrivers: ['Strong leadership evidence'], riskFlags: ['Official benchmark data needs verification.'], evidenceGaps: ['Recommendation strategy pending'] },
  { name: 'Beta School', fit: 78 },
  { name: 'Gamma School', fit: 90, tier: 'locked' },
];

test('schools are listed best fit first, with ineligible ones last', () => {
  assert.deepEqual(schoolRows({ programs }).map(row => row.name), ['Beta School', 'Alpha School', 'Gamma School']);
});

test('a row shows only what is saved', () => {
  const [beta, alpha] = schoolRows({ programs, chosen: ['Alpha School'], essays: { 'Alpha School': { text: 'one two three' } }, dates: { 'Alpha School': '2027-01-05', 'Beta School': 'soon' } });
  assert.equal(beta.due, null);
  assert.equal(beta.draftWords, 0);
  assert.deepEqual(beta.helps, []);
  assert.equal(alpha.chosen, true);
  assert.equal(alpha.due, '2027-01-05');
  assert.equal(alpha.draftWords, 3);
  assert.deepEqual(alpha.holds, ['Recommendation strategy pending']);
  assert.equal(alpha.unverified, true);
});

test('a chosen school outside the list still has a row, without a fit', () => {
  const rows = schoolRows({ programs: [], chosen: ['Delta School'] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].fit, null);
});

test('dates are added, removed and counted', () => {
  assert.equal(isDate('2027-13-40'), false);
  assert.deepEqual(withSchoolDate({ A: '2027-01-05' }, 'B', '2027-02-01'), { A: '2027-01-05', B: '2027-02-01' });
  assert.deepEqual(withSchoolDate({ A: '2027-01-05' }, 'A', ''), {});
  assert.equal(formatDue('2027-01-05'), '5 Jan 2027');
  assert.equal(daysUntil('2027-01-05', new Date(2026, 11, 27, 18).getTime()), 9);
});

test('a date typed by the candidate survives the session merge', () => {
  const base = { profile: { category: 'MBA' } };
  const mine = { profile: { category: 'MBA', schoolDates: { 'Alpha School': '2027-01-05' } } };
  const stored = { profile: { category: 'MBA', currentRole: 'Analyst' } };
  const merged = mergeSession(stored, { ...diffSession(base, mine) });
  const profile = (merged.data || merged).profile;
  assert.deepEqual(profile.schoolDates, { 'Alpha School': '2027-01-05' });
  assert.equal(profile.currentRole, 'Analyst');
});

test('the profile lists saved facts and the gaps the track scores', () => {
  const view = profileView({
    profile: { category: 'Graduate', degree: 'MBA', leadershipEvidence: 'Led a team of 4 analysts', gpa: '3.6' },
    scores: { leadership: 72 },
    cvText: 'Experience\nLed a team of 4 analysts at a bank.',
    programs: [{ name: 'A', scoreDetails: { deterministicApplied: true } }],
  });
  const leadership = view.facts.find(row => row.key === 'leadership');
  assert.equal(leadership.score, 72);
  assert.equal(leadership.source, 'Your CV');
  assert.equal(leadership.usedIn, 'School fit');
  assert.equal(view.facts.find(row => row.key === 'academic').source, null);
  assert.ok(view.gaps.some(row => row.key === 'recommenders'));
  assert.ok(!view.gaps.some(row => row.key === 'research'));
});

test('an account with no track yet has no facts and no gaps', () => {
  assert.deepEqual(profileView({ profile: {} }), { facts: [], gaps: [] });
});
