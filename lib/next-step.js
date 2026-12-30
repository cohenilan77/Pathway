// The one next step, from saved state only. Every screen that names a next step
// takes it from here, so they cannot disagree.
import { essayNotes } from './essay-notes.js';
import { emptySearches } from './exclusions.js';
import { isSent } from './planner.js';
import { profileView } from './platform-view.js';
import { savedSteps, taskGroups } from './task-groups.js';
import { storyFromText, storyView } from './story-card.js';
import { undergradBaseline, undergradGradeNumber } from './undergrad-profile.js';
import { undergradFreeExhausted } from './undergrad-free-tier.js';
import { FIRST_TASK, storyAsk, storyQuestions, storyState } from './story.js';

const has = value => (Array.isArray(value) ? value.length > 0
  : value && typeof value === 'object' ? Object.keys(value).length > 0 : !!String(value ?? '').trim());

const step = (id, title, why, actionLabel, extra = {}) => ({ id, title, why, actionLabel, ...extra });

export const UNDERGRAD_LIST_REQUEST = 'Show me a possible list of schools based on my profile.';

// The engine's open tasks, the nearest date first.
export const openUndergradTasks = undergrad => (undergrad?.tasks || [])
  .filter(task => task?.title && !['done', 'completed', 'cancelled', 'dismissed'].includes(task.status))
  .sort((a, b) => (Date.parse(a.deadline) || Infinity) - (Date.parse(b.deadline) || Infinity));

function undergradStep({ profile, programs, chosenSchools, essays, essayReviews, essayText, essaySchool, plan, planRequest, instantPlans, chat, undergrad, planner }) {
  const grade = undergradGradeNumber(profile);
  const early = !!grade && grade <= 10;
  const buy = () => (planRequest
    ? step('requested', 'Your plan request is sent', planRequest.createdAt ? requestLine(planRequest) : 'Your plan is not active yet.', 'See plans', { tab: 'settings', at: 2 })
    : step('request', instantPlans ? 'Choose your plan' : 'Send your plan request', 'Your plan, tests and essays open with it.', instantPlans ? 'Choose AI plan' : 'Request AI plan', { request: 'ai', paidFeature: 'plans', at: 2 }));
  if (plan === 'free' && undergradFreeExhausted(chat, profile)) return buy();
  if (!has(programs) && undergradBaseline(profile).missing.length) return step('intake', 'Answer a few questions', 'Your plan is built from them.', 'Continue', { tab: 'advisor', at: 1 });
  if (!has(programs)) return step('list', early ? 'See schools to explore' : 'Get your school list', 'They are matched to you.', 'Show schools', { message: UNDERGRAD_LIST_REQUEST, at: early ? 2 : 3 });
  if (!has(chosenSchools)) return step('choose', early ? 'Save schools you like' : 'Choose your schools', 'Your plan is built around them.', 'Choose', { tab: 'schools', at: early ? 2 : 3 });
  if (plan === 'free') return buy();
  for (const [school, review] of Object.entries(essayReviews || {})) {
    if (isSent(planner, school)) continue;
    const notes = essayNotes(review, school === (essaySchool || '') && essayText ? essayText : essays?.[school]?.text);
    const open = notes.find(note => !note.done);
    if (open) return step('notes', `Fix note ${open.index + 1} of ${notes.length}`, 'Your essay feedback is waiting.', 'Open note', { school, note: open.index, at: 4 });
  }
  const written = Object.values(essays || {}).some(essay => has(essay?.text));
  if (grade === 12 && !written) return step('essays', 'Start your first essay', 'Begin with the school you like most.', 'Open essays', { tab: 'documents', doc: 'editor', at: 4 });
  const [task] = openUndergradTasks(undergrad);
  return task ? step('task', task.title, 'Your next open task.', 'Open my plan', { tab: 'ugRoadmap', ref: task.id, at: grade === 12 ? 5 : 2 }) : null;
}

