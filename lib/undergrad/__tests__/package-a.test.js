// Acceptance checks for the undergraduate items U1 to U9 and U11.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.UNDERGRAD_RAIL_V2 = 'false';

import { undergradStep } from '../next.js';
import { levelSummary, testScores } from '../level.js';
import { handleUndergradSchoolListRequest } from '../handle-school-list.js';
import { looksLikeUndergradSchoolListRequest } from '../school-list-intent.js';
import { buildRoadmap } from '../agents/roadmap-agent.js';
import { journeyStages } from '../candidate-view.js';
import { schoolRows } from '../../platform-view.js';
import { schoolProgress, sentChange, peopleChange } from '../../school-progress.js';
import { undergradFreeExhausted } from '../../undergrad-free-tier.js';
import { UndergradAgent } from '../../agents/UndergradAgent.js';
import { setUserData } from '../../db.js';
import { normalizeUndergradAdvisorOutput } from '../advisor-output.js';
import { runScheduledNagger } from '../engine.js';
import { makeTask } from '../schemas.js';
import { parseOptions } from '../../advisor-turn.js';
import { normalizeProgramList } from '../../program-normalizer.js';

const LIST = 'Show me a possible list of schools based on my profile.';

// One chat turn through the list handler, the way the page replays it.
async function talk(profile, messages) {
  const history = [];
  let result;
  let state = { category: 'Undergraduate', ...profile };
  for (const message of messages) {
    history.push({ role: 'user', text: message });
    assert.ok(looksLikeUndergradSchoolListRequest(message, history), `routed: ${message}`);
    result = await handleUndergradSchoolListRequest(`c_${messages.join()}`, message, { profile: state }, history);
    state = { ...state, ...result.statePatch.profile };
    // Stored as the page and the server store it.
    history.push({ role: 'ai', text: normalizeUndergradAdvisorOutput(result.message, { message }).chatMessage });
  }
  return { result, profile: state, history };
}

test('U1: a saved task comes back with the tasks already stored', async () => {
  await setUserData('u1', { undergrad: { tasks: [{ id: 'old', title: 'Old task', status: 'todo' }] } });
  const agent = new UndergradAgent();
  const turns = [
    [{ type: 'tool_use', id: 'a', name: 'save_task', input: { title: 'New task', area: 'Activities' } }],
    [{ type: 'tool_use', id: 'b', name: 'end_turn_response', input: { message: 'Saved.', options: [] } }],
  ];
  agent.execute = async () => { const toolUses = turns.shift(); return { stopReason: 'tool_use', toolUses, raw: { content: toolUses } }; };
  const turn = await agent.handle('u1', 'Add a task', { candidateState: { profile: { category: 'Undergraduate', grade: '11' } } });
  assert.deepEqual(turn.statePatch.undergrad.tasks.map(task => task.title), ['Old task', 'New task']);
});

test('U2: two chosen schools give two records; ticking send marks one sent', () => {
  const profile = { category: 'Undergraduate', grade: '12', testScore: 'SAT 1350' };
  let planner = {};
  const rows = () => ['MIT', 'NYU'].map(school => schoolProgress(school, { planner, profile }));
  assert.equal(rows().length, 2);
  planner = sentChange('MIT', true);
  assert.ok(rows()[0].sent);
  assert.equal(rows()[0].share, 1);
  const shares = rows().reduce((sum, row) => sum + row.share, 0) / 2;
  const stage = journeyStages({ applied: shares }).find(item => item.key === 'applications');
  assert.equal(stage.progress, Math.round(shares * 100));
});

test('U3: the gap is given only with a score, and only for schools we hold', () => {
  const none = levelSummary({ profile: {}, chosenSchools: ['MIT', 'Local College'] });
  assert.equal(none.now, 'You now: Not told yet');
  assert.equal(none.schools[0].text, 'MIT: middle SAT about 1540. Add a score to compare');
  assert.equal(none.schools[1].text, "Local College: We don't hold figures for this school. Check its site.");
  assert.ok(!none.gaps.some(gap => /points/.test(gap)));

  const some = levelSummary({ profile: { testScore: 'SAT 1350', usualGrades: 'A and B' }, chosenSchools: ['MIT'] });
  assert.equal(some.now, 'You now: SAT 1350 · grades A and B');
  assert.equal(some.schools[0].text, 'MIT: middle SAT about 1540. You are 190 below.');
  assert.equal(some.gaps.length, 3);
  assert.match(levelSummary({ profile: { actScore: 36 }, chosenSchools: ['MIT'] }).schools[0].text, /ACT about 35\. You are at the middle score or above\./);
  assert.deepEqual(testScores({ tests: 'PSAT 1100' }), { sat: null, act: null });
});

