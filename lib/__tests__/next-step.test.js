import test from 'node:test';
import assert from 'node:assert/strict';
import { firstPaidMessage, nextStep, requestLine } from '../next-step.js';
import { buildReturningCandidateMessage } from '../returning-candidate.js';
import { PLAN_UPGRADE_MESSAGE } from '../plan-catalog.js';
import { planHint } from '../platform-hints.js';
import { buildPlan } from '../plan.js';

const profile = { category: 'Graduate', degree: 'MBA' };
const analysed = { profile, scores: { overall: 60 }, cvText: 'cv' };
const chosen = { ...analysed, programs: [{ name: 'A' }], chosenSchools: ['A'] };

test('the next step moves with each piece of saved work', () => {
  const ids = [
    {}, { profile }, { profile, cvText: 'cv' }, analysed, { ...analysed, programs: [{ name: 'A' }] },
    chosen, { ...chosen, planRequest: { plan: 'ai' } }, { ...chosen, plan: 'ai' },
    { ...chosen, plan: 'ai', narrative: 'x' }, { ...chosen, plan: 'ai', narrative: 'x', essays: { A: { text: 'draft' } } },
    { ...chosen, plan: 'ai', narrative: 'x', essays: { A: { text: 'draft' } }, interviews: { A: {} } },
  ].map(state => nextStep(state)?.id ?? null);
  assert.deepEqual(ids, ['path', 'background', 'intake', 'list', 'choose', 'request', 'requested', 'story', 'essays', 'recommenders', 'recommenders']);
  const ready = { ...chosen, plan: 'ai', narrative: 'x', essays: { A: { text: 'draft' } }, planner: { 'recommenders:A': true } };
  assert.equal(nextStep(ready).id, 'send');
  const sent = { ...ready, planner: { ...ready.planner, 'sent:A': true } };
  assert.equal(nextStep(sent).id, 'interview');
  assert.equal(nextStep({ ...sent, interviews: { A: {} } }).id, 'waiting');
});

test('after everything is sent the step is waiting, not an old task', () => {
  const state = { ...chosen, plan: 'ai', narrative: 'x', essays: { A: { text: 'd' } }, interviews: { A: {} }, tasks: ['One', 'Two'], planner: { 'recommenders:A': true, 'sent:A': true } };
  assert.equal(nextStep(state).title, 'Sent. Tell me when a school replies.');
});

test('a paid candidate is told where to start, never to choose a plan', () => {
  assert.match(firstPaidMessage('ai', { degree: 'MBA', postMbaGoal: 'Consulting' }), /made you want consulting\.$/);
  assert.match(firstPaidMessage('ai', { degree: 'MBA' }), /made you want an MBA\.$/);
  assert.match(firstPaidMessage('ai_strategy', profile, 'Sam'), /Your strategist is Sam\./);
  assert.match(firstPaidMessage('ai_strategy', profile), /We are assigning your strategist/);
  assert.doesNotMatch(firstPaidMessage('ai', profile), /choose a plan|See plans/);
});

test('coming back after a paywall names the next step', () => {
  const chat = [{ role: 'user', text: 'a' }, { role: 'ai', text: 'b' }, { role: 'ai', text: PLAN_UPGRADE_MESSAGE }];
  const step = nextStep(chosen);
  assert.equal(buildReturningCandidateMessage({ profile, chat, step, user: { name: 'Dana L' } }), 'Welcome back, Dana. This week: Send your plan request. → Start | See my progress');
  const sent = nextStep({ ...chosen, planRequest: { plan: 'ai', createdAt: new Date(2026, 11, 27).getTime() } });
  assert.equal(buildReturningCandidateMessage({ profile, chat, step: sent }), 'Welcome back, there. Your plan request is sent. Request sent on 27 December. Your plan is not active yet. → See my progress');
  const waiting = [...chat, { role: 'ai', text: 'Where do you want to study? → USA | UK' }];
  assert.equal(buildReturningCandidateMessage({ profile, chat: waiting, step }), null);
});

test('the Plan line says the same step', () => {
  const plan = { over: [], rows: [{ key: '' }, { key: 'A', label: 'A', due: 3 }], tasks: [{ id: 'essay:A', title: 'Write essay' }], loads: [] };
  const step = nextStep(chosen);
  assert.equal(planHint({ plan, step, dayName: String, hoursText: String }).text, 'Next: Send your plan request.');
});

test('the request line carries the date and says the plan is not active', () => {
  assert.equal(requestLine({ createdAt: new Date(2026, 11, 27).getTime() }), 'Request sent on 27 December. Your plan is not active yet.');
});

test('the Plan starts with the same step the advisor names', () => {
  const state = { ...chosen, plan: 'ai', programs: [{ name: 'A' }] };
  const step = nextStep(state);
  const plan = buildPlan({ ...state, step });
  const first = plan.tasks.filter(task => task.start === 0);
  assert.deepEqual(first.map(task => task.title), ['Write your MBA story']);
});
