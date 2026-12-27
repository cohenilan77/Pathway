import test from 'node:test';
import assert from 'node:assert/strict';
import { answeredBySaved, profileHint, schoolsHint } from '../platform-hints.js';

const programs = [
  { name: 'Darden MBA', fit: 74 }, { name: 'Booth MBA', fit: 74 }, { name: 'Ross MBA', fit: 40 },
];

test('a school that fits as well as one in the plan is pointed out', () => {
  const hint = schoolsHint({ programs, chosenSchools: ['Darden MBA'] });
  assert.equal(hint.text, 'Booth fits you as well as Darden and isn’t in your plan.');
  assert.deepEqual(hint.actions, [{ label: 'Add Booth', type: 'add-school', name: 'Booth MBA' }]);
});

test('with nothing true to say there is no hint', () => {
  assert.equal(schoolsHint({ programs: [] }), null);
  assert.equal(schoolsHint({ programs: [{ name: 'A', fit: 70 }], chosenSchools: ['A'], essays: { A: { text: 'draft' } } }), null);
  assert.equal(profileHint({ profile: {} }), null);
});

test('an outdated list is left to the screen, which says so with one button', () => {
  assert.equal(schoolsHint({ programs, chosenSchools: ['Darden MBA'], profile: { listOutdated: true } }), null);
});

test('the profile hint names the most useful gap', () => {
  const hint = profileHint({ profile: { category: 'Graduate', degree: 'MBA', leadershipEvidence: 'Led 4' }, cvText: 'cv' });
  assert.match(hint.text, /^Test score is still missing\./);
  assert.equal(hint.actions.length, 1);
});

test('a question the saved data answers is not asked again', () => {
  const offer = 'Do you want me to recommend a school portfolio, or do you already have specific schools?';
  assert.equal(answeredBySaved(offer, { chosenSchools: ['A'] }), true);
  assert.equal(answeredBySaved(offer, { chosenSchools: [], programs: [] }), false);
  assert.equal(answeredBySaved('Where do you want to study?', { profile: {} }), false);
  assert.equal(answeredBySaved('What did you change?', { chosenSchools: ['A'] }), false);
});
