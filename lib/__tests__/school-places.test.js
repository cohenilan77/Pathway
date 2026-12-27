import test from 'node:test';
import assert from 'node:assert/strict';
import { statedPlaces, placeOf, listMissesPlaces } from '../exclusions.js';
import { startingRows } from '../platform-view.js';
import { isSchoolListRequest } from '../candidate-facts.js';
import { asksForPlaces, listForPlaces } from '../school-places.js';

const school = (name, location) => ({ name, location });

test('a stated country is read from the saved answer, and "anywhere" states none', () => {
  assert.deepEqual(statedPlaces({ targetCountries: ['UK'] }), ['UK']);
  assert.deepEqual(statedPlaces({ destination: 'USA, Europe' }), ['USA', 'Europe']);
  assert.deepEqual(statedPlaces({ destination: 'Global' }), []);
  assert.deepEqual(statedPlaces({ destination: 'Anywhere except USA' }), []);
  assert.deepEqual(statedPlaces(null), []);
});

test('each school is inside, outside or of unknown location', () => {
  assert.equal(placeOf(school('LBS MBA', 'London, UK'), ['UK']), 'inside');
  assert.equal(placeOf(school('LBS MBA', 'London, UK'), ['Europe']), 'inside');
  assert.equal(placeOf(school('Wharton MBA', 'Philadelphia, PA'), ['UK']), 'outside');
  assert.equal(placeOf(school('Wharton MBA', 'USA'), ['UK']), 'outside');
  assert.equal(placeOf(school('INSEAD MBA', 'Fontainebleau / Singapore'), ['Singapore']), 'inside');
  assert.equal(placeOf(school('Some MBA', ''), ['UK']), 'unknown');
});

test('a list with no school where the candidate wants to study has not answered them', () => {
  const us = [school('Wharton MBA', 'USA'), school('Tuck MBA', 'Hanover, NH')];
  assert.equal(listMissesPlaces(us, { targetCountries: ['UK'] }), true);
  assert.equal(listMissesPlaces([...us, school('LBS MBA', 'London, UK')], { targetCountries: ['UK'] }), false);
  assert.equal(listMissesPlaces(us, { destination: 'Global' }), false);
  assert.equal(listMissesPlaces([], { targetCountries: ['UK'] }), false);
});

test('asking again for the stated places counts as a school list request', () => {
  assert.equal(isSchoolListRequest(listForPlaces(['UK'])), true);
  assert.match(listForPlaces(['UK', 'France']), /regenerate my school list.*the UK or France/i);
});

test('a saved list is only replaced by the request made for the stated places', () => {
  const us = [school('Wharton MBA', 'USA')];
  const profile = { targetCountries: ['UK'] };
  assert.equal(asksForPlaces(listForPlaces(['UK']), us, profile), true);
  assert.equal(asksForPlaces('Recommend my portfolio', us, profile), false);
  assert.equal(asksForPlaces(listForPlaces(['UK']), [school('LBS MBA', 'London, UK')], profile), false);
});

test('the short list takes two from each level, then fills with the best left', () => {
  const row = (name, tier, fit) => ({ name, tier, fit });
  const rows = [row('a', 'safe', 95), row('b', 'safe', 94), row('c', 'safe', 93), row('d', 'possible', 70), row('e', 'possible', 69), row('f', 'possible', 68), row('g', 'stretch', 40)];
  assert.deepEqual(startingRows(rows).map(item => item.name), ['a', 'b', 'c', 'd', 'e', 'g']);
  assert.deepEqual(startingRows(rows.slice(0, 3)).map(item => item.name), ['a', 'b', 'c']);
  const even = [row('a', 'possible', 80), row('b', 'possible', 79)];
  assert.equal(startingRows(even).length, 2);
});
