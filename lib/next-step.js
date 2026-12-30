// The one next step, from saved state only. Every screen that names a next step
// takes it from here, so they cannot disagree.
//
// A step is { id, title, why, actionLabel } plus how it is done:
//   message   sent in the chat as the student's own
//   ask       a fixed question, shown in the chat as the advisor's
//   panel     a school's name: open that school's panel (school is the same)
//   tab, doc  a screen; doc 'editor' is the essay, doc 'interview' carries school
//   request   the plan to choose;  story, cv: true;  note, ref, at, paidFeature
import { essayNotes } from './essay-notes.js';
import { emptySearches, listMissesPlaces, statedPlaces } from './exclusions.js';
import { isSent } from './planner.js';
import { listForPlaces, placesLabel } from './school-places.js';
import { MORE_COUNTRIES, interviewDue, outcome, replyOf } from './school-reply.js';
import { storyFromText, storyView } from './story-card.js';
import { undergradGradeNumber } from './undergrad-profile.js';
import { undergradStep } from './undergrad/next.js';
import { schoolBubbles } from './school-progress.js';
import { degreeInfo, degreeKey } from './degrees.js';
import { GRADUATE_DEGREE_PROMPT, needsGraduateDegree } from './candidate-stage-flow.js';
import { EXPLORE_REQUEST, PICK_QUESTION, WORK_ASK, chosenQuestion, pickQuestion, triedQuestion } from './candidate-facts.js';
import { FIRST_TASK, storyAsk, storyQuestions, storyState } from './story.js';

const has = value => (Array.isArray(value) ? value.length > 0
  : value && typeof value === 'object' ? Object.keys(value).length > 0 : !!String(value ?? '').trim());

const step = (id, title, why, actionLabel, extra = {}) => ({ id, title, why, actionLabel, ...extra });

export const UNDERGRAD_LIST_REQUEST = 'Show me a possible list of schools based on my profile.';
export { EXPLORE_REQUEST };
export const SCHOOL_REPLIED = 'A school replied.';

// The engine's open tasks, the nearest date first.
export const openUndergradTasks = undergrad => (undergrad?.tasks || [])
  .filter(task => task?.title && !['done', 'completed', 'cancelled', 'dismissed'].includes(task.status))
  .sort((a, b) => (Date.parse(a.deadline) || Infinity) - (Date.parse(b.deadline) || Infinity));

// Exploring a direction: pick one, try one small thing, keep it or try another.
function careerStep({ profile, chat }) {
  const direction = String(profile.careerDirection || '').trim();
  if (direction && profile.careerTried === 'liked') return step('chosen', `You chose ${direction}.`, 'Plan a degree for it, or try another.', 'See what is next', { ask: chosenQuestion(direction), at: 5 });
  if (direction) return step('try', `Try one small thing in ${direction}`, 'Then say how it went.', 'Say how it went', { ask: triedQuestion(direction), at: 4 });
  const explored = (chat || []).some(message => message?.text === EXPLORE_REQUEST || String(message?.text || '').includes(PICK_QUESTION));
  if (!explored) return step('explore', 'Explore a direction with your advisor', 'Pick one that interests you and test it.', 'Start', { message: EXPLORE_REQUEST, at: 2 });
  return step('pick', 'Pick one direction to try', 'Tap one of the ideas, or type your own.', 'Pick one', { ask: pickQuestion(chat), at: 3 });
}

