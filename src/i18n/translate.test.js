import test from 'node:test';
import assert from 'node:assert/strict';
import es from './es.js';
import { translator } from './translate.js';
import { GOAL_STEPS, EXPLORE_STEPS, UNDERGRAD_STEPS, goalState } from '../../lib/goal.js';
import { CV_OPTION, CV_QUESTION, NO_CV_OPTION, OPENING_OPTIONS } from '../../lib/first-visit.js';
import { FILE_READ, PROFILE_QUESTIONS } from '../../lib/profile-questions.js';
import { COMPLETE_PROFILE, PROFILE_KEPT, PROFILE_READY, STUDENT_FILE_FULL, STUDENT_FILE_READ, STUDENT_FILE_THIN, UNDERGRAD_QUESTIONS } from '../../lib/undergrad/profile-questions.js';
import { WORK_QUESTIONS, roundOptions } from '../../lib/candidate-facts.js';
import { NARRATIVE_QUESTIONS } from '../../lib/selection-continuity.js';
import { getPlan, PLAN_UPGRADE_MESSAGE } from '../../lib/plan-catalog.js';
import { ANALYSIS_READY_QUESTION, ANALYSIS_UPDATED_MESSAGE, EXPLORE_READY_MESSAGE } from '../../lib/analysis-summary.js';
import { firstPaidMessage, requestLine, storyOpening } from '../../lib/next-step.js';
import { asksStoryChange, changeStoryText, storyReadyMessage } from '../../lib/story-card.js';
import { LABELS } from '../../lib/reply-ideas.js';
import { reminderChoices } from '../../lib/reminders.js';
import { NEW_SESSION } from '../lib/new-session.js';
import { NO_JOBS, PLACE_QUESTION, ROLES_START, STUDY_INSTEAD, TITLE_QUESTION } from '../../lib/career-path.js';

const t = translator(es);

test('the wording the app itself writes on the Advisor screen is in the Spanish list', () => {
  const lead = text => text.split(' → ')[0];
  const now = Date.UTC(2026, 9, 5);
  const said = [
    ...GOAL_STEPS, ...EXPLORE_STEPS, ...UNDERGRAD_STEPS, ...Object.values(LABELS), ...OPENING_OPTIONS.filter(option => option !== 'MBA'), CV_OPTION, NO_CV_OPTION, lead(CV_QUESTION),
    ...[WORK_QUESTIONS, PROFILE_QUESTIONS, UNDERGRAD_QUESTIONS].flatMap(set => Object.values(set)).flatMap(item => [item.question, ...item.options]),
    ...[0, 1, 5, 10].flatMap(month => roundOptions(new Date(2026, month, 20))),
    ...Object.values(PROFILE_QUESTIONS).map(item => `${FILE_READ} ${item.question}`), ...Object.values(UNDERGRAD_QUESTIONS).flatMap(item => [`${STUDENT_FILE_READ} ${item.question}`, `${STUDENT_FILE_THIN} ${item.question}`]),
    COMPLETE_PROFILE, PROFILE_KEPT, lead(PROFILE_READY), STUDENT_FILE_FULL,
    ...NARRATIVE_QUESTIONS, ...getPlan('ai').features, lead(PLAN_UPGRADE_MESSAGE),
    lead(ANALYSIS_READY_QUESTION), ANALYSIS_UPDATED_MESSAGE, ...[EXPLORE_READY_MESSAGE, PLACE_QUESTION, NO_JOBS].flatMap(text => { const [asked, options] = text.split(' → '); return [asked, ...options.split(' | ')]; }), TITLE_QUESTION, ROLES_START, STUDY_INSTEAD, 'I am looking for open Sales Director jobs.',
    storyReadyMessage(1), storyReadyMessage(3), storyOpening([], { degree: 'MBA' }), firstPaidMessage('ai', { degree: 'MBA', postMbaGoal: 'Consulting' }), firstPaidMessage('ai_strategy', { degree: 'MBA' }),
    requestLine({ createdAt: now }),
    ...[1, 4].flatMap(day => reminderChoices(now + day * 86400000).map(choice => choice.label)),
  ];
  assert.deepEqual(said.filter(text => t(text) == null), []);
});

