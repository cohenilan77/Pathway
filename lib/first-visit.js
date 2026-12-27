// The first visit in the platform shell: fixed questions, no AI call.
import { resolveOpeningPathChoice } from './onboarding.js';
import { WORK_QUESTIONS, isRequestText, workAnswer } from './candidate-facts.js';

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
export const firstWorkQuestion = () => workText(ORDER[0]);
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
const again = (field, why) => `${why} ${WORK_QUESTIONS[field].question} → ${[...WORK_QUESTIONS[field].options, 'Not sure yet'].join(' | ')}`;

// What follows a reply on that path: `reply` is the next thing to ask, `done`
// that the result is due, `patch` what the reply told us. No question is asked
// more than twice.
export function noCvStep(message, messages = []) {
  const said = messages.filter(item => item?.role === 'ai' || item?.role === 'assistant').map(item => item.text);
  const asked = said.at(-1);
  const field = workField(asked);
  const follow = (patch, next) => (next ? { reply: next, patch } : { done: true, patch });
  // Something else was asked in between: go back to what has not been asked.
  if (!field) {
    const open = ORDER.find(key => !said.some(text => workField(text) === key));
    return follow({}, open && workText(open));
  }
  const text = String(message || '');
  const patch = text.includes('?') ? null : workAnswer(asked, text);
  if (patch) return follow(patch, nextWorkQuestion(asked));
  const times = said.filter(item => workField(item) === field).length;
  if (times >= 2) return follow({}, nextWorkQuestion(asked));
  const why = text.includes('?') || isRequestText(text) ? 'I can come to that after these questions.' : NEEDED[field] || NEEDED.other;
  return { reply: again(field, why), patch: {} };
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
