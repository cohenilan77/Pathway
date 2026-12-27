import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { savedListTab } from '../../../../lib/platform-view.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const appSrc = readFileSync(path.join(here, '..', '..', '..', 'App.jsx'), 'utf8');
const chatFirst = readFileSync(path.join(here, '..', 'AdvisorChatFirst.jsx'), 'utf8');

test('App wires the graduate degree sub-choice before the opening-path resolver', () => {
  // The degree capture must run first so a typed "MBA" is saved as a degree,
  // not re-read as a category by resolveOpeningPathChoice.
  assert.match(appSrc, /needsGraduateDegree\(profile\)/);
  assert.match(appSrc, /resolveGraduateDegreeChoice\(raw_t\)/);
  const degreeIdx = appSrc.indexOf('const awaitingGraduateDegree = needsGraduateDegree(profile)');
  const openingIdx = appSrc.indexOf('resolveOpeningPathChoice(raw_t)');
  assert.ok(degreeIdx > -1 && openingIdx > -1 && degreeIdx < openingIdx, 'degree capture must precede opening-path resolution');
});

test('degree capture only fires right after the degree prompt was asked', () => {
  // Regression: a placeholder degree from an older session must not swallow
  // unrelated messages (e.g. a narrative reply). Capture is gated on the last
  // advisor message being the degree prompt.
  assert.match(appSrc, /const lastAiText = \[\.\.\.chat\]\.reverse\(\)\.find\(m => m\.role === 'ai'\)\?\.text/);
  assert.match(appSrc, /awaitingGraduateDegree = needsGraduateDegree\(profile\)\s*\n\s*&& \(lastAiText === GRADUATE_DEGREE_PROMPT \|\| lastAiText === GRADUATE_DEGREE_OTHER_PROMPT\)/);
});

test('App shows the graduate degree bubbles after the Graduate opening choice', () => {
  assert.match(appSrc, /if \(needsGraduateDegree\(requestProfile\)\) \{/);
  assert.match(appSrc, /text: GRADUATE_DEGREE_PROMPT/);
});

test('App keeps the input open and asks for the exact degree on Other', () => {
  assert.match(appSrc, /choice\?\.other/);
  assert.match(appSrc, /text: GRADUATE_DEGREE_OTHER_PROMPT/);
});

test('App saves the typed/clicked degree as category Graduate + degree', () => {
  assert.match(appSrc, /category: 'Graduate', degree: choice\.degree/);
});

test('App derives the stepper from saved work, not from message text', () => {
  assert.match(appSrc, /const stepIdx = useMemo\(\(\) => completedStageIndex\(\{/);
  assert.doesNotMatch(appSrc, /setStepIdx/);
  assert.doesNotMatch(appSrc, /function getStageAdvancementTrigger/);
});

test('App asks the agent to explain when the candidate jumps ahead', () => {
  assert.match(appSrc, /explainIfTooEarly\(/);
  assert.match(appSrc, /STAGE GUARDRAIL/);
});

test('the narrative handoff message uses the Narrative & Strategy wording', () => {
  assert.match(appSrc, /Now let's shape your Narrative & Strategy/);
  assert.match(chatFirst, /Now let's shape your Narrative & Strategy/);
});

test('the chat renders trailing "→ a | b" options as clickable bubbles', () => {
  // Both the graduate degree prompt and any agent question use this contract.
  assert.match(chatFirst, /const OPTIONS_PATTERN = \/→\\s\*\(\[\\s\\S\]\+\)\$\//);
  assert.match(chatFirst, /parseOptions/);
});

test('saved program-list recovery is local and missing lists force generation', () => {
  assert.match(appSrc, /PROGRAM_LIST_RECOVERY/);
  // Only an explicit list request re-surfaces the saved list — a bare
  // "continue" must advance the journey instead (see the isBareAdvance tests
  // below), so this branch is gated on isExplicitListRequest, not a raw
  // isSchoolListRequest/isProgramRecovery check.
  assert.match(appSrc, /isExplicitListRequest && hasSavedPrograms && !explicitRegenerateProgramList/);
  assert.match(appSrc, /PROGRAM LIST RECOVERY:[\s\S]*MUST include a valid <PROGRAMS>/);
  // Graduates read a saved list in Schools on the redesigned screens, and in the thread otherwise.
  assert.equal(savedListTab('Graduate', true), 'schools');
  assert.equal(savedListTab('Graduate', false), 'advisor');
  assert.equal(savedListTab('Undergraduate', true), 'universities');
  assert.equal(savedListTab('Undergraduate', false), 'universities');
  assert.match(appSrc, /setCandTab\(savedListTab\(profile\?\.category, inShell\)\);/);
  assert.match(appSrc, /gateProgramReadyReply/);
});

test('locked targets make next continue narrative instead of reopening the list', () => {
  const postTargetIdx = appSrc.indexOf('const isPostTargetNarrativeContinue = hasLockedTargets');
  const recoveryIdx = appSrc.indexOf('// A saved list is already the source of truth');
  assert.ok(postTargetIdx > -1 && recoveryIdx > -1 && postTargetIdx < recoveryIdx, 'post-target narrative continuation must run before list recovery');
  assert.match(appSrc, /Now let's continue your Narrative & Strategy/);
});
