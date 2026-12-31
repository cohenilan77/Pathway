// The career path in the chat: what is asked, what is saved and what comes next.
// Shared by the browser and the server; nothing here calls a model.
export const ROLES = 'career:roles';
export const JOBS = 'career:jobs';
export const LINES = 'cv-lines';
export const appKey = key => `job-app:${key}`;
export const noKey = key => `job-no:${key}`;
export const factsKey = school => `facts:${school}`;

export const WANTS = ['A similar job', 'A step up', 'A new field', 'My first job'];
export const PLACES = ['Israel', 'USA', 'UK', 'Europe', 'Remote'];
const WANT = 'What do you want next?';
const PLACE = 'Where do you want to work?';
const TITLE = 'Which job title do you want?';
export const WANT_QUESTION = `${WANT} → ${WANTS.join(' | ')}`;
export const PLACE_QUESTION = `${PLACE} You can also type a city. → ${PLACES.join(' | ')}`;
export const TITLE_QUESTION = `${TITLE} Type one, for example: Account Manager.`;
export const ROLES_START = 'I am choosing three roles that fit your background.';
export const NO_JOBS = 'I found no open job I could confirm. → Search on LinkedIn | Try another role | Paste a job ad | Try again';
export const STOPPED = 'I stopped.';
export const STOPPED_JOBS = 'I stopped looking. → Try again | Try another role | Paste a job ad';
export const STUDY_INSTEAD = 'I want to study instead';
const jobsStart = title => `I am looking for open ${title} jobs.`;
const STARTS_JOBS = /^I am looking for open (.+) jobs\.$/;

const QUESTION_LIKE = /\?|^(?:help|show|tell|give|what|how|why|can|could|please)\b/i;
const UNSURE = /^(?:i(?:'|’)?m )?not sure(?: yet)?$|^any(?:where| place)$/i;
const clean = value => String(value || '').trim().replace(/[.!]+$/, '').replace(/\s+/g, ' ');

// { patch, reply } for an answer to one of these questions, otherwise null.
export function careerAnswer(question, value, profile = {}) {
  const asked = String(question || '');
  const answer = clean(value);
  if (!answer || QUESTION_LIKE.test(answer)) return null;
  if (asked.includes(WANT)) {
    if (answer.length > 80) return null;
    return { patch: { careerWant: answer }, reply: profile.careerPlace ? ROLES_START : PLACE_QUESTION };
  }
  if (asked.includes(PLACE)) {
    if (answer.length > 60) return null;
    return { patch: { careerPlace: UNSURE.test(answer) ? 'Anywhere' : answer.replace(/^(?:in|at)\s+/i, '') }, reply: ROLES_START };
  }
  if (asked.includes(TITLE)) {
    if (answer.length > 60) return null;
    return { patch: {}, reply: jobsStart(answer) };
  }
  return null;
}

// What the last message of the advisor sets going by itself, or null.
export function startsWork(text) {
  if (String(text || '').trim() === ROLES_START) return { action: 'roles' };
  const role = STARTS_JOBS.exec(String(text || '').trim())?.[1];
  return role ? { action: 'jobs', role } : null;
}

export const applications = planner => Object.entries(planner || {}).filter(([key, value]) => key.startsWith('job-app:') && value?.at)
  .map(([, value]) => value).sort((a, b) => b.at - a.at);

// A message that carries a card names what it shows: career-<kind>-<at>[-again].
export const cardId = (kind, at) => `career-${kind}-${at}`;
export function cardIn(message, planner) {
  const match = /^career-(roles|jobs|app)-(\d+)/.exec(message?.sourceMessageId || '');
  if (!match) return null;
  const at = Number(match[2]);
  const data = match[1] === 'roles' ? planner?.[ROLES] : match[1] === 'jobs' ? planner?.[JOBS] : applications(planner).find(item => item.at === at);
  return { kind: match[1], at, data: data?.at === at ? data : null };
}

// An opening LinkedIn search. The person looks and applies there themselves.
export function linkedInSearch(role, place = '') {
  const url = new URL('https://www.linkedin.com/jobs/search/');
  url.searchParams.set('keywords', role);
  if (/^remote$/i.test(place)) url.searchParams.set('f_WT', '2');
  else if (place && place !== 'Anywhere') url.searchParams.set('location', { USA: 'United States', UK: 'United Kingdom', Europe: 'European Union' }[place] || place);
  url.searchParams.set('f_TPR', 'r604800');
  return url.href;
}

// { id, title, why, actionLabel, at, ... } in the shape of lib/next-step.js.
export function careerNext({ profile = {}, planner }) {
  const step = (id, at, title, why, actionLabel, extra) => ({ id, title, why, actionLabel, at, ...extra });
  // A direction saved before this path began needs only the place.
  if (!profile.careerWant && !profile.careerDirection) return step('want', 2, 'Say what job you want next', 'Your roles are chosen from it.', 'Answer', { ask: WANT_QUESTION });
  if (!profile.careerPlace) return step('place', 2, 'Say where you want to work', 'Only jobs you could take are shown.', 'Answer', { ask: PLACE_QUESTION });
  const roles = planner?.[ROLES];
  const jobs = planner?.[JOBS];
  const [app] = applications(planner);
  if (app && !app.applied) return step('send', 5, 'Send your application', `It is ready for ${app.company || 'the employer'}.`, 'Open it', { card: ['app', app.at] });
  if (jobs?.items?.length && !applications(planner).some(item => item.at > jobs.at)) return step('apply', 4, 'Prepare one application', 'Pick the opening you like most.', 'See the jobs', { card: ['jobs', jobs.at] });
  if (jobs?.links?.length && !jobs.items?.length && !applications(planner).some(item => item.at > jobs.at)) return step('apply', 4, 'Prepare one application', 'Open a page, pick a job and paste its ad.', 'See the pages', { card: ['jobs', jobs.at] });
  if (roles?.items?.length) return step('jobs', 3, app ? 'Find more open jobs' : 'Find open jobs', 'Pick one of your three roles.', 'See the roles', { card: ['roles', roles.at] });
  return step('roles', 2, 'See three roles that fit you', 'They come from your own background.', 'Show them', { ask: ROLES_START });
}
