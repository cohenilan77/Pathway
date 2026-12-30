import test from 'node:test';
import assert from 'node:assert/strict';
import { degreeInfo, degreeSwitch } from '../degrees.js';
import { firstPaidMessage, nextStep, storyOpening } from '../next-step.js';
import { goalState } from '../goal.js';
import { GRADUATE_DEGREE_UNSURE_PROMPT, needsGraduateDegree, resolveGraduateDegreeChoice } from '../candidate-stage-flow.js';
import { buildCandidateFacts, buildComplementaryQuestion, careerReply } from '../candidate-facts.js';
import { firstWorkQuestion, noCvStep } from '../first-visit.js';
import { scoreCandidateKPIs } from '../kpi-engine.js';
import { normalizeProfileFacts } from '../profile-facts.js';
import { correctionReply } from '../story-correction.js';
import { storyFromText } from '../story-card.js';
import { buildTracker } from '../insight-tracker.js';
import { normalizeProgram } from '../program-normalizer.js';
import { HybridCoordinator } from '../hybrid-coordinator.js';
import { InterviewAgent } from '../agents/sub/InterviewAgent.js';
import { EssayAgent } from '../agents/sub/EssayAgent.js';

const llm = { category: 'Graduate', degree: 'LLM' };
const phd = { category: 'Postgraduate / Doctoral', degree: 'PhD' };
const stages = profile => {
  const chosen = { profile, scores: { overall: 60 }, cvText: 'cv', programs: [{ name: 'Leiden' }], chosenSchools: ['Leiden'], plan: 'ai' };
  const ready = { ...chosen, narrative: 'x', essays: { Leiden: { text: 'draft' } } };
  const asked = { ...ready, planner: { 'recommenders:Leiden': true } };
  const sent = { ...ready, planner: { 'recommenders:Leiden': true, 'sent:Leiden': true } };
  return [chosen, { ...chosen, narrative: 'x' }, ready, asked, sent, { ...sent, interviews: { Leiden: {} } }].map(state => nextStep(state));
};

test('the table is safe for any profile', () => {
  for (const profile of [undefined, null, {}, { category: 'Undergraduate' }, { category: 'Personal Development' }]) {
    const info = degreeInfo(profile);
    assert.equal(typeof info.doc, 'string');
    assert.ok(!info.test.startsWith('GMAT'));
    assert.ok(Array.isArray(info.chips));
  }
  assert.equal(degreeInfo({ category: 'Graduate', degree: 'MBA' }).test, 'GMAT/GRE');
  assert.equal(degreeInfo({ category: 'MBA' }).test, 'GMAT/GRE');
  assert.equal(degreeInfo({ category: 'Graduate', degree: 'Executive MBA' }).test, 'GMAT/EA');
  assert.equal(degreeInfo({ category: 'Graduate', degree: 'MDes' }).doc, 'Statement of purpose');
});

test('"not sure" is never saved and a later degree is', () => {
  const unsure = resolveGraduateDegreeChoice('not sure');
  assert.equal(unsure.degree, undefined);
  assert.equal(unsure.prompt, GRADUATE_DEGREE_UNSURE_PROMPT);
  assert.deepEqual(resolveGraduateDegreeChoice('LLM'), { category: 'Graduate', degree: 'LLM' });
  assert.equal(needsGraduateDegree({ category: 'Graduate', degree: 'Not sure' }), true);
});

test('LLM and PhD paths never say MBA and keep the school', () => {
  for (const profile of [llm, phd]) {
    const steps = stages(profile);
    const said = [
      ...steps.flatMap(step => [step.title, step.why, step.actionLabel]),
      storyOpening([], profile), firstPaidMessage('ai', profile), firstPaidMessage('ai_strategy', profile, 'Sam'),
      buildComplementaryQuestion({ criticalMissingFields: ['postMbaGoal'], category: profile.category, degree: profile.degree }),
      goalState({ profile }).title,
    ].join(' | ');
    assert.doesNotMatch(said, /\bMBA\b|GMAT|promotion/);
    assert.match(said, /Leiden/);
  }
});

test('after the essay come people, sending, interview, then waiting', () => {
  assert.deepEqual(stages(llm).map(step => step.id), ['story', 'essays', 'recommenders', 'send', 'interview', 'waiting']);
  assert.equal(stages(llm)[1].title, 'Write your personal statement for Leiden');
  assert.equal(stages(phd)[2].title, 'Confirm your supervisor and referees for Leiden');
  assert.equal(stages(llm)[2].panel, 'Leiden');
  assert.equal(stages(llm)[5].actionLabel, 'A school replied');
  for (const step of stages(llm).slice(4)) assert.doesNotMatch(`${step.title} ${step.why}`, /\bsend\b/i);
});

