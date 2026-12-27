// The first visit in the platform shell: fixed questions, no AI call.
import { resolveOpeningPathChoice } from './onboarding.js';
import { WORK_QUESTIONS, isRequestText } from './candidate-facts.js';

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
