// The goal in the candidate's words, where they are and the one next action.
// Built from saved data through nextStep, never from how a message is worded.
import { nextStep } from './next-step.js';

export const GOAL_STEPS = ['Know where you stand', 'Choose schools', 'Your story', 'Essays', 'Ready to apply'];
const STEP_AT = { path: 1, background: 1, intake: 1, list: 2, choose: 2, requested: 3, request: 3, story: 3, cv: 4, essays: 4, interview: 5, task: 5 };

const known = value => !!String(value ?? '').trim() && !/^(?:to decide|not sure.*|unknown|none)$/i.test(String(value).trim());

function goalTitle(profile = {}) {
  if (!profile.category) return 'Set your goal: what are you applying for?';
  const degree = profile.degree && !/^(?:graduate|other)$/i.test(profile.degree) ? profile.degree : profile.category;
  const said = String(profile.applicationRound || profile.candidateFacts?.applicationRound || '');
  const month = said.match(/\((January|February|March|April|May|June|July|August|September|October|November|December)\)/);
  const round = month ? `${month[1]} round` : said;
  return `Goal: ${degree}${known(round) ? `, ${round}` : ''}`;
}

export function goalState(saved = {}) {
  const profile = saved.profile || {};
  const action = nextStep(saved);
  // A step once reached is never taken back.
  const current = Math.max(action ? action.at || STEP_AT[action.id] || 1 : 5, Math.min(Number(profile.goalStep) || 1, 5));
  const doing = action ? action.title.charAt(0).toLowerCase() + action.title.slice(1) : 'check your dates and send your applications';
  return {
    title: goalTitle(profile),
    current,
    now: profile.category ? `Now: ${doing}, step ${current} of ${GOAL_STEPS.length}` : '',
    action,
    steps: GOAL_STEPS.map((label, index) => ({ label, done: index + 1 < current, current: index + 1 === current })),
  };
}

// What the advisor is told, so its replies lead somewhere.
export function goalContext(saved) {
  const goal = goalState(saved);
  return `\n\nCANDIDATE GOAL: ${goal.title.replace('Goal: ', '')}. CURRENT STEP ${goal.current} of ${GOAL_STEPS.length}: ${GOAL_STEPS[goal.current - 1]}. NEXT ACTION: ${goal.action?.title || 'Check each school\'s date'}. Answer what was asked, then in one sentence bring them back to the next action. Do not end with a general question.`;
}