export function nextStep({ profile, scores, programs, chosenSchools, narrative, narrativeText, cvText, essays, interviews, tasks, completedTasks, plan = 'free', planRequest, chat, essayReviews, essayText, essaySchool, instantPlans, strategy, planner, undergrad } = {}) {
  const p = profile || {};
  if (!p.category) return step('path', 'Say what you are applying for', 'The questions that follow depend on it.', 'Answer', { tab: 'advisor' });
  if (p.category === 'Undergraduate') return undergradStep({ profile: p, programs, chosenSchools, essays, essayReviews, essayText, essaySchool, plan, planRequest, instantPlans, chat, undergrad, planner, interviews, requestLine });
  // Settings can change the type and leave the degree to be asked.
  if (needsGraduateDegree(p) && !p.programType && !has(chosenSchools)) return step('degree', 'Say which degree you want', 'The questions that follow depend on it.', 'Answer', { ask: GRADUATE_DEGREE_PROMPT, at: 1 });
  const info = degreeInfo(p);
  const key = degreeKey(p);
  const noCv = p.noCv && !has(cvText);
  if (!has(scores)) {
    if (!has(cvText) && !has(p.achievementsImpact) && !has(p.workSummary)) {
      return noCv ? step('background', 'Add a few lines about your work', 'Your analysis is built from them.', 'Add lines', { ask: WORK_ASK })
        : step('background', 'Add your CV or background', 'Your analysis is built from it.', 'Add CV', { cv: true });
    }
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
    return careerStep({ profile: p, chat });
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
  const invited = interviewDue(chosenSchools, planner, { interviews, chat });
  if (invited) return step('interview', `Practise your interview for ${invited}`, 'They invited you.', 'Practise', { tab: 'documents', doc: 'interview', school: invited, at: 5 });
  // Feedback still to deal with comes before anything new.
  for (const [school, review] of Object.entries(essayReviews || {})) {
    if (isSent(planner, school)) continue;
    const notes = essayNotes(review, school === (essaySchool || '') && essayText ? essayText : essays?.[school]?.text);
    const open = notes.find(note => !note.done);
    if (open) return step('notes', `Fix note ${open.index + 1} of ${notes.length}`, 'Your essay feedback is waiting.', 'Open note', { school, note: open.index, at: storyTold ? 4 : 3 });
  }
  // Once everything is sent there is nothing left to prepare.
  const allSent = chosenSchools.every(school => isSent(planner, school));
  if (!allSent) {
    const drafted = storyView(strategy) ? strategy.confirmationStatus !== 'confirmed'
      : !has(narrativeText) && (chat || []).some(message => message?.role === 'ai' && storyFromText(message.text));
    if (drafted) return step('storyCheck', 'Check your story', 'Your CV and essays will follow it.', 'Open story', { tab: 'advisor', at: 3 });
    if (!has(narrative) && !has(narrativeText) && !has(p.narrativeChoice) && !storyState(chat, p).complete) {
      const title = key === 'phd' ? 'Start with your research question' : key === 'mba' ? 'Write your MBA story' : 'Write your application story';
      return step('story', title, key === 'phd' ? 'Your research proposal is built on it.' : 'Why each school should believe your goal.', 'Start', { story: true, paidFeature: 'narrative' });
    }
    if (!has(cvText) && !(noCv && has(p.workSummary))) {
      return noCv ? step('cv', 'Add a few lines about your work', 'They should tell the same story as your application.', 'Add lines', { ask: WORK_ASK })
        : step('cv', 'Add your CV', 'It should tell the same story as your application.', 'Add CV', { cv: true });
    }
  }
  // Each school in date order: its own document, then its people, then sending.
  const saved = { planner, cvText, chat, profile: p, narrative, narrativeText, essays, essayText, essaySchool, essayReviews };
  const row = schoolBubbles(chosenSchools, saved).find(item => !item.sent);
  if (row) {
    const { school } = row;
    const part = id => row.parts.find(item => item.id === id);
    if (part('essay').note === 'Not started') {
      const doc = info.doc === 'Essays' ? 'essay' : info.doc.toLowerCase();
      return step('essays', `Write your ${doc} for ${school}`, 'It is not started yet.', 'Start writing', { tab: 'documents', doc: 'editor', school, at: 4 });
    }
    if (!part('people').done) {
      const title = key === 'phd' ? 'Confirm your supervisor and referees' : `Ask your ${info.people.toLowerCase()}`;
      return step('recommenders', `${title} for ${school}`, `${school} needs them.`, 'Open school', { panel: school, school, at: 5 });
    }
    return step('send', `Send your application to ${school}`, 'Check tests and dates on the school\u2019s site.', 'Open school', { panel: school, school, at: 5 });
  }
  const result = outcome(chosenSchools, planner);
  if (result?.offers.length === 1) return step('offer', `Answer ${result.offers[0]}`, 'Check the date you must reply by.', 'Open school', { panel: result.offers[0], school: result.offers[0], at: 5 });
  if (result?.offers.length) return step('offer', 'Compare your offers', 'Check the date you must reply by.', 'Compare', { message: 'Compare my offers.', at: 5 });
  if (result) {
    // Schools on the list and not chosen yet come first. Then another country.
    const spare = programs.some(program => !chosenSchools.includes(program?.name));
    if (!spare && listMissesPlaces(programs, p)) {
      const places = statedPlaces(p);
      return step('again', `Search for schools in ${placesLabel(places)}`, 'These schools said no. Others may fit you better.', 'Search', { message: listForPlaces(places), at: 5 });
    }
    return step('again', 'Choose more schools', 'These schools said no. Others may fit you better.', 'Choose', { ...(spare ? { change: true } : { ask: MORE_COUNTRIES }), at: 5 });
  }
  if (!has(interviews) && !chosenSchools.some(school => replyOf(planner, school))) return step('interview', 'Practise an interview', 'Say your story out loud before it counts.', 'Practise', { tab: 'documents', doc: 'interview', school: chosenSchools[0], at: 5 });
  return step('waiting', 'Sent. Tell me when a school replies.', 'Nothing else is due now.', 'A school replied', { message: SCHOOL_REPLIED, at: 5 });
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
  if (answers.size) return storyAsk(chat, profile);
  const key = degreeKey(profile);
  const opening = key === 'phd' ? 'Let’s start with your research question.' : `Let’s write your ${key === 'mba' ? 'MBA' : 'application'} story.`;
  return `${opening} ${storyQuestions(profile)[0]}`;
}

// The first thing a candidate reads once their plan is switched on.
export function firstPaidMessage(plan, profile, strategist, chat) {
  if (profile?.category === 'Undergraduate') {
    const live = plan !== 'ai_strategy' ? 'Your AI plan is on.'
      : `Your AI + Strategy plan is on. Live Chat is open. ${strategist ? `Your strategist is ${strategist}.` : 'We are assigning your strategist.'}`;
    const grade = undergradGradeNumber(profile);
    return `${live} What should we work on first? → My activities | My tests | My schools${grade && grade <= 10 ? '' : ' | My essays'}`;
  }
  const who = strategist ? `Your strategist is ${strategist}.` : 'We are assigning your strategist. You will see their name in Live Chat.';
  const opened = task => (plan !== 'ai_strategy' ? `Your AI plan is on. ${task}`.trim()
    : `Your AI + Strategy plan is on. Live Chat is open. ${task} ${who}`.replace('  ', ' '));
  // Someone exploring a direction is not asked why they want a degree.
  if (profile?.category === 'Personal Development') return opened(`Start by exploring directions. → ${EXPLORE_REQUEST}`);
  const key = degreeKey(profile);
  const goal = String(profile?.postMbaGoal || '').trim().replace(/[.!]+$/, '');
  const named = goal && goal !== 'To decide' && goal.length <= 60 && !/^i\b/i.test(goal)
    ? goal.replace(/^My own/, 'your own').replace(/^[A-Z](?=[a-z])/, letter => letter.toLowerCase())
    : '';
  // An MBA is asked about their goal, the others about their degree.
  const want = key === 'mba' ? named || 'an MBA' : degreeInfo(profile).want || 'this degree';
  const told = storyState(chat, profile);
  // Someone who has told part of it already is asked only for the next part.
  if (told.answers.size) return opened(storyAsk(chat, profile));
  if (key === 'phd') return opened(storyQuestions(profile)[0]);
  return opened(`${FIRST_TASK} tell me in a few lines about the moment that made you want ${want}.`);
}
