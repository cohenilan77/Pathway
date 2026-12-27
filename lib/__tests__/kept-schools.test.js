import test from 'node:test';
import assert from 'node:assert/strict';
import { keepChosen, visibleSchools } from '../platform-view.js';

const school = (name, location = 'Boston, MA') => ({ name, location });

test('a new list keeps every chosen school', () => {
  const before = [school('Alpha'), school('Beta'), school('Gamma')];
  const { programs, chosen } = keepChosen({ programs: [school('Alpha'), school('Delta')], previous: before, chosen: ['Alpha', 'Beta'] });
  assert.deepEqual(programs.map(item => item.name), ['Alpha', 'Delta', 'Beta']);
  assert.deepEqual(chosen, ['Alpha', 'Beta']);
  // A reply that names fewer schools does not drop the rest.
  assert.deepEqual(keepChosen({ programs, previous: before, chosen: ['Alpha', 'Beta'], replied: ['Delta'] }).chosen, ['Alpha', 'Beta', 'Delta']);
});

test('a kept school says why it stands apart, until it is removed', () => {
  const { programs } = keepChosen({ programs: [school('Alpha')], previous: [school('Beta'), school('Away', 'London, UK')], chosen: ['Beta', 'Away'] });
  const view = visibleSchools({ programs, chosen: ['Beta', 'Away'], profile: { excludedCountries: ['UK'] } });
  assert.deepEqual(view.chosen, ['Beta', 'Away']);
  assert.deepEqual(view.kept, { Beta: 'not-listed', Away: 'ruled-out' });
  // Removed, it is no longer part of the list.
  assert.deepEqual(visibleSchools({ programs, chosen: [] }).programs.map(item => item.name), ['Alpha']);
});

test('a chosen school with no record on the list is named as not listed', () => {
  assert.deepEqual(visibleSchools({ programs: [school('Alpha')], chosen: ['Zeta'] }).kept, { Zeta: 'not-listed' });
  assert.deepEqual(visibleSchools({ programs: [], chosen: ['Zeta'] }).kept, {});
});
