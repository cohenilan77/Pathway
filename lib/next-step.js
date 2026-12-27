// The one next step, from saved state only. Every screen that names a next step
// takes it from here, so they cannot disagree.
import { profileView } from './platform-view.js';
import { savedSteps, taskGroups } from './task-groups.js';
import { NARRATIVE_QUESTIONS, PHD_RESEARCH_QUESTIONS } from './selection-continuity.js';

const has = value => (Array.isArray(value) ? value.length > 0
  : value && typeof value === 'object' ? Object.keys(value).length > 0 : !!String(value ?? '').trim());

const step = (id, title, why, actionLabel, extra = {}) => ({ id, title, why, actionLabel, ...extra });

export function nextStep({ profile, scores, programs, chosenSchools, narrative, narrativeText, cvText, essays, interviews, tasks, completedTasks, plan = 'free', planRequest, chat } = {}) {
  const p = profile || {};
  const mba = String(p.degree || '').toUpperCase() === 'MBA';
  if (!p.category) return step('path', 'Say what you are applying for', 'The questions that follow depend on it.', 'Answer', { tab: 'advisor' });
  if (!has(scores)) {
    if (!has(cvText) && !has(p.achievementsImpact)) return step('background', 'Add your CV or background', 'Your analysis is built from it.', 'Add CV', { cv: true });
    // With no question open there is nothing to continue, so the analysis is asked for.
    const said = String([...(chat || [])].reverse().find(message => message?.role === 'ai')?.text || '');
    if (chat && !/[?→]/.test(said)) return step('intake', 'Get your analysis', 'Your answers so far are enough to start.', 'Show it', { message: 'Show my analysis' });
    return step('intake', 'Answer the last questions', 'Your analysis follows them.', 'Continue', { tab: 'advisor' });
  }
  if (!has(programs)) return step('list', 'Get your school list', 'It is matched to your profile.', 'Show schools', { message: 'Recommend my portfolio' });
  if (!has(chosenSchools)) return step('choose', 'Choose 3 to 5 schools', 'Your plan is built around them.', 'Choose', { tab: 'schools' });
  if (plan === 'free') {
    if (planRequest) return step('requested', 'Your plan request is sent', planRequest.createdAt ? requestLine(planRequest) : 'Your plan is not active yet.', 'See plans', { tab: 'settings' });
    return step('request', 'Send your plan request', 'Your story, CV and essays open with a paid plan.', 'Request AI plan', { request: 'ai', paidFeature: 'plans' });
  }
  if (!has(narrative) && !has(narrativeText) && !has(p.narrativeChoice)) {
    return step('story', mba ? 'Write your MBA story' : 'Write your application story', 'Why each school should believe your goal.', 'Start', { story: true, paidFeature: 'narrative' });
  }
  if (!has(cvText)) return step('cv', 'Add your CV', 'It should tell the same story as your application.', 'Add CV', { cv: true });
  if (!Object.values(essays || {}).some(essay => has(essay?.text))) return step('essays', 'Start your first essay', 'Begin with the school you care about most.', 'Open essays', { tab: 'documents', doc: 'editor' });
  if (!has(interviews)) return step('interview', 'Practise an interview', 'Say your story out loud before it counts.', 'Practise', { tab: 'documents', doc: 'interview' });
  // Named as the Plan names it: one task per subject.
  const gaps = profileView({ profile, scores, cvText, programs }).gaps.slice(0, 3);
  const open = taskGroups({ gaps, steps: savedSteps({ tasks, completedTasks }) }).find(group => group.done === false);
  return open ? step('task', open.title, 'Your next open task.', 'Show plan', { tab: 'plan', ref: open.steps.find(item => !item.done).ref }) : null;
}

// Said on the card, in Settings and in the request window once a request is saved.
export const requestLine = request => `Request sent on ${new Date(request.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Your plan is not active yet.`;

const RANK = { free: 0, ai: 1, ai_strategy: 2 };
export const planRank = plan => RANK[plan] ?? 0;

// The plan was switched on since this candidate last looked.
export const justSwitchedOn = (profile, plan) => !!profile?.lastSeenPlan && planRank(plan) > planRank(profile.lastSeenPlan);

const FIRST_TASK = 'Start here:';

// What "Start" on the story adds to the thread: its first question, or nothing
// when the advisor's last message has asked already.
export function storyOpening(chat, profile) {
  const thread = (chat || []).filter(message => message?.role === 'ai').map(message => String(message.text || ''));
  const asks = text => text.includes(FIRST_TASK) || [...NARRATIVE_QUESTIONS, ...PHD_RESEARCH_QUESTIONS].some(question => text.includes(question));
  const said = thread.at(-1) || '';
  // Under way already, and the advisor has a follow-up open.
  if (asks(said) || (said.includes('?') && thread.some(asks))) return null;
  const phd = /doctoral|phd/i.test(`${profile?.category} ${profile?.degree}`);
  const mba = String(profile?.degree || '').toUpperCase() === 'MBA';
  return `Let’s write your ${mba ? 'MBA' : 'application'} story. ${(phd ? PHD_RESEARCH_QUESTIONS : NARRATIVE_QUESTIONS)[0]}`;
}

// The first thing a candidate reads once their plan is switched on.
export function firstPaidMessage(plan, profile, strategist) {
  const goal = String(profile?.postMbaGoal || '').trim().replace(/[.!]+$/, '');
  const mba = String(profile?.degree || '').toUpperCase() === 'MBA';
  const want = goal && goal !== 'To decide' && goal.length <= 60 && !/^i\b/i.test(goal)
    ? goal.replace(/^My own/, 'your own').replace(/^[A-Z](?=[a-z])/, letter => letter.toLowerCase())
    : mba ? 'an MBA' : 'this degree';
  const task = `tell me in a few lines about the moment that made you want ${want}.`;
  if (plan !== 'ai_strategy') return `Your AI plan is on. ${FIRST_TASK} ${task}`;
  const who = strategist ? `Your strategist is ${strategist}.` : 'We are assigning your strategist. You will see their name in Live Chat.';
  return `Your AI + Strategy plan is on. Live Chat is open. ${FIRST_TASK} ${task} ${who}`;
}
