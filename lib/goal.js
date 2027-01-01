// The goal in the candidate's words, where they are and the one next action.
// Built from saved data through nextStep, never from how a message is worded.
import { nextStep } from './next-step.js';
import { degreeInfo } from './degrees.js';
import { needsGraduateDegree } from './candidate-stage-flow.js';
import { undergradGradeNumber } from './undergrad-profile.js';
import { wishesForAdvisor } from './stated-wishes.js';

export const GOAL_STEPS = ['Know where you stand', 'Choose schools', 'Your story', 'Essays', 'Ready to apply'];
// Someone looking for work ends with applications sent, not with a school.
export const EXPLORE_STEPS = ['Know where you stand', 'Choose a role', 'Find open jobs', 'Prepare an application', 'Apply'];
// A school student builds a profile over years before writing anything.
export const UNDERGRAD_STEPS = ['Know where you stand', 'Build your profile', 'Choose schools', 'Essays', 'Ready to apply'];
// Grades 9 and 10 have no essays or applications yet. They save schools to
// explore first, and build their profile from there.
export const EARLY_STEPS = ['Know where you stand', 'Choose schools', 'Build your profile'];
const isUndergrad = profile => profile?.category === 'Undergraduate';
const isEarly = profile => { const grade = undergradGradeNumber(profile); return !!grade && grade <= 10; };
const stepsFor = profile => (profile?.category === 'Personal Development' ? EXPLORE_STEPS
  : isUndergrad(profile) ? (isEarly(profile) ? EARLY_STEPS : UNDERGRAD_STEPS) : GOAL_STEPS);
const STEP_AT = { path: 1, degree: 1, recommenders: 5, send: 5, waiting: 5, background: 1, intake: 1, list: 2, choose: 2, requested: 3, request: 3, story: 3, cv: 4, essays: 4, interview: 5, task: 5 };

const known = value => !!String(value ?? '').trim() && !/^(?:to decide|not sure.*|unknown|none)$/i.test(String(value).trim());

function goalTitle(profile = {}) {
  if (!profile.category) return 'Set your goal: what are you applying for?';
  if (profile.category === 'Personal Development') return 'Goal: your next job';
  if (isUndergrad(profile)) {
    const grade = undergradGradeNumber(profile);
    return `Goal: university${grade ? `, grade ${grade}` : ''}`;
  }
  const degree = profile.degree && !needsGraduateDegree(profile) && !/^(?:graduate|other)$/i.test(profile.degree) ? profile.degree : profile.category;
  const said = String(profile.applicationRound || profile.candidateFacts?.applicationRound || '');
  const month = said.match(/\((January|February|March|April|May|June|July|August|September|October|November|December)\)/);
  const round = month ? `${month[1]} round` : said;
  return `Goal: ${degree}${known(round) ? `, ${round}` : ''}`;
}

export function goalState(saved = {}) {
  const profile = saved.profile || {};
  const action = nextStep(saved);
  const names = stepsFor(profile);
  // A step once reached is never taken back.
  // Someone looking for work goes round again for the next job.
  const reached = names === EXPLORE_STEPS ? 1 : Math.min(Number(profile.goalStep) || 1, 5);
  const growing = names === UNDERGRAD_STEPS || names === EARLY_STEPS;
  const current = Math.min(Math.max(action ? action.at || STEP_AT[action.id] || 1 : names === EARLY_STEPS ? 3 : growing ? 2 : 5, reached), names.length);
  const doing = action?.id === 'waiting' ? 'wait for a school to reply'
    : action ? action.title.charAt(0).toLowerCase() + action.title.slice(1).replace(/\.$/, '')
      : (names === EXPLORE_STEPS ? 'follow up on your applications' : growing ? 'keep building your profile' : 'check your dates and send your applications');
  // The fourth step is named for the degree's own main document.
  const doc = names === GOAL_STEPS && profile.category ? degreeInfo(profile).doc : 'Essays';
  const labels = names.map(label => (label === 'Essays' ? doc || label : label));
  return {
    title: goalTitle(profile),
    current,
    now: profile.category ? `Now: ${doing}, step ${current} of ${names.length}` : '',
    action,
    steps: labels.map((label, index) => ({ label, done: index + 1 < current, current: index + 1 === current })),
  };
}

// What the advisor is told, so its replies lead somewhere.
export function goalContext(saved) {
  const goal = goalState(saved);
  const job = saved?.profile?.category === 'Personal Development' ? ' This person is looking for a job, not a school: do not bring up schools or degrees unless they ask. The app itself finds open jobs and prepares applications from the buttons in the chat. Never name an employer as hiring, or give a job link, yourself.' : '';
  return `\n\nCANDIDATE GOAL: ${goal.title.replace('Goal: ', '')}. CURRENT STEP ${goal.current} of ${goal.steps.length}: ${goal.steps[goal.current - 1].label}. NEXT ACTION: ${goal.action?.title || (isUndergrad(saved?.profile) ? 'Keep building the profile' : 'Check each school\'s date')}. Answer what was asked, then in one sentence bring them back to the next action. Do not end with a general question.${job || wishesForAdvisor(saved?.profile)}`;
}
