import test from 'node:test';
import assert from 'node:assert/strict';
import { deadlineAlerts } from '../deadlines.js';
import { handleUndergradSchoolListRequest } from '../undergrad/handle-school-list.js';
import { placesWithout } from '../exclusions.js';

const NEW_YEAR = new Date(2027, 0, 1, 10).getTime();
const ids = (saved, now = NEW_YEAR) => deadlineAlerts(saved, now).map(item => item.id);
const MBA = { category: 'Graduate', degree: 'MBA', applicationRound: 'This round (January)', targetCountries: ['Europe'] };
const NOA = { category: 'Undergraduate', grade: '12', countries: ['UK', 'Netherlands', 'USA'] };

test('on 1 January both applicants see what is urgent', () => {
  assert.deepEqual(ids({ profile: MBA }), ['mba']);
  assert.deepEqual(ids({ profile: MBA, programs: [{ name: 'Cambridge Judge Business School' }] }), ['cambridge', 'mba']);
  const noa = deadlineAlerts({ profile: NOA }, NEW_YEAR);
  assert.deepEqual(noa.map(item => item.id), ['us', 'uk', 'nl-limited']);
  assert.equal(noa[1].days, 13);
  assert.match(noa[1].source, /ucas\.com/);
});

test('a date that has passed, or is not theirs, is not shown', () => {
  assert.deepEqual(ids({ profile: NOA }, Date.parse('2027-01-13T18:00:00Z')), ['nl-limited', 'us']);
  assert.deepEqual(ids({ profile: NOA }, Date.parse('2027-02-10T10:00:00Z')), ['nl']);
  assert.deepEqual(ids({ profile: NOA }, Date.parse('2027-06-10T10:00:00Z')), []);
  assert.deepEqual(ids({ profile: { ...NOA, grade: '11' } }), []);
  assert.deepEqual(ids({ profile: { ...NOA, startTerm: 'September 2028' } }), []);
  assert.deepEqual(ids({ profile: { ...NOA, excludedCountries: ['UK', 'USA'] } }), ['nl-limited']);
  assert.deepEqual(ids({ profile: { ...MBA, applicationRound: 'Next autumn' } }), []);
  assert.deepEqual(ids({ profile: { category: 'Personal Development' } }), []);
  assert.deepEqual(ids({}), []);
});

test('the dates someone typed come first, and a sent school is left out', () => {
  const saved = { profile: MBA, chosenSchools: ['HEC Paris', 'INSEAD'], planner: { 'date:HEC Paris': '2027-01-04', 'date:INSEAD': '2027-01-02', 'sent:INSEAD': true } };
  const [first, ...rest] = deadlineAlerts(saved, NEW_YEAR);
  assert.equal(first.school, 'HEC Paris');
  assert.equal(first.days, 3);
  assert.deepEqual(rest, []);
});

const list = (profile, message = 'show me schools', rest = {}) => handleUndergradSchoolListRequest('cand_wishes', message, { profile: { gpa: '3.95', satScore: 1530, testScore: 'SAT 1530', intendedMajor: 'Engineering', ...profile }, ...rest }, []);

test('a student who wants only the UK and the Netherlands gets schools there and no others', async () => {
  const turn = await list({ ...NOA, countries: ['UK', 'Netherlands'] });
  const at = place => turn.statePatch.programs.filter(school => school.location.endsWith(place)).length;
  assert.ok(at('UK') && at('Netherlands'));
  assert.equal(at('UK') + at('Netherlands'), turn.statePatch.programs.length);
  const ireland = await list({ ...NOA, countries: ['Ireland'] });
  assert.match(ireland.message, /^I do not have checked schools in Ireland yet\./);
  assert.equal(ireland.statePatch.programs, undefined);
  const us = await list({ ...NOA, countries: ['UK', 'Netherlands'] }, 'Show me schools in the US');
  assert.ok(us.statePatch.programs.length);
  assert.deepEqual(us.statePatch.profile.countries, ['UK', 'Netherlands', 'USA']);
});

test('with several countries asked for, each has schools on the list', async () => {
  const turn = await list(NOA);
  assert.deepEqual(placesWithout(turn.statePatch.programs, NOA), []);
  const some = await list({ ...NOA, countries: ['USA', 'Ireland'] });
  assert.match(some.message, /I do not have checked schools in Ireland yet\./);
});

test('a subject the list cannot sort by is said, not read as computer science', async () => {
  const turn = await list({ ...NOA, countries: ['USA'], intendedMajor: 'Puppetry' });
  assert.match(turn.message, /I cannot sort schools by Puppetry yet/);
  assert.doesNotMatch(turn.message, /Puppetry focus/);
  const film = await list({ ...NOA, countries: ['USA'], intendedMajor: 'Film' });
  assert.ok(film.statePatch.programs.every(school => school.facts.some(fact => /film and photography/.test(fact))));
});