test('without a CV no step asks to add one', () => {
  const profile = { ...llm, noCv: true, achievementsImpact: 'x' };
  const state = { profile, scores: { overall: 50 }, programs: [{ name: 'A' }], chosenSchools: ['A'], plan: 'ai', narrative: 'x' };
  assert.equal(nextStep(state).title, 'Add a few lines about your work');
  assert.doesNotMatch(nextStep({ profile: { ...llm, noCv: true } }).title, /CV/);
});

test('someone exploring reaches the fifth step', () => {
  let profile = { category: 'Personal Development' };
  const base = { scores: { overall: 40 }, cvText: 'cv', plan: 'ai' };
  const state = chat => ({ ...base, profile, chat });
  assert.equal(nextStep(state([])).id, 'explore');
  const explored = [{ role: 'user', text: nextStep(state([])).message }];
  const pick = nextStep(state(explored));
  profile = { ...profile, ...careerReply(pick.ask, 'Product design').patch };
  const trying = nextStep(state(explored));
  assert.equal(goalState(state(explored)).current, 4);
  assert.match(careerReply(trying.ask, 'Not yet').reply, /Product design/);
  assert.equal(careerReply(trying.ask, 'Yes, not for me').patch.careerDirection, '');
  profile = { ...profile, ...careerReply(trying.ask, 'Yes, I liked it').patch };
  const done = goalState(state(explored));
  assert.equal(done.current, 5);
  assert.equal(done.action.title, 'You chose Product design.');
  assert.equal(careerReply(done.action.ask, 'Plan a degree for it').patch.category, 'Graduate');
  const exploring = { category: 'Personal Development' };
  const { tasks } = scoreCandidateKPIs(normalizeProfileFacts(exploring), exploring);
  assert.doesNotMatch(tasks.join(' '), /test|GPA|recommender|geography|GMAT|school/i);
});

test('a PhD gets research tasks', () => {
  const { tasks } = scoreCandidateKPIs(normalizeProfileFacts(phd), phd);
  assert.match(tasks.join(' '), /research proposal/);
  assert.match(tasks.join(' '), /supervisor/);
  assert.doesNotMatch(tasks.join(' '), /promotion|GMAT/i);
});

test('a PhD without a CV is asked about research, not a job', () => {
  const chat = [];
  let question = firstWorkQuestion(phd);
  const asked = [question];
  for (const answer of ['Biology, an MSc', 'How cells age', 'University research', 'UK', 'Not sure yet']) {
    chat.push({ role: 'ai', text: question });
    const step = noCvStep(answer, chat, phd);
    chat.push({ role: 'user', text: answer });
    if (step.done) break;
    question = step.reply;
    asked.push(question);
  }
  assert.match(asked[0], /^What field, and what have you studied\?/);
  assert.match(asked[1], /^What do you want to research\?/);
  assert.doesNotMatch(asked.join(' '), /your job|at work|have you worked/);
});

