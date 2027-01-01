// The first visit in the platform shell: fixed questions, no AI call.
import { resolveOpeningPathChoice } from './onboarding.js';
import { GRADUATE_DEGREE_PROMPT, resolveGraduateDegreeChoice } from './candidate-stage-flow.js';
import { degreeKey, degreeSwitch, switchedReply } from './degrees.js';
import { gapsFor } from './profile-questions.js';
import { WORK_QUESTIONS, intakeAnswer, intakeField, intakeText, isRequestText, goalCorrection, workAnswer } from './candidate-facts.js';

export const GOAL_SAVED = 'I saved that as your goal.';
export const OPENING_OPTIONS = ['MBA', 'Another master\'s degree', 'PhD or doctorate', 'Undergraduate', 'Career direction'];
const OPENING = 'What are you applying for?';
export const openingQuestion = (name) => {
  const first = String(name || '').trim().split(/\s+/)[0];
  return `Hi${first ? ` ${first}` : ''}. ${OPENING} → ${OPENING_OPTIONS.join(' | ')}`;
};
export const isOpeningQuestion = text => String(text || '').includes(OPENING);

export const CV_OPTION = 'Upload my CV';
export const NO_CV_OPTION = 'I don\'t have a CV';
export const CV_QUESTION = `Send me your CV and I'll show you where you stand. → ${CV_OPTION} | ${NO_CV_OPTION}`;
export const isCvQuestion = text => text === CV_QUESTION;
export const saysNoCv = value => /^\s*(?:no\b.{0,20}\bcv|(?:i )?(?:do not|don'?t|don’t) have (?:a |one|my )?(?:cv|resume)?|no)[\s.!]*$/i.test(String(value || ''));

const ORDER = ['currentRole', 'workYears', 'achievementsImpact'];
const workText = key => `${WORK_QUESTIONS[key].question}${WORK_QUESTIONS[key].options.length ? ` → ${WORK_QUESTIONS[key].options.join(' | ')}` : ''}`;
// Without a CV, what is asked after the work questions. A PhD is asked about
// research instead of a job, and someone exploring only about work.
const GOAL_ORDER = ['postMbaGoal', 'targetGeography', 'applicationRound'];
export function noCvOrder(profile) {
  const key = degreeKey(profile);
  if (key === 'phd') return ['researchField', 'researchDirection', ...gapsFor(profile), ...GOAL_ORDER];
  return key === 'career' || key === 'none' ? ORDER : [...ORDER, ...gapsFor(profile).filter(field => !ORDER.includes(field)), ...GOAL_ORDER];
}
const askText = (key, profile) => (ORDER.includes(key) ? workText(key) : intakeText(key, profile));

export const firstWorkQuestion = (profile) => askText(noCvOrder(profile)[0], profile);
export const workField = text => ORDER.find(key => String(text || '').includes(WORK_QUESTIONS[key].question)) || null;
// The next work question after the one in `text`, or null after the last.
export const nextWorkQuestion = (text) => {
  const next = ORDER[ORDER.indexOf(workField(text)) + 1];
  return next ? workText(next) : null;
};

// Without a CV, before any result, only these three questions are asked.
export const onNoCvPath = ({ profile, scores, cvText } = {}) => !!profile?.noCv && profile.category !== 'Undergraduate'
  && !Object.keys(scores || {}).length && !String(cvText || '').trim();

const NEEDED = {
  workYears: 'I need a number of years, like “6”, or one of these.',
  other: 'A few words are enough, or choose “Not sure yet”.',
};
const again = (field, why, profile) => {
  const [question, choices] = askText(field, profile).split(' → ');
  return `${why} ${question} → ${[...new Set([...(choices ? choices.split(' | ').filter(item => item !== 'Skip') : []), 'Not sure yet'])].join(' | ')}`;
};
for (const field of ['gapTest', 'gapLawTest', 'gapMedicalTest', 'gapEnglish']) NEEDED[field] = 'I need the test and the number, or one of these.';
NEEDED.targetGeography = 'Name a country or a region, or choose “Not sure yet”.';
NEEDED.applicationRound = 'Choose when, or choose “Not sure yet”.';

// The application type as far as the thread says it, for callers without a profile.
function typeFrom(messages) {
  let profile = {};
  messages.forEach((item, index) => {
    if (item?.role !== 'user') return;
    const degreeAsked = [GRADUATE_DEGREE_PROMPT].includes(messages[index - 1]?.text);
    const picked = degreeAsked ? resolveGraduateDegreeChoice(item.text) : null;
    const choice = degreeSwitch(item.text) || (picked?.degree ? picked : openingChoice(item.text));
    if (choice) profile = { ...profile, category: choice.category, degree: choice.degree };
  });
  return profile;
}

// What follows a reply on that path: `reply` is the next thing to ask, `done`
// that the result is due, `patch` what the reply told us. No question is asked
// more than twice.
export function noCvStep(message, messages = [], profile = null) {
  const said = messages.filter(item => item?.role === 'ai' || item?.role === 'assistant').map(item => item.text);
  const asked = said.at(-1);
  const change = degreeSwitch(message);
  const who = change || (profile?.category ? profile : typeFrom(messages));
  const order = noCvOrder(who);
  const field = intakeField(asked);
  const open = () => order.find(key => !said.some(text => intakeField(text) === key));
  // A goal already said is not asked for again.
  const follow = (patch, at) => step(patch, at === 'postMbaGoal' && profile?.postMbaGoal ? order[order.indexOf(at) + 1] : at);
  const step = (patch, next) => (next ? { reply: askText(next, who), patch } : { done: true, patch });
  // A clear change of degree is taken at once, and the questions follow it.
  if (change) {
    const next = open() || (order.includes(field) ? field : null);
    return next ? { reply: `${switchedReply(change)} ${askText(next, who)}`, patch: change } : { done: true, patch: change };
  }
  // Something else was asked in between, or the question is not this degree's.
  if (!order.includes(field)) return follow((field && intakeAnswer(asked, message, who)) || {}, open());
  const after = order[order.indexOf(field) + 1];
  const text = String(message || '');
  const patch = text.includes('?') ? null : intakeAnswer(asked, text, who);
  if (patch) return follow(patch, after);
  const goal = goalCorrection(asked, text);
  if (goal) return { reply: `${GOAL_SAVED} ${askText(field, who)}`, patch: { postMbaGoal: goal, goalClarity: goal } };
  const times = said.filter(item => intakeField(item) === field).length;
  if (times >= 2) return follow({}, after);
  const why = text.includes('?') || isRequestText(text) ? 'I can come to that after these questions.' : NEEDED[field] || NEEDED.other;
  return { reply: again(field, why, who), patch: {} };
}

// The answer to the opening question as a profile, or null when it is something else.
export function openingChoice(value) {
  const text = String(value || '').trim().replace(/[.!]+$/, '');
  if (!text || isRequestText(text)) return null;
  if (/^mba$/i.test(text)) return { category: 'Graduate', degree: 'MBA' };
  if (/^another master/i.test(text)) return { category: 'Graduate', degree: 'Graduate' };
  if (/^phd or doctorate$/i.test(text)) return { category: 'Postgraduate / Doctoral', degree: 'PhD' };
  if (/^career direction$/i.test(text)) return { category: 'Personal Development', degree: 'Personal Development' };
  return resolveOpeningPathChoice(text);
}

// Whether the advisor is shown alone, before there is anything to put beside it.
export function inFirstVisit({ profile, scores, programs, chosenSchools, cvText, chat } = {}) {
  if (scores || programs?.length || chosenSchools?.length) return false;
  if (profile?.firstVisit === true) return true;
  return !profile?.category && !cvText && !!chat?.length && isOpeningQuestion(chat[0]?.text);
}