test('every step the goal line can name is in the Spanish list', () => {
  const base = { profile: { category: 'Graduate', degree: 'MBA', applicationRound: 'This round (January)' } };
  const steps = [
    {}, base, { ...base, cvText: 'cv', scores: { a: 1 } }, { ...base, scores: { a: 1 }, programs: [{}] }, { ...base, scores: { a: 1 }, programs: [{}], chosenSchools: ['A'] },
    { ...base, scores: { a: 1 }, programs: [{}], chosenSchools: ['A'], instantPlans: true }, { ...base, scores: { a: 1 }, programs: [{}], chosenSchools: ['A'], plan: 'ai' },
    { ...base, scores: { a: 1 }, programs: [{}], chosenSchools: ['A'], plan: 'ai', narrativeText: 'x' }, { ...base, scores: { a: 1 }, programs: [{}], chosenSchools: ['A'], plan: 'ai', narrativeText: 'x', cvText: 'cv' },
  ].map(goalState);
  for (const goal of steps) {
    assert.notEqual(t(goal.title), null, goal.title);
    if (goal.now) assert.doesNotMatch(t(goal.now), /\b(the|your|of|step)\b/i, goal.now);
  }
});

test('names, numbers and layout spaces survive', () => {
  assert.equal(t('Hi Dana.'), 'Hola, Dana.');
  assert.equal(t('Goal: MBA, January round'), 'Objetivo: MBA, convocatoria de enero');
  assert.equal(t('Your answer: '), 'Tu respuesta: ');
  assert.equal(t('Add London Business School MBA'), 'Añadir London Business School MBA');
  assert.equal(t('Save 1 school'), 'Guardar 1 escuela');
});

test('what students and the AI write is left alone', () => {
  for (const text of ['I led a team of 8 through a launch.', 'Your story is ready. My own second sentence is here.', 'London Business School', '']) assert.equal(t(text), null);
});

test('the words put in the box for a change are recognised in every language', () => {
  for (const language of ['English', 'Spanish', 'Hebrew', 'Arabic', 'Chinese', 'French', 'Portuguese']) assert.ok(asksStoryChange(`${changeStoryText(language)}el título`));
});

