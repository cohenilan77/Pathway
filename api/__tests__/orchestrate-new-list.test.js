import test from 'node:test';
import assert from 'node:assert/strict';
import { handleUndergradSchoolListRequest } from '../../lib/undergrad/handle-school-list.js';

const profile = { category: 'Undergraduate', degree: 'Undergraduate', grade: '12', gpa: 3.3, satScore: 1250, intendedMajor: 'Business', countries: ['USA'] };
const programs = [{ name: 'Example College', sourceTag: 'school_catalog', tier: 'possible' }];

test('a signed-in student with a list gets a new one when asked, and the same one otherwise', async () => {
  const rebuilt = await handleUndergradSchoolListRequest('new-list-test', 'Build a new list', { profile, programs }, []);
  assert.ok(rebuilt.statePatch.programs.length >= 6);
  assert.ok(rebuilt.statePatch.programs.every((item) => item.sourceTag === 'school_catalog' && item.name !== 'Example College'));
  const kept = await handleUndergradSchoolListRequest('new-list-test', 'Show me my school list', { profile, programs }, []);
  assert.equal(kept.statePatch.programs, undefined);
  assert.match(kept.message, /Build a new list/);
});