export function nextStep({ profile, scores, programs, chosenSchools, narrative, narrativeText, cvText, essays, interviews, tasks, completedTasks, plan = 'free', planRequest, chat, essayReviews, essayText, essaySchool, instantPlans, strategy, planner, undergrad } = {}) {
  const p = profile || {};
  const mba = String(p.degree || '').toUpperCase() === 'MBA';
  if (!p.category) return step('path', 'Say what you are applying for', 'The questions that follow depend on it.', 'Answer', { tab: 'advisor' });
  if (p.category === 'Undergraduate') return undergradStep({ profile: p, programs, chosenSchools, essays, essayReviews, essayText, essaySchool, plan, planRequest, instantPlans, chat, undergrad, planner });
  if (!has(scores)) {
    if (!has(cvText) && !has(p.achievementsImpact)) return step('background', 'Add your CV or background', 'Your analysis is built from it.', 'Add CV', { cv: true });
    // With no question open there is nothing to continue, so the analysis is asked for.
    const said = String([...(chat || [])].reverse().find(message => message?.role === 'ai')?.text || '');
    if (chat && !/[?→]/.test(said)) return step('intake', 'Get your analysis', 'Your answers so far are enough to start.', 'Show it', { message: 'Show my analysis' });
    return step('intake', 'Answer the last questions', 'Your analysis follows them.', 'Continue', { tab: 'advisor' });
  }
  if (p.category === 'Personal Development') {
    if (plan === 'free') {
      if (planRequest) return step('requested', 'Your plan request is sent', planRequest.createdAt ? requestLine(planRequest) : 'Your plan is not active yet.', 'See plans', { tab: 'settings', at: 2 });
      return step('request', instantPlans ? 'Choose your plan' : 'Send your plan request', 'Exploring directions with your advisor opens with a paid plan.', instantPlans ? 'Choose AI plan' : 'Request AI plan', { request: 'ai', paidFeature: 'plans', at: 2 });
    }
    return step('explore', 'Explore a direction with your advisor', 'Pick one that interests you and test it.', 'Start', { message: 'Help me explore career directions', at: 2 });
  }
  const empty = has(programs) ? 0 : emptySearches(chat, p);
  if (empty > 1) return step('list', 'Name a country or your own schools', 'Two searches found none outside the countries you ruled out.', 'Name schools', { message: 'I have schools in mind' });
  if (empty) return step('list', 'Search for schools once more', 'The first search found none outside the countries you ruled out.', 'Search again', { message: 'Search again' });
  if (!has(programs)) return step('list', 'Get your school list', 'It is matched to your profile.', 'Show schools', { message: 'Recommend my portfolio' });
  if (!has(chosenSchools)) return step('choose', 'Choose 3 to 5 schools', 'Your plan is built around them.', 'Choose', { tab: 'schools' });
  if (plan === 'free') {
    if (planRequest) return step('requested', 'Your plan request is sent', planRequest.createdAt ? requestLine(planRequest) : 'Your plan is not active yet.', 'See plans', { tab: 'settings' });
    return step('request', instantPlans ? 'Choose your plan' : 'Send your plan request', 'Your story, CV and essays open with a paid plan.', instantPlans ? 'Choose AI plan' : 'Request AI plan', { request: 'ai', paidFeature: 'plans' });
  }
  const storyTold = has(narrative) || has(narrativeText) || has(p.narrativeChoice) || storyState(chat, p).complete;
  // Feedback still to deal with comes before anything new.
  for (const [school, review] of Object.entries(essayReviews || {})) {
    if (isSent(planner, school)) continue;
    const notes = essayNotes(review, school === (essaySchool || '') && essayText ? essayText : essays?.[school]?.text);
    const open = notes.find(note => !note.done);
    if (open) return step('notes', `Fix note ${open.index + 1} of ${notes.length}`, 'Your essay feedback is waiting.', 'Open note', { school, note: open.index, at: storyTold ? 4 : 3 });
  }
  const drafted = storyView(strategy) ? strategy.confirmationStatus !== 'confirmed'
    : !has(narrativeText) && (chat || []).some(message => message?.role === 'ai' && storyFromText(message.text));
  if (drafted) return step('storyCheck', 'Check your story', 'Your CV and essays will follow it.', 'Open story', { tab: 'advisor', at: 3 });
  if (!has(narrative) && !has(narrativeText) && !has(p.narrativeChoice) && !storyState(chat, p).complete) {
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

// A request still waiting, or null once the plan covers it.
export const waitingRequest = (planRequest, plan) => (planRequest && planRank(planRequest.plan) > planRank(plan) ? planRequest : null);

// How one plan card reads next to the plan the candidate has and has asked for.
export function planCardState(key, plan, planRequest) {
  if (key === (plan || 'free')) return 'current';
  if (planRank(key) < planRank(plan)) return 'included';
  return waitingRequest(planRequest, plan)?.plan === key ? 'requested' : 'open';
}

// The plan was switched on since this candidate last looked.
export const justSwitchedOn = (profile, plan) => !!profile?.lastSeenPlan && planRank(plan) > planRank(profile.lastSeenPlan);

// What "Start" on the story adds to the thread: the next part not yet told, or
// nothing when a question is already open or everything has been answered.
export function storyOpening(chat, profile) {
  const { complete, answers } = storyState(chat, profile);
  const thread = (chat || []).filter(message => message?.role === 'ai').map(message => String(message.text || ''));
  const asks = text => text.includes(FIRST_TASK) || storyQuestions(profile).some(question => text.includes(question));
  const said = thread.at(-1) || '';
  const last = (chat || []).filter(message => message?.role === 'ai' || message?.role === 'user').at(-1);
  // Under way already, and a question or the first task is open.
  if (complete || (last?.role === 'ai' && (said.includes(FIRST_TASK) || (said.includes('?') && thread.some(asks))))) return null;
  const mba = String(profile?.degree || '').toUpperCase() === 'MBA';
  return answers.size ? storyAsk(chat, profile) : `Let’s write your ${mba ? 'MBA' : 'application'} story. ${storyQuestions(profile)[0]}`;
}

// The first thing a candidate reads once their plan is switched on.
export function firstPaidMessage(plan, profile, strategist, chat) {
  if (profile?.category === 'Undergraduate') {
    const live = plan !== 'ai_strategy' ? 'Your AI plan is on.'
      : `Your AI + Strategy plan is on. Live Chat is open. ${strategist ? `Your strategist is ${strategist}.` : 'We are assigning your strategist.'}`;
    return `${live} What should we work on first? → My activities | My tests | My schools | My essays`;
  }
  const goal = String(profile?.postMbaGoal || '').trim().replace(/[.!]+$/, '');
  const mba = String(profile?.degree || '').toUpperCase() === 'MBA';
  const want = goal && goal !== 'To decide' && goal.length <= 60 && !/^i\b/i.test(goal)
    ? goal.replace(/^My own/, 'your own').replace(/^[A-Z](?=[a-z])/, letter => letter.toLowerCase())
    : mba ? 'an MBA' : 'this degree';
  const told = storyState(chat, profile);
  // Someone who has told part of it already is asked only for the next part.
  const task = told.answers.size ? storyAsk(chat, profile) : `${FIRST_TASK} tell me in a few lines about the moment that made you want ${want}.`;
  if (plan !== 'ai_strategy') return `Your AI plan is on. ${task}`.trim();
  const who = strategist ? `Your strategist is ${strategist}.` : 'We are assigning your strategist. You will see their name in Live Chat.';
  return `Your AI + Strategy plan is on. Live Chat is open. ${task} ${who}`.replace('  ', ' ');
}