test('U4: grades and score are asked once, then no fit is claimed without a score', async () => {
  const base = { grade: '11', intendedMajor: 'Engineering' };
  const first = await talk(base, [LIST]);
  assert.match(first.result.message, /^What grades do you usually get\?/);
  const { result, profile, history } = await talk(base, [LIST, 'Skip', 'Not yet']);
  assert.equal(profile.usualGrades, 'Skip');
  assert.equal(profile.testAnswer, 'Not yet');
  assert.match(result.message, /\d Reach, \d Selective, \d More open\. .*Add a test score to see your level\./);
  assert.doesNotMatch(result.message, /Target|Likely/);
  assert.ok(result.statePatch.programs.every(school => (school.fit == null || school.admitRate < 15) && !/academic/.test(school.notes)));
  const rows = schoolRows({ programs: result.statePatch.programs, profile: { category: 'Undergraduate', ...profile } });
  // A school that admits under 15% is a Reach for everyone; the rest get no level.
  assert.ok(rows.every(row => ['Reach', 'Selective', 'More open'].includes(row.tierLabel) && (row.tierLabel === 'Reach') === (row.admitRate < 15)));
  assert.equal(undergradFreeExhausted(history, {}), false);

  const scored = await talk(base, [LIST, 'A and B', '1350']);
  assert.equal(scored.profile.satScore, 1350);
  assert.equal(scored.profile.testScore, 'SAT 1350');
  assert.match(scored.result.message, /\d Reach/);
  // Only a school that gives no middle score is left without a level.
  for (const school of scored.result.statePatch.programs) assert.equal(/Selective|More open/.test(school.tierLabel), !school.medianSAT && school.admitRate >= 15, school.name);
});

test('U4: answers to the two questions do not count towards the free chat', () => {
  const onboarded = { activities: 'Debate', testScore: '1400', intendedMajor: 'CS' };
  const chat = Array.from({ length: 11 }, (_, i) => ({ role: 'user', text: `m${i}` }));
  chat.push({ role: 'ai', text: 'What grades do you usually get? → Skip' }, { role: 'user', text: 'Skip' });
  assert.equal(undergradFreeExhausted(chat, onboarded), false);
});

test('U4: an older list with no score shows no fit and only the school note', () => {
  const [row] = schoolRows({
    programs: [{ name: 'MIT', fit: 88, tierLabel: 'Strong Fit', admitRate: 4, admitRateSource: 'Curated undergrad database (hotfix)', notes: 'well within reach academically; strong in cs — old note' }],
    profile: { category: 'Undergraduate' },
  });
  assert.equal(row.tierLabel, 'Reach');
  assert.match(row.reason, /A reach for everyone/);
  assert.doesNotMatch(row.explanation, /within reach/);
  assert.equal(row.admitRateSource, 'Approximate, from school reports'); // U5
});

test('U6: the step asks for grade, then interests, and two answers reach the list', async () => {
  assert.equal(undergradStep({ profile: {} }).title, 'Tell me your grade');
  assert.equal(undergradStep({ profile: { grade: '11' } }).title, 'What do you like studying?');
  assert.equal(undergradStep({ profile: { grade: '11' } }).message, LIST);
  const { profile } = await talk({}, [LIST, '11th', 'Not sure yet']);
  const step = undergradStep({ profile });
  assert.equal(step.id, 'list');
  assert.equal(step.at, 3);
});

test('U7: nothing is dated after 1 January for grade 12, and grade 11 writes in 2027', () => {
  const now = Date.UTC(2026, 11, 30);
  const twelve = buildRoadmap({ profile: {}, grade: '12', now });
  assert.ok(twelve.every(item => item.deadline <= '2027-01-01' && item.deadline > '2026-12-30'));
  const statement = buildRoadmap({ profile: {}, grade: '11', now }).find(item => item.area === 'Essays');
  assert.equal(statement.deadline, '2027-09-01');
});

test('U8: grade 12 walks from essay to the waiting step', () => {
  const base = { profile: { grade: '12', intendedMajor: 'CS' }, programs: [{ name: 'MIT' }], chosenSchools: ['MIT'], plan: 'ai' };
  assert.equal(undergradStep(base).id, 'essays');
  const essays = { MIT: { text: 'My essay.' } };
  const soon = { tasks: [{ id: 't', title: 'Task', status: 'todo', deadline: '2020-01-01' }] };
  assert.equal(undergradStep({ ...base, essays, undergrad: soon }).id, 'task');
  const ask = undergradStep({ ...base, essays });
  assert.deepEqual([ask.id, ask.panel], ['recommenders', 'MIT']);
  const send = undergradStep({ ...base, essays, planner: peopleChange('MIT', true) });
  assert.deepEqual([send.id, send.panel], ['send', 'MIT']);
  const planner = { ...peopleChange('MIT', true), ...sentChange('MIT', true) };
  const talkStep = undergradStep({ ...base, essays, planner });
  assert.deepEqual([talkStep.id, talkStep.doc, talkStep.school], ['interview', 'interview', 'MIT']);
  const done = undergradStep({ ...base, essays, planner, chat: [{ role: 'user', text: "I'd like to do my mock interview for MIT." }] });
  assert.equal(done.title, 'Sent. Tell me when a school replies.');
  // Ticked and sent with no essay saved here is waiting too.
  assert.equal(undergradStep({ ...base, planner, interviews: { MIT: {} , x: 1 } }).id, 'waiting');
});