test('a clear change of degree is taken and the questions follow', () => {
  assert.deepEqual(degreeSwitch('I want to do a PhD instead'), { category: 'Postgraduate / Doctoral', degree: 'PhD' });
  assert.equal(degreeSwitch('I want to do an MBA, not a PhD instead'), null);
  assert.equal(degreeSwitch('Should I do a PhD instead?'), null);
  const step = noCvStep('I want to do a PhD instead', [{ role: 'ai', text: firstWorkQuestion(llm) }], llm);
  assert.match(step.reply, /^Done, we'll work on your PhD\. What field/);
  assert.equal(step.patch.degree, 'PhD');
});

test('the coordinator answers a change of degree and a correction itself', async () => {
  const profile = { ...llm };
  const history = [{ role: 'ai', text: 'What do you want to do right after the program? → Law firm | Academia' }];
  const switched = await new HybridCoordinator().execute({ candidateId: 'c', message: 'I want to do a PhD instead', conversationHistory: history, candidateState: { profile } });
  assert.match(switched.message, /^Done, we'll work on your PhD\./);
  assert.equal(profile.category, 'Postgraduate / Doctoral');
  const strategy = { admissionsProposition: 'I led a team of 8.' };
  const fixed = await new HybridCoordinator().execute({ candidateId: 'c', message: 'Correct this: my team was 20', candidateState: { profile: llm, strategy } });
  assert.equal(fixed.message, 'Updated: my team was 20.');
  assert.equal(fixed.statePatch.strategy.admissionsProposition, 'I led a team of 20.');
});

test('a correction that cannot be made says so', () => {
  const reply = correctionReply('Correct this: the tone is wrong', [], { strategy: { admissionsProposition: 'x' } });
  assert.match(reply.reply, /^I could not change your story/);
  assert.equal(correctionReply('Correct this: hello', [], {}), null);
});

test('tests are read under their own names and a tapped choice is not education', () => {
  for (const [text, key, score] of [['LSAT 168', 'lsat', 168], ['My MCAT score is 512', 'mcat', 512], ['IELTS 7.5', 'ielts', 7.5], ['TOEFL 108', 'toefl', 108]]) {
    const facts = buildCandidateFacts({ messages: [{ role: 'user', text }] });
    assert.equal(facts[key], score, text);
    assert.equal(facts.testScore, `${key.toUpperCase()} ${score}`);
  }
  const chosen = buildCandidateFacts({ messages: [{ role: 'user', text: 'PhD or doctorate' }] });
  assert.doesNotMatch(JSON.stringify(chosen.education || ''), /PhD or doctorate/);
});

test('a confirmed story marks the goal known and a paper is a publication', () => {
  const tracker = buildTracker({ profile: { ...phd, achievementsImpact: 'Co-authored a paper on ageing' }, strategy: { confirmationStatus: 'confirmed', goals: { shortTerm: 'University research' } } });
  assert.equal(tracker.figures.find(figure => figure.label === 'Publications').value, '1');
  assert.equal(tracker.parts.find(part => part.key === 'direction').value, 'University research');
});

test('a PhD place shows no admit rate', () => {
  const program = normalizeProgram({ name: 'PhD in Biology, Leiden', admitRate: 20, admitRateSource: 'x' });
  assert.equal('admitRate' in program, false);
  assert.equal('admitRateSource' in program, false);
});

test('the PhD research narrative gets a story card', () => {
  const story = storyFromText(`Based on everything you've shared, here's your research narrative for your Leiden applications:
RESEARCH QUESTION — How do cells age?
CONTRIBUTION — A new assay.
TRAJECTORY — Two years in a lab.
PROGRAM / FACULTY FIT — The ageing group.
Your research narrative is set. Now let's sharpen your CV to reinforce it.`);
  assert.equal(story.pitch, 'How do cells age?');
  assert.equal(story.proof.length, 2);
});

test('interview and essay prompts name the degree, the school and the story as text', async () => {
  const echo = { execute: messages => messages[0].content };
  const story = { admissionsProposition: 'Law for the public.', goals: { shortTerm: 'A law firm' } };
  const interview = await InterviewAgent.prototype.startMock.call(echo, 'nobody', 'Leiden', 'behavioral', story);
  assert.match(interview, /Law for the public\./);
  assert.match(interview, /at Leiden/);
  assert.doesNotMatch(interview, /object Object|MBA/);
  const essay = await EssayAgent.prototype.draft.call(echo, 'Why law?', llm, 'Leiden', 500, '');
  assert.match(essay, /personal statement, for Leiden/);
  assert.doesNotMatch(essay, /MBA/);
});

test('grades 9 and 10 see no essay step', () => {
  for (const grade of [9, 10]) {
    const profile = { category: 'Undergraduate', grade, goalStep: 5 };
    const goal = goalState({ profile });
    assert.ok(!goal.steps.some(step => /essay|apply/i.test(step.label)));
    assert.equal(goal.steps.filter(step => step.current).length, 1);
    assert.doesNotMatch(firstPaidMessage('ai', profile), /My essays/);
  }
  assert.equal(goalState({ profile: { category: 'Undergraduate', grade: 12 } }).steps.length, 5);
});

test('a research question already given is not asked for again', async () => {
  const { analysisSummary } = await import('../analysis-summary.js');
  const profile = { category: 'Postgraduate / Doctoral', degree: 'PhD', postMbaGoal: 'University research' };
  const gap = chat => analysisSummary({ scores: { goalClarity: 30 }, profile, chat }).weak.find(item => item.key === 'goalClarity')?.detail;
  const asked = { role: 'ai', text: 'What research question do you want to work on?' };
  assert.match(gap([]), /Say which research question/);
  assert.match(gap([asked, { role: 'user', text: 'Not sure' }]), /Say which research question/);
  assert.equal(gap([asked, { role: 'user', text: 'How memories form in sleep' }]), 'Say why your research question matters to the field.');
});
