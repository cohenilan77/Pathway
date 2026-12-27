import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { keepChosen } from '../../../../lib/platform-view.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const appSrc = readFileSync(path.join(here, '..', '..', '..', 'App.jsx'), 'utf8');

test('the early target-selection setStepIdx(4) shortcut is removed', () => {
  // The Programs → Narrative move must not fire just because the message text
  // looks like a target selection.
  assert.ok(
    !appSrc.includes('if (isTargetSelection && !isLegacyCandidateCategory(profile))'),
    'the isTargetSelection → setStepIdx(4) shortcut must be gone',
  );
});

test('confirmTargetSchools stays the deterministic Programs → Narrative gate', () => {
  assert.match(appSrc, /const confirmTargetSchools = useCallback\(\(schools\) => \{/);
  assert.match(appSrc, /setChosenSchools\(confirmed\);/);
  assert.match(appSrc, /Now let's shape your Narrative & Strategy\./);
});

test('parsed chosenSchools saves first, and the stepper is derived from it', () => {
  assert.match(appSrc, /const narrativeProgramValidation = validateProgramList\(parsed\.programs\?\.length \? parsed\.programs : programs\);/);
  assert.match(appSrc, /const confirmedFromList = \[\.\.\.new Set/);
  // On the redesigned screens a reply to a new list adds to the schools already
  // chosen; it never replaces or clears them.
  const before = [{ name: 'Alpha' }, { name: 'Beta' }];
  const after = keepChosen({ programs: [{ name: 'Gamma' }], previous: before, chosen: ['Alpha', 'Beta'], replied: ['Gamma'] });
  assert.deepEqual(after.chosen, ['Alpha', 'Beta', 'Gamma']);
  assert.deepEqual(after.programs.map(program => program.name), ['Gamma', 'Alpha', 'Beta']);
  assert.match(appSrc, /parsed\.chosenSchools = keepsChoices && parsed\.programs\?\.length\s*\? keepChosen\(/);
  assert.match(appSrc, /regeneratedProgramList && !keepsChoices\) setChosenSchools\(null\);/);
  assert.match(appSrc, /setChosenSchools\(parsed\.chosenSchools\);/);
  assert.match(appSrc, /const stepIdx = useMemo\(\(\) => completedStageIndex\(\{/);
  assert.doesNotMatch(appSrc, /setStepIdx/);
});
