import test from 'node:test';
import assert from 'node:assert/strict';
import { daysUntil, formatDue, isDate, profileView, schoolRows, shortNames, visibleSchools } from '../platform-view.js';
import { mergeSession, diffSession } from '../session-merge.js';

const programs = [
  { name: 'Alpha School', fit: 61, fitDrivers: ['Strong leadership evidence'], riskFlags: ['Official benchmark data needs verification.'], evidenceGaps: ['No recommender confirmed yet'] },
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
  assert.deepEqual(alpha.holds, ['No recommender confirmed yet']);
  assert.equal(alpha.unverified, true);
});

test('a chosen school outside the list still has a row, without a fit', () => {
  const rows = schoolRows({ programs: [], chosen: ['Delta School'] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].fit, null);
});

test('dates are checked and counted', () => {
  assert.equal(isDate('2027-13-40'), false);
  assert.equal(formatDue('2027-01-05'), '5 Jan 2027');
  assert.equal(daysUntil('2027-01-05', new Date(2026, 11, 27, 18).getTime()), 9);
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

test('saved reasons read as plain words, and unknown ones as saved', () => {
  const [row] = schoolRows({ programs: [{ name: 'A', fitDrivers: ['Candidate already clears stronger same-category benchmarks', 'Speaks Basque'], riskFlags: ['Direct evaluator recommender not confirmed'], evidenceGaps: ['Recommendation strategy pending'] }] });
  assert.deepEqual(row.helps, ['More within reach', 'Speaks Basque']);
  assert.deepEqual(row.holds, ['No recommender confirmed yet']);
});

test('a school in a ruled-out country is not shown, unless it was chosen', () => {
  const list = [{ name: 'Home School', location: 'Boston, MA' }, { name: 'Away School', location: 'London, UK' }, { name: 'Other School', location: 'Leeds, UK' }];
  const visible = visibleSchools({ programs: list, chosen: ['Away School', 'Home School'], profile: { excludedCountries: ['UK'] } });
  assert.deepEqual(visible.programs.map(item => item.name), ['Home School', 'Away School']);
  assert.deepEqual(visible.chosen, ['Away School', 'Home School']);
  assert.equal(visible.hidden, 1);
});

test('"MBA" is dropped from names only when every school is one', () => {
  assert.deepEqual(shortNames(['Tuck MBA', 'Booth MBA']), { 'Tuck MBA': 'Tuck', 'Booth MBA': 'Booth' });
  assert.deepEqual(shortNames(['Tuck MBA', 'MIT MFin']), { 'Tuck MBA': 'Tuck MBA', 'MIT MFin': 'MIT MFin' });
});

test('gaps come in the order that helps most', () => {
  const view = profileView({ profile: { category: 'Graduate', degree: 'MBA', community: 'Mentor' } });
  assert.equal(view.gaps[0].key, 'testScore');
});