test('U8: grade 11 starts the statement in summer and is never told to send', () => {
  const base = { profile: { grade: '11', intendedMajor: 'CS' }, programs: [{ name: 'MIT' }], chosenSchools: ['MIT'], plan: 'ai' };
  assert.equal(undergradStep({ ...base, now: Date.UTC(2027, 6, 1) }).id, 'essays');
  assert.equal(undergradStep({ ...base, now: Date.UTC(2026, 11, 30) }), null);
});

test('U9: grades 9 and 10 never get an essay step', () => {
  for (const grade of ['9', '10']) {
    const step = undergradStep({ profile: { grade }, programs: [{ name: 'MIT' }], chosenSchools: ['MIT'], plan: 'ai', essayReviews: { MIT: { specificFeedback: [{ issue: 'x' }] } } });
    assert.equal(step, null);
  }
  const buy = undergradStep({ profile: { grade: '9' }, programs: [{ name: 'MIT' }], chosenSchools: ['MIT'] });
  assert.doesNotMatch(buy.why, /essay/);
});

test('U11: a scored practice round counts towards tests', () => {
  const stage = journeyStages({ undergrad: { practice: { sat: { score: 1200 } } } }).find(item => item.key === 'testing');
  assert.ok(stage.progress > 0);
});

test('the score question is stored as written, with its chip, and both replies give a list', async () => {
  for (const grade of ['11', '12']) {
    const base = { grade, intendedMajor: 'Engineering' };
    const asked = await talk(base, [LIST, 'A and B']);
    const stored = asked.history.at(-1).text;
    assert.equal(stored, 'Have an SAT or ACT score? Type it. → Not yet');
    assert.deepEqual(parseOptions(stored).options, ['Not yet']);
    const act = await talk(base, [LIST, 'A and B', 'ACT 28']);
    assert.equal(act.profile.actScore, 28);
    assert.equal(act.result.statePatch.programs.length, 12);
    assert.ok(act.result.statePatch.programs.some(school => school.tier !== 'reach'));
    assert.equal((await talk(base, [LIST, 'A and B', 'Not yet'])).result.statePatch.programs.length, 12);
  }
});

test('a question already asked is not asked again', async () => {
  const unsure = await talk({ grade: '11' }, [LIST, 'Not sure yet', LIST]);
  assert.match(unsure.result.message, /^Have an SAT or ACT score/);
  const done = await talk({ grade: '11' }, [LIST, 'Not sure yet', LIST, LIST]);
  assert.ok(done.result.statePatch.programs.length);
});

test('a list made before the score is rated once a score is given', async () => {
  const made = await talk({ grade: '11', intendedMajor: 'Engineering' }, [LIST, 'Skip', 'Not yet']);
  const saved = normalizeProgramList(made.result.statePatch.programs);
  const unrated = schoolRows({ programs: [{ name: 'Local College', tier: 'stretch', tierLabel: 'Stretch' }] })[0];
  assert.equal(unrated.tierLabel, null);
  const rows = schoolRows({ programs: saved, profile: { category: 'Undergraduate', testScore: 'SAT 1350', usualGrades: 'A and B' } });
  // A school that gives no middle score keeps no level.
  for (const row of rows) assert.equal(row.tier != null, !!saved.find(item => item.name === row.name).medianSAT || row.admitRate < 15, row.name);
  assert.ok(rows.some(row => ['Target', 'Likely'].includes(row.tierLabel)));
});

test('a score on file reads Score added', () => {
  const [part] = schoolProgress('MIT', { profile: { category: 'Undergraduate', satScore: 1350 } }).parts;
  assert.deepEqual([part.done, part.note], [true, 'Score added']);
});

test('a stored grade 12 roadmap is moved back before 1 January when read', () => {
  const stored = {
    profile: { monthlySnapshots: [{ month: '2026-12', grade: '12' }] },
    roadmap: [
      { id: 'a', title: 'Draft', section: 'Application season', deadline: '2027-10-26', status: 'todo' },
      { id: 'b', title: 'Done', section: 'Submission season', deadline: '2027-12-25', status: 'done' },
    ],
    calendar: [{ id: 'c', type: 'milestone', title: 'Draft', date: '2027-10-26', status: 'scheduled' }],
  };
  const { state } = runScheduledNagger(stored, { now: Date.UTC(2026, 11, 30) });
  assert.equal(state.roadmap[0].deadline, '2027-01-01');
  assert.equal(state.roadmap[1].deadline, '2027-12-25');
  assert.equal(state.calendar[0].date, '2027-01-01');
});

test('task titles keep 60 characters, and a saved essay counts', () => {
  const title = 'Ask your maths teacher about a recommendation letter';
  assert.equal(makeTask({ title }).header, title);
  assert.equal(journeyStages({ written: 1 }).find(item => item.key === 'essays').progress, 34);
});