test('every reason the scoring can give is in the Spanish list', async () => {
  const { readFileSync } = await import('node:fs');
  const code = readFileSync(new URL('../../lib/kpi-engine.js', import.meta.url), 'utf8');
  const fill = { gpa: '3.6', testScore: '690', years: '41', 'facts.track': 'MBA', dimensionName: 'Testing' };
  const reasons = [...code.matchAll(/(['`])([A-Z$][^'`\n]{2,40} — [^'`\n]+ — [^'`\n]+)\1/g)]
    .map(match => match[2].replace(/\$\{([^}]+)\}/g, (_, name) => fill[name] || (/testType \|\|/.test(name) ? 'Your test' : 'GMAT')));
  assert.ok(reasons.length > 70, `${reasons.length} found`);
  assert.deepEqual(reasons.filter(text => t(text) == null), []);
});

test('the names of what is scored, and of the plans, are in the Spanish list', async () => {
  const { TRACK_CONFIG, trackConfig } = await import('../trackConfig.js');
  const tracks = Object.entries(TRACK_CONFIG || trackConfig || {}).filter(([name]) => !/under/i.test(name));
  assert.ok(tracks.length > 2);
  const names = tracks.flatMap(([, track]) => [track.scoreLabel, track.docLabel, ...track.kpis.map(item => item[1])]);
  const plans = ['free', 'ai', 'ai_strategy'].flatMap(id => getPlan(id).features);
  assert.deepEqual([...names, ...plans].filter(text => t(text) == null), []);
});

test('a message a student might type is not changed by a pattern', () => {
  for (const text of ['Tech — I like it — because it is fun', 'Choose me', 'Hello everyone', 'Is Oxford good?']) assert.equal(t(text), null, text);
});

const others = { ar: 'Arabic', fr: 'French', he: 'Hebrew', pt: 'Portuguese', zh: 'Chinese' };
for (const [code, name] of Object.entries(others)) {
  test(`${name} has every word and pattern Spanish has`, async () => {
    const { default: pack } = await import(`./${code}.js`);
    assert.equal(pack.code, code);
    assert.deepEqual(Object.keys(es.words).filter(key => !pack.words[key]?.trim()), []);
    assert.deepEqual(Object.keys(pack.words).filter(key => !(key in es.words)), []);
    assert.deepEqual(pack.patterns.map(([pattern]) => String(pattern)), es.patterns.map(([pattern]) => String(pattern)));
    assert.equal(pack.dir, ['ar', 'he'].includes(code) ? 'rtl' : undefined);
    // Nothing a pattern writes may be broken.
    const say = translator(pack);
    for (const text of ['Goal: MBA, January round', 'Save 1 school', 'Save 3 schools', '5 days', 'Hi Dana.', 'My schools: LBS, INSEAD.', 'Sent on 5 October']) {
      assert.ok(say(text), text);
      assert.doesNotMatch(say(text), /undefined|null|NaN/, text);
    }
  });
}

test('the chat shows a turn in two parts, and both are in every language', async () => {
  const { splitQuestion } = await import('../../lib/advisor-turn.js');
  const { RESEARCH_QUESTIONS } = await import('../../lib/candidate-facts.js');
  const questions = [...Object.values(PROFILE_QUESTIONS).map(item => `${FILE_READ} ${item.question}`), ...Object.values(UNDERGRAD_QUESTIONS).flatMap(item => [`${STUDENT_FILE_READ} ${item.question}`, `${STUDENT_FILE_THIN} ${item.question}`]), ...Object.values(RESEARCH_QUESTIONS).map(item => item.question)];
  const turns = [...questions, PROFILE_READY.split(' → ')[0], PROFILE_KEPT, STUDENT_FILE_FULL, `${STUDENT_FILE_FULL} ${PROFILE_READY.split(' → ')[0]}`, ANALYSIS_READY_QUESTION.split(' → ')[0],
    "Based on grade 11, Engineering focus, GPA 3.8, here's a starting list: 7 Reach, 5 Target. None of these is Likely yet. Want me to look for one?",
    'We do not have this school’s typical GRE score.', 'No level yet · We do not have this school’s typical scores.', 'A first list. Add this to make it better:', 'a professor you want to work with',
    "Based on grade 11, Engineering focus, here's a starting list: 4 Reach, 5 Target, 3 Likely. Want to see why one is a Reach?"];
  const missing = [];
  for (const code of ['es', 'fr', 'pt', 'he', 'ar', 'zh']) {
    const say = translator((await import(`./${code}.js`)).default);
    for (const turn of turns) for (const part of Object.values(splitQuestion(turn))) if (part && say(part) == null) missing.push(`${code}: ${part}`);
  }
  assert.deepEqual([...new Set(missing)], []);
});

test('the questions the story starts with are known in every language', async () => {
  const { NARRATIVE_QUESTIONS, PHD_RESEARCH_QUESTIONS } = await import('../../lib/selection-continuity.js');
  for (const code of ['es', 'he', 'fr', 'pt', 'ar', 'zh']) {
    const say = translator((await import(`./${code}.js`)).default);
    for (const question of [...(NARRATIVE_QUESTIONS || []), ...PHD_RESEARCH_QUESTIONS, "Your targets are locked in. Now let's shape your Narrative & Strategy."]) assert.ok(say(question), `${code}: ${question}`);
  }
});

test('the "New session" question is in every language', async () => {
  for (const code of ['es', 'fr', 'pt', 'he', 'ar', 'zh']) {
    const pack = (await import(`./${code}.js`)).default;
    const translate = translator(pack);
    for (const text of Object.values(NEW_SESSION)) assert.ok(translate(text), `${code}: ${text}`);
  }
});

test('the first step after a plan is opened is known with the sentence that follows it', () => {
  const said = t(firstPaidMessage('ai_strategy', { degree: 'MBA', postMbaGoal: 'Consulting' }));
  assert.ok(said);
  assert.doesNotMatch(said, /assigning|consulting/);
});

test('what is said about places, limits and dates is in every language', async () => {
  const { deadlineAlerts } = await import('../../lib/deadlines.js');
  const { savedLine, statedWishes, wishesReply } = await import('../../lib/stated-wishes.js');
  const { GOAL_SAVED } = await import('../../lib/first-visit.js');
  const wishes = statedWishes('Europe, one year program, under 90,000 euros, starting September 2027', { category: 'Graduate' });
  const alerts = [[2027, 0, 1], [2027, 1, 10]].flatMap(date => [{ category: 'Undergraduate', grade: '12', countries: ['UK', 'Netherlands', 'USA'] }, { category: 'Graduate', degree: 'MBA' }]
    .flatMap(profile => deadlineAlerts({ profile, programs: [{ name: 'Cambridge Judge' }] }, new Date(...date).getTime())));
  const said = [...alerts.flatMap(item => [item.title, item.note]), '1 day left', '12 days left', savedLine(wishes), wishesReply(wishes, {}, { hasList: true }).split(' → ')[0], GOAL_SAVED,
    'No schools in the UK or the Netherlands on this list yet.', 'None of the suggested schools is in the UK or the Netherlands.', 'Not checked by cost or length yet. Look at each school’s own page.'].filter(Boolean);
  for (const language of ['es', 'he', 'ar', 'zh', 'fr', 'pt']) {
    const say = translator((await import(`./${language}.js`)).default);
    for (const text of said) {
      assert.notEqual(say(text), null, `${language}: ${text}`);
      assert.doesNotMatch(say(text), /\b(?:the|year|or|start in|Netherlands)\b/, `${language}: ${text}`);
    }
  }
});
