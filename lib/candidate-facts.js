import { joinWrapped } from './assist/text.js';
import { PLACE_QUESTION, STUDY_INSTEAD, WANT_QUESTION, careerAnswer } from './career-path.js';
import { gpaIn, readGrades } from './grades.js';
import { scoresIn } from './test-scores.js';
import { withoutAppText } from './app-text.js';
import { readPlaces, isRequestText, isNonAnswer, statedExclusions, MAX_REPLY_CHARS, limitsOnly, statesPlan } from './intake-reading.js';
import { excludedFrom, exclusionChange } from './exclusions.js';
import { DEFERRED } from './deferred.js';
import { degreeInfo, degreeSwitch, GOAL_CHIPS } from './degrees.js';
import { GRADUATE_DEGREE_PROMPT } from './candidate-stage-flow.js';
import { PROFILE_QUESTIONS, gapKpi, gapsFor, profileAnswer, profileGaps } from './profile-questions.js';
import { getCandidateKpiSchema, resolveCandidateSchemaKey } from './candidate-kpi-schemas.js';
import { isUndergraduateProfile, normalizeUndergradProfile, undergradBaseline, undergradReadyForExploratoryPrograms } from './undergrad-profile.js';

const EMPTY = new Set(['', 'unknown', 'n/a', 'na', 'not sure', 'to decide', 'tbd', 'null', 'undefined']);
const QUESTION_LABELS = {
  grade: 'current grade', curriculum: 'curriculum', academic: 'GPA or academic record',
  activities: 'activities', intendedMajor: 'intended major', workYears: 'work experience dates',
  leadershipEvidence: 'leadership example and outcome', careerProgression: 'career progression',
  achievementsImpact: 'achievements or measurable impact', testScore: 'test score or testing plan',
  whyMBA: 'why MBA and why now', postMbaGoal: 'post-MBA goal', degree: 'target degree',
  goalClarity: 'target role or academic goal', narrative: 'motivation and narrative',
  research: 'research experience', researchDirection: 'research interests and direction',
  researchField: 'research field or specialization', postPhdGoal: 'career goal immediately after the PhD',
  recommenders: 'recommenders', currentRole: 'current role',
  targetGeography: 'target geography', schoolChoice: 'specific schools vs recommendations',
  targetSchools: 'specific school names',
};

const SCHOOL_LIST_INTENT = /(?:show|generate|build|create|recommend|suggest|refresh|list|see)\s+(?:me\s+)?(?:my\s+)?(?:complete\s+|full\s+|recommended\s+|tailored\s+|possible\s+)?(?:school|program|university)?\s*(?:list|portfolio|matches|schools|programs|universities)|(?:cannot|can't|do not|don't)\s+see[\s\S]{0,80}(?:schools?|programs?|portfolio|list|matches)|\b(?:possible\s+programs|my\s+school\s+list)\b|\bmatch\s+me\b|^\s*(?:recommend|portfolio|school\s+list|university\s+list)\s*[.!]?\s*$|(?:recommend|generate|build|create|show|suggest|refresh|assemble|draft|put\s+together|give\s+me)\b[\s\S]{0,40}\b(?:portfolio|school\s+list|program\s+list|university\s+list|schools|programs|universities|matches)\b/i;

// A pasted CV easily contains words like "built training programs". Only short
// messages can be a request.
const MAX_REQUEST_CHARS = 400;
export const isCvText = (value) => /^\s*Here is my CV/i.test(String(value || ''));

// When to apply, by the date it is asked. 1 to 5 January is still this round.
export function roundOptions(now = new Date()) {
  const date = new Date(now);
  const month = date.getMonth();
  if (month >= 9 || (month === 0 && date.getDate() <= 5)) return ['This round (January)', 'Next autumn', 'Not sure yet'];
  if (month <= 2) return ['This spring (Round 3)', 'Next autumn', 'Not sure yet'];
  return ['This autumn', 'Later', 'Not sure yet'];
}
const ROUND_ANSWER = /\b(?:this (?:round|spring|autumn|fall|year)|next (?:autumn|fall|year|round)|later|january|round\s*[123]|september|october|20\d\d)\b/i;

// Asked instead of a CV, one per turn.
export const WORK_QUESTIONS = {
  currentRole: { question: 'What is your job now?', options: [] },
  workYears: { question: 'How long have you worked?', options: ['Under 2 years', '2 to 4 years', '5 to 7 years', '8 years or more'] },
  achievementsImpact: { question: 'What is one thing you are proud of at work?', options: [] },
};
// A PhD is asked about study and research instead of a job.
export const RESEARCH_QUESTIONS = {
  researchField: { question: 'What field, and what have you studied?', options: [] },
  researchDirection: { question: 'What do you want to research?', options: [] },
};

// The career direction questions: one fixed question at a time, answered by code.
export const PICK_QUESTION = 'Which direction do you want to try first?';
export const triedQuestion = direction => `Did you try one small thing in ${direction}? → Yes, I liked it | Yes, not for me | Not yet`;
export const chosenQuestion = direction => `You chose ${direction}. What next? → Plan a degree for it | Try another`;
export const WORK_ASK = 'Tell me in a few lines about your work and studies.';
export const WORK_ASK_AGAIN = 'Please write one or two sentences about your work and studies.';
export const EXPLORE_REQUEST = 'Help me explore career directions';
const NOT_AN_IDEA = /^(?:yes|no|not |show|see|tell|give|help|recommend|more|something|other|i\b|i['’]|my|add|build|compare|explore|start|continue|upload)/i;
export const ideaChips = text => (String(text || '').split('→')[1] || '').split('|').map(item => item.trim()).filter(item => item && !NOT_AN_IDEA.test(item));
// The directions the advisor offered after being asked to explore.
export function careerIdeas(chat = []) {
  const from = chat.findIndex(message => message?.text === EXPLORE_REQUEST);
  if (from < 0) return [];
  const reply = chat.slice(from + 1).find(message => message?.role !== 'user' && ideaChips(message?.text).length && !String(message.text).includes(PICK_QUESTION));
  return ideaChips(reply?.text).slice(0, 4);
}
export const pickQuestion = chat => [PICK_QUESTION, careerIdeas(chat).join(' | ')].filter(Boolean).join(' → ');

const TRIED = /Did you try one small thing in (.+?)\?(?=\s|$)/;
const CHOSEN = /You chose (.+?)\. What next\?/;
const NOT_A_DIRECTION = /\?|^(?:i(?:'|’)?m\s+)?(?:not sure|unsure|no idea|idk|i don(?:'|’)?t know)\b|^(?:help|show|tell|give|what|how|why|can|could|please)\b/i;

// What an answer to one of them saves and what is said next, or null when the
// reply is something else and goes to the advisor.
export function careerReply(question, value, profile = {}) {
  const asked = String(question || '');
  const answer = String(value || '').trim().replace(/[.!]+$/, '');
  if (!answer) return null;
  if (answer.toLowerCase() === STUDY_INSTEAD.toLowerCase()) {
    const goal = String(profile.careerDirection || '').trim();
    return { patch: { category: 'Graduate', degree: 'Graduate', goalStep: 1, ...(goal ? { postMbaGoal: goal, goalClarity: goal } : {}) }, reply: GRADUATE_DEGREE_PROMPT };
  }
  // Questions asked before this path led to jobs still get a useful answer.
  if (asked.includes(PICK_QUESTION)) {
    if (answer.length > 80 || NOT_A_DIRECTION.test(answer)) return null;
    const direction = answer.replace(/^(?:i(?:'d| would)? (?:like|want) to (?:try|explore)|let(?:'|’)?s try|i(?:'|’)?ll try)\s+/i, '');
    return { patch: { careerDirection: direction, careerTried: '' }, reply: PLACE_QUESTION };
  }
  const tried = TRIED.exec(asked)?.[1];
  if (tried) {
    if (/^yes, not for me$/i.test(answer)) return { patch: { careerDirection: '', careerTried: '' }, reply: WANT_QUESTION };
    if (/^(?:yes, i liked it|not yet)$/i.test(answer)) return { patch: { careerDirection: tried }, reply: PLACE_QUESTION };
    return null;
  }
  if (CHOSEN.test(asked)) {
    // The direction becomes the goal, and the new path starts at its first step.
    const direction = CHOSEN.exec(asked)[1];
    if (/^plan a degree for it$/i.test(answer)) return { patch: { category: 'Graduate', degree: 'Graduate', postMbaGoal: direction, goalClarity: direction, goalStep: 1 }, reply: GRADUATE_DEGREE_PROMPT };
    if (/^try another$/i.test(answer)) return { patch: { careerDirection: '', careerTried: '' }, reply: WANT_QUESTION };
  }
  return careerAnswer(asked, value, profile);
}

const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = { twenty: 20, thirty: 30, forty: 40 };
// "Six years", "about six", "a year and a half", "18 months" as years.
function yearsIn(answer) {
  let text = answer.toLowerCase().replace(/-/g, ' ')
    .replace(new RegExp(`\\b(${Object.keys(TENS).join('|')})(?:\\s+(${UNITS.slice(1, 10).join('|')}))?\\b`, 'g'), (_m, ten, unit) => String(TENS[ten] + Math.max(0, UNITS.indexOf(unit))))
    .replace(new RegExp(`\\b(${UNITS.join('|')})\\b`, 'g'), (word) => String(UNITS.indexOf(word)))
    .replace(/\bhalf (?:a |of a )?year\b/, '0.5 years')
    .replace(/\b(?:a|an) (year|month)\b/, '1 $1')
    .replace(/\bcouple of\b/, '2');
  const half = /\b(?:and a half|and half)\b/.test(text) ? 0.5 : 0;
  const found = text.match(/\d+(?:\.\d+)?/)?.[0];
  if (found == null) return null;
  const months = /\bmonths?\b/.test(text) && !/\byears?\b/.test(text);
  const years = months ? Number(found) / 12 : Number(found) + half;
  return years > 60 ? null : Math.round(years * 10) / 10;
}

// The profile fields an answer to one of them fills, or null.
export function workAnswer(question, value) {
  const field = Object.keys(WORK_QUESTIONS).find(key => String(question || '').includes(WORK_QUESTIONS[key].question));
  const answer = String(value || '').trim();
  if (!field || !answer || isRequestText(answer)) return null;
  if (/^(?:i(?:'|’)?m\s+)?not sure(?: yet)?[.!]*$/i.test(answer)) return { [field]: DEFERRED };
  if (field === 'workYears') {
    if (/^(?:no|none|never|not yet|nothing)(?: yet)?[.!]*$/i.test(answer)) return { workYears: 0 };
    const at = WORK_QUESTIONS.workYears.options.findIndex(option => option.toLowerCase() === answer.toLowerCase());
    const years = at >= 0 ? [1, 3, 6, 8][at] : /^5 to 7/i.test(answer) ? 6 : yearsIn(answer);
    return years == null ? null : { workYears: years };
  }
  return { [field]: field === 'achievementsImpact' ? [answer] : answer };
}

// The questions asked after a CV: one per turn, each with answers to tap.
export const INTAKE_QUESTIONS = {
  // The choices shown depend on the degree: see degrees.js.
  postMbaGoal: { question: 'What do you want to do right after the program?', options: GOAL_CHIPS },
  targetGeography: { question: 'Where do you want to study?', options: ['USA', 'UK', 'Europe', 'Open to anywhere'] },
  schoolChoice: { question: 'Should I recommend schools, or do you have some in mind?', options: ['Recommend my portfolio', 'I have schools in mind'] },
  applicationRound: { question: 'When do you want to apply?', get options() { return roundOptions().slice(0, -1); } },
  ...WORK_QUESTIONS,
  ...RESEARCH_QUESTIONS,
  ...PROFILE_QUESTIONS,
};
const UNSURE_ONLY = /\b(?:not sure|unsure|no idea|don(?:'|’)?t know|idk)\b/i;
// The field an unsure answer is saved under.
const DEFER_AS = { postMbaGoal: 'postMbaGoal', targetGeography: 'destination', applicationRound: 'applicationRound' };

// The question as shown, with the choices for this degree.
export function intakeText(field, profile) {
  const { question, options } = INTAKE_QUESTIONS[field];
  const choices = field === 'postMbaGoal' ? degreeInfo(profile).chips : options;
  return `${question}${choices.length ? ` → ${choices.join(' | ')}` : ''}`;
}

export const intakeField = (text) => Object.keys(INTAKE_QUESTIONS)
  .find(field => String(text || '').includes(INTAKE_QUESTIONS[field].question));

// The question about a missing profile fact this text asks, or undefined.
export const gapField = text => { const field = intakeField(text); return field in PROFILE_QUESTIONS || field === 'workYears' || field === 'achievementsImpact' ? field : undefined; };

export function isIntakeQuestion(text) {
  return !!intakeField(text);
}

export { isRequestText };

const BARE_REPLY = /^(?:yes|yeah|yep|no|nope|not yet|not really|ok(?:ay)?|sure|thanks|thank you|please)[\s.!,]*$/i;
const COUNTRY_WORD = String.raw`(?:the\s+)?(?:usa|u\.s\.(?:a\.)?|us|united states|states|america|uk|u\.k\.|united kingdom|england|britain|london|canada|europe|eu)(?![a-z])`;
const RULED_OUT = new RegExp(String.raw`\b((?:any|every)where (?:but|except)|not|never|no|don['’]?t|won['’]?t|avoid(?:ing)?|except(?: for)?|excluding|other than|outside(?: of)?|but not)\b[^,.;]{0,40}?\b${COUNTRY_WORD}(?:\s*\b(?:or|and|nor)\s+${COUNTRY_WORD})*`, 'gi');
// Drops the countries someone rules out: "Europe, not the UK", "anywhere but the US".
const withoutRuledOut = (value) => String(value || '')
  .replace(RULED_OUT, (_match, lead) => (/where/i.test(lead) ? 'anywhere' : ''));

// Only a reply that is wholly "not sure" moves on; "maybe the US" is read.
const UNSURE_ANSWER = /^\s*(?:i(?:'|’)?m\s+|i am\s+)?(?:not sure|unsure|no idea|skip|later|maybe|i don(?:'|’)?t know|idk|other|something else)(?:\s+(?:yet|for now|right now|at the moment|later|this one))?[\s.!]*$/i;
const CAREER_ANSWER = /\b(?:consult|venture|product|finance|bank|invest|tech|start-?up|entrepreneur|company|business|marketing|manage)/i;
// Other fields a corrected goal may name.
const SECTOR_ANSWER = /\b(?:equity|health|energy|climate|education|law|research|engineering|media|sector|industry)/i;

const CORRECTION_LEAD = /^(?:(?:sorry|oh|actually|wait|no|hmm|correction|scratch that|on second thought)\b[,.:!\s]*)+/i;
// "No" or "hmm" alone does not make what follows a correction.
const CORRECTING = /\b(?:sorry|actually|wait|correction|scratch that|on second thought)\b/i;
// Asking to change it is a correction, not a question.
const ASKS_TO_CHANGE = /^(?:can|could|may) (?:we|i|you) (?:please )?(?=change my (?:goal|answer) to\b)/i;

// The profile fields an answer to any intake question fills, or null.
export function intakeAnswer(question, value, profile) {
  const field = intakeField(question);
  const answer = String(value || '').trim();
  if (!field) return null;
  if (WORK_QUESTIONS[field]) return workAnswer(question, answer);
  if (!answer || isRequestText(answer) || answer.includes('?')) return null;
  if (PROFILE_QUESTIONS[field]) return profileAnswer(field, answer);
  if (/^(?:i(?:'|’)?m\s+)?not sure(?: yet)?[.!]*$/i.test(answer)) return { [DEFER_AS[field] || field]: DEFERRED };
  if (field === 'targetGeography') {
    const { places, clear, excluded } = readPlaces(answer);
    return clear ? { targetCountries: places, destination: places.join(', '), ...(excluded.length ? { excludedCountries: excluded } : {}) } : null;
  }
  if (field === 'applicationRound') return ROUND_ANSWER.test(answer) ? { applicationRound: answer } : null;
  if (field === 'postMbaGoal') {
    if (limitsOnly(answer)) return null;
    return { postMbaGoal: answer, goalClarity: answer, ...(degreeInfo(profile).name === 'PhD' ? { postPhdGoal: answer } : {}) };
  }
  return { [field]: answer, ...(field === 'researchField' ? { academic: answer } : {}) };
}

const isChip = text => GOAL_CHIPS.some(option => option.toLowerCase() === text.toLowerCase());

const GOAL_SAID_AT = ['gapRecommenders', 'gapProfessors', 'gapLeadership', 'gapGrades', 'gapTest', 'gapEnglish'];

// The new goal, when the reply to a later intake question corrects it instead.
export function goalCorrection(question, value) {
  if (String(value || '').length > MAX_REPLY_CHARS) return '';
  const field = intakeField(question);
  let answer = String(value || '').replace(/’/g, "'").trim();
  if (ASKS_TO_CHANGE.test(answer)) answer = answer.replace(ASKS_TO_CHANGE, '').replace(/[\s?]+$/, '');
  // "I want to build a climate company", said when asked who could recommend them.
  if (GOAL_SAID_AT.includes(field) && statesPlan(answer) && !isRequestText(answer) && !/\bstud(?:y|ying)\b/i.test(answer)
    && (CAREER_ANSWER.test(answer) || SECTOR_ANSWER.test(answer) || /\b(?:build|start|found|run|lead)\b/i.test(answer))) return answer.replace(/[.!]+$/, '');
  if (!field || field === 'postMbaGoal' || field in WORK_QUESTIONS || field in RESEARCH_QUESTIONS || field in PROFILE_QUESTIONS || isRequestText(answer) || isCvText(answer)) return '';
  const plain = answer.replace(/[.!]+$/, '');
  const named = /\b(?:my goal is|change my goal)\b/i.test(plain);
  const led = CORRECTING.test(plain.match(CORRECTION_LEAD)?.[0] || '');
  const meant = named || led
    || /\b(?:i meant?|instead|rather|change (?:that|it|my answer))\b/i.test(plain)
    || /^(?:i (?:want|would like|aim|plan|hope) to|i'd like to)\b/i.test(plain)
    || isChip(plain);
  if (!meant || !(named || CAREER_ANSWER.test(plain) || SECTOR_ANSWER.test(plain) || isChip(plain)) || readPlaces(plain).mentioned.length) return '';
  let goal = plain.replace(CORRECTION_LEAD, '')
    .replace(/^(?:(?:my goal is(?: now| actually)?|change my (?:goal|answer) to|i meant?|change (?:that|it|my (?:goal|answer)) to|make (?:that|it))\b[\s:,]*)/i, '')
    .replace(/[,;]?\s+not\s+[^,.;]+$/i, '');
  if (led) {
    goal = goal.replace(/^i(?:'d| would)? (?:actually )?(?:rather )?(?:want |like )?(?:to )?(?:work|be|go|move) (?:in|into)\s+/i, '')
      .replace(/^i (?:actually )?want (?!to\b)/i, '');
  }
  // "I don't want consulting" says what the goal is not.
  return /\b(?:not|no|never|don't|dont|schools?|list)\b/i.test(goal) ? '' : goal.trim();
}

// Whether a reply to an intake question can be saved as its answer. A tapped
// option always can; otherwise it must be unmistakably an answer.
function isDirectAnswer(question, value) {
  const field = intakeField(question);
  const answer = String(value || '').trim();
  if (goalCorrection(question, answer)) return false;
  if (INTAKE_QUESTIONS[field]?.options.some(option => option.toLowerCase() === answer.toLowerCase())) return true;
  if (!answer || isRequestText(answer)) return false;
  if (PROFILE_QUESTIONS[field]) return !!profileAnswer(field, answer);
  // Ruling a country out says nothing about a goal or a school.
  if (field !== 'targetGeography' && statedExclusions(answer).length) return false;
  if (field === 'schoolChoice') return BARE_REPLY.test(answer) || !isNonAnswer(answer);
  if (field === 'targetGeography') return readPlaces(answer).clear;
  if (field === 'applicationRound') return ROUND_ANSWER.test(answer);
  if (field === 'workYears') return !!workAnswer(question, answer);
  if (field === 'currentRole' || field === 'achievementsImpact' || field in RESEARCH_QUESTIONS) return true;
  return !isNonAnswer(answer);
}

// True when the advisor asked an intake question and the reply is something else,
// so it goes to the advisor and the question is asked again.
export function isIntakeDetour(question, value) {
  const answer = String(value || '').trim();
  if (!intakeField(question) || !answer || UNSURE_ANSWER.test(answer) || isCvText(answer) || isAdvanceRequest(answer, question)) return false;
  return !isDirectAnswer(question, answer);
}

// The question to put again after a reply that did not settle it, with what the
// reply named to tap, and a way past.
export function askAgain(question, reply) {
  const field = intakeField(question);
  const { question: text } = INTAKE_QUESTIONS[field];
  // The goal choices follow the degree, so they are read back from the question.
  const shown = field === 'postMbaGoal' ? String(question).split(' → ')[1]?.split('|').map(item => item.trim()) : null;
  const options = (shown || (field === 'postMbaGoal' ? degreeInfo().chips : INTAKE_QUESTIONS[field].options)).filter(item => item !== 'Not sure yet' && item !== 'Skip');
  const refused = statedExclusions(reply);
  const named = field === 'targetGeography' ? readPlaces(reply).mentioned.filter(place => !refused.includes(place)) : [];
  const choices = named.length ? [...named, 'Open to anywhere'] : options;
  return `${named.length ? 'Just to check. ' : ''}${text} → ${[...choices, 'Not sure yet'].join(' | ')}`;
}

// Whether a reply is a question or request, rather than an unclear answer.
export const isAskingSomething = (value) => isRequestText(value);

// How many times running the advisor has now put this question.
export function timesAsked(question, messages = []) {
  const field = intakeField(question);
  const said = messages.filter(item => item?.role === 'ai' || item?.role === 'assistant');
  let count = 0;
  while (field && count < said.length && intakeField(said.at(-1 - count).text) === field) count += 1;
  return count;
}

// Reads short answers ("Consulting", "US") through the question they answer.
// On their own they carry no keywords, so they used to be ignored.
function parseAnsweredQuestions(messages = []) {
  const out = {};
  messages.forEach((message, index) => {
    const previous = messages[index - 1];
    if (!['user', 'candidate'].includes(message?.role) || !['ai', 'assistant'].includes(previous?.role)) return;
    const answer = String(message.text || '').trim();
    if (!answer || answer.length > MAX_REQUEST_CHARS) return;
    const career = careerReply(previous.text, answer);
    // The type and degree are the profile's to keep, not the thread's.
    if (career) { const { category, degree, goalStep, ...facts } = career.patch; Object.assign(out, facts); return; }
    if (degreeSwitch(answer)) return;
    const correction = goalCorrection(previous.text, answer);
    if (correction) { out.postMbaGoal = correction; out.goalClarity = correction; }
    if (answer.includes('?')) return;
    const intake = intakeField(previous.text);
    if (intake && UNSURE_ANSWER.test(answer) && UNSURE_ONLY.test(answer) && DEFER_AS[intake]) { out.deferred = { ...out.deferred, [DEFER_AS[intake]]: DEFERRED }; return; }
    if (intake in WORK_QUESTIONS || intake in RESEARCH_QUESTIONS || intake in PROFILE_QUESTIONS) {
      Object.assign(out, intakeAnswer(previous.text, answer) || {});
      return;
    }
    if (intake === 'applicationRound') {
      if (!isIntakeDetour(previous.text, answer) && !UNSURE_ANSWER.test(answer)) out.applicationRound = answer;
      return;
    }
    if (isIntakeDetour(previous.text, answer)) return;
    if (UNSURE_ANSWER.test(answer) || isCvText(answer) || isAdvanceRequest(answer, previous.text)) return;
    const asked = String(previous.text || '').split('→')[0];
    const question = (asked.match(/[^.!?\n]*\?/g) || []).pop() || '';
    if (/\bwhere\b.{0,40}\bstudy\b|\b(?:which|what)\b.{0,30}\b(?:countr|region|geograph)/i.test(question)) {
      const { places, clear, excluded } = readPlaces(answer);
      if (!clear) return;
      out.excludedCountries = excluded;
      // "Consulting, and I want to study in the UK" also answers the goal.
      if (CAREER_ANSWER.test(answer)) { out.postMbaGoal = answer; out.goalClarity = answer; }
      out.targetCountries = places;
      out.destination = places.join(', ');
    } else if (isRequestText(answer) || isNonAnswer(answer)) {
      // Nothing to keep.
    } else if (/\bwhy\b.{0,30}\b(?:mba|now|degree|master)/i.test(question)) {
      out.whyMBA = answer;
    } else if (/\b(?:role|sector|career|job|goal|industry|do|work)\b.{0,60}\bafter\b|\bpost[- ](?:mba|degree|program)|\b(?:short|long)[- ]term goal|\bcareer goal/i.test(question)) {
      out.postMbaGoal = answer;
      out.goalClarity = answer;
    }
  });
  return out;
}

function clean(value) {
  return typeof value === 'string' ? value.trim() : value;
}

export function isKnown(value) {
  if (value === false || value === 0) return true;
  if (value == null) return false;
  if (Array.isArray(value)) return value.some(isKnown);
  if (typeof value === 'object') return Object.values(value).some(isKnown);
  return !EMPTY.has(String(value).trim().toLowerCase());
}

function unique(values) {
  return [...new Set(values.filter(isKnown).map(value => typeof value === 'string' ? value.trim() : value))];
}

function safeJson(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

function profileBlocks(messages = []) {
  return messages.flatMap(message => {
    const text = String(message?.text || '');
    return [...text.matchAll(/<PROFILE>([\s\S]*?)<\/PROFILE>/gi)]
      .map(match => safeJson(match[1]))
      .filter(value => value && typeof value === 'object');
  });
}

function allText(messages = [], extraText = '', cvExtraction = '') {
  return [
    typeof cvExtraction === 'string' ? cvExtraction : JSON.stringify(cvExtraction || {}),
    extraText,
    ...messages
      .filter(message => message?.role === 'user' || message?.role === 'candidate')
      .map(message => message?.text || ''),
  ].filter(Boolean).join('\n');
}

// What the candidate wrote outside the intake questions. Replies to those are
// read only by parseAnsweredQuestions, so a refused one leaves nothing behind.
const outsideIntake = (messages = []) => messages.filter((message, index) =>
  !isIntakeQuestion(messages[index - 1]?.text) || isCvText(message?.text));

// Grades and scores named in a text. A mark out of 20 or 100 is kept as written:
// it must never be cut down to its first digit.
export function parseScoreFacts(text) {
  const out = {};
  const gpa = gpaIn(text);
  if (gpa) {
    const written = `${gpa.written}${gpa.weighted ? ' weighted' : ''}`;
    out.academic = `GPA ${written}`;
    // A mark out of 100 is kept as written; what it is worth is an estimate.
    if (readGrades(written)?.gpa == null || /\/\s*100$|%$/.test(written)) out.grades = written;
    else {
      out.gpa = gpa.weighted ? written : gpa.value;
      if (gpa.scale && gpa.scale !== 4) out.gpaScale = gpa.scale;
    }
  }
  const found = scoresIn(text);
  // Each keeps its own name. An admission test leads over an English one.
  for (const type of ['GMAT', 'GRE', 'SAT', 'ACT', 'LSAT', 'MCAT', 'IELTS', 'TOEFL']) {
    if (!found[type]) continue;
    out[type.toLowerCase()] = found[type].testScore;
    out.testScore ||= `${type}${found[type].testFocus ? ' Focus' : ''} ${found[type].testScore}`;
  }
  return out;
}

// Shared with extractWorkTimeline() below: a date range on a line describing a
// degree (education) should never be unioned into work-experience months.
const EDUCATION_LINE_PATTERN = /\b(bachelor(?:'s)?|master(?:'s)?|b\.?a\.?|b\.?sc\.?|m\.?a\.?|m\.?sc\.?|ph\.?d\.?|undergraduate degree|graduate degree|graduated from|university|college)\b/i;

// A tapped choice, or a change of plan, is not a degree already held.
const CHOICE_LINE = /^(?:(?:mba|executive mba|llm|jd|msc|ma|mpp|md|phd|master['’]s|undergraduate|another master['’]s degree|phd or doctorate)[.!]?|(?:actually[,\s]+)?i(?:'d| would)? (?:want|like|rather)\b.*)$/i;

function parseEducationFacts(text) {
  const education = unique(String(text || '').split(/\n+|(?<=[.!?])\s+/)
    .map(line => line.trim())
    .filter(line => EDUCATION_LINE_PATTERN.test(line) && !CHOICE_LINE.test(line))
    .filter(line => !/\b(?:target|apply|applying|recommend|interested in)\b.{0,30}\b(?:university|college)\b/i.test(line)))
    .slice(0, 8);
  return education.length ? { education, academic: education.join(' | ') } : {};
}

function parseNarrativeFacts(text) {
  const out = {};
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  const why = sentences.find(s => /(?:why\s+(?:an?\s+)?mba|why\s+now|motivation\s*(?:is|:|[-–—])|mba\s+(?:because|to|will|would)|pursu(?:e|ing)\s+an?\s+mba|business school\s+(?:because|to)|(?:tools?|knowledge|network|credibility)\b.{0,80}\btransition\s+to)/i.test(s));
  const goal = sentences.find(s => /(?:post[- ]mba|after\s+(?:the\s+)?mba|short[- ]term goal|long[- ]term goal|career goal|target role|want to (?:become|move|transition|work|lead|build))/i.test(s));
  const whyNow = sentences.find(s => /(?:why\s+now|now(?:\s+is)?\s+(?:the\s+)?time|time\s+to\s+(?:move|transition)|glass\s+ceiling|market\s+(?:is\s+)?(?:too\s+)?small|after\s+.{0,100}\s+(?:deal|project).{0,50}\s+(?:closed|concluded|finished))/i.test(s));
  if (why) { out.whyMBA = why; out.narrative = why; }
  if (whyNow) {
    out.whyNow = whyNow;
    if (!out.whyMBA) out.whyMBA = whyNow;
    if (!out.narrative) out.narrative = whyNow;
  }
  if (goal) { out.postMbaGoal = goal; out.goalClarity = goal; }
  return out;
}

function parseTargetFacts(text) {
  const out = {};
  const recommendationIntent = SCHOOL_LIST_INTENT.test(text) || /want recommendations|recommend a portfolio/i.test(text);
  const namedIntent = /(?:target schools?|schools? (?:are|include)|applying to|specific schools?)/i.test(text);
  if (recommendationIntent) out.schoolChoice = 'recommendations';
  if (namedIntent) out.schoolChoice = 'specific';
  return out;
}

function parseGeographyFacts(text) {
  const value = withoutRuledOut(text);
  const patterns = [
    ['USA', /(?:^|\n|\b(?:target|study|destination|considering|schools?|programs?)\s*(?:(?:is|are|in|:|-)\s*)?)(?:the\s+)?(?:usa|u\.s\.|united states)(?:\s+only)?\b/i],
    ['UK', /(?:^|\n|\b(?:target|study|destination|considering|schools?|programs?)\s*(?:(?:is|are|in|:|-)\s*)?)(?:the\s+)?(?:uk|u\.k\.|united kingdom)(?:\s+only)?\b/i],
    ['Canada', /(?:^|\n|\b(?:target|study|destination|considering|schools?|programs?)\s*(?:(?:is|are|in|:|-)\s*)?)canada(?:\s+only)?\b/i],
    ['Europe', /(?:^|\n|\b(?:target|study|destination|considering|schools?|programs?)\s*(?:(?:is|are|in|:|-)\s*)?)europe(?:\s+only)?\b/i],
    ['Global', /\b(?:open to anywhere|global portfolio|anywhere in the world)\b/i],
  ];
  const targetCountries = patterns.filter(([, pattern]) => pattern.test(value)).map(([country]) => country);
  return targetCountries.length ? { targetCountries, destination: targetCountries.join(', ') } : {};
}

function parseProgramFacts(text) {
  // The onboarding choice is often stored only in chat history. Preserve the
  // unambiguous MBA selection so a generic "Graduate" category does not route
  // the candidate through the general-master's completeness schema.
  if (/(?:^|\n)[^\S\n]*MBA[^\S\n]*(?:$|\n)|\b(?:targeting|applying\s+(?:to|for)|pursuing)\s+(?:an?\s+)?MBA\b/i.test(String(text || ''))) {
    return { degree: 'MBA', programType: 'MBA' };
  }
  return {};
}

function monthIndex(year, month = 1) {
  return Number(year) * 12 + Math.max(0, Number(month) - 1);
}

function parseDateToken(token, now) {
  const value = String(token || '').trim();
  if (/present|current|now/i.test(value)) return monthIndex(now.getUTCFullYear(), now.getUTCMonth() + 1);
  const match = value.match(/(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s,/-]*|(\d{1,2})[/.])?(19\d{2}|20\d{2})/i);
  if (!match) return null;
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  // Numeric months (06/2021, 6.2021) are as common on CVs as named ones.
  const numericMonth = Number(match[2]);
  const month = months[String(match[1] || '').toLowerCase()] || (numericMonth >= 1 && numericMonth <= 12 ? numericMonth : 1);
  return monthIndex(Number(match[3]), month);
}

export function extractWorkTimeline(text, now = new Date()) {
  const lines = String(text || '').split(/\n+/).map(line => line.trim()).filter(Boolean);
  const range = /((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s,/-]*|\d{1,2}[/.])?(?:19\d{2}|20\d{2}))\s*(?:[-–—]|\bto\b)\s*((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s,/-]*|\d{1,2}[/.])?(?:19\d{2}|20\d{2})|present|current|now)/ig;
  const roles = [];
  lines.forEach((line, index) => {
    for (const match of line.matchAll(range)) {
      const startMonth = parseDateToken(match[1], now);
      const endMonth = parseDateToken(match[2], now);
      if (startMonth == null || endMonth == null || endMonth <= startMonth || endMonth - startMonth > 720) continue;
      const context = [lines[index - 1], line, lines[index + 1]].filter(Boolean).join(' | ');
      const militaryPattern = /\b(idf|army|military|armed forces?|navy|air force|defen[cs]e force|national service)\b/i;
      const lineWithoutDates = line.replace(range, ' ').replace(/[|•·,;:-]/g, ' ').trim();
      const military = militaryPattern.test(line) || (!lineWithoutDates && militaryPattern.test(lines[index - 1] || ''));
      // Education/award/certification date ranges are not work experience.
      // Military service is preserved even if a line also reads as academic
      // (e.g. a service academy), matching militaryPattern's own precedence above.
      const education = !military && (
        EDUCATION_LINE_PATTERN.test(line)
        || (!lineWithoutDates && EDUCATION_LINE_PATTERN.test(lines[index - 1] || ''))
      );
      if (education) continue;
      roles.push({
        startDate: match[1], endDate: match[2], startMonth, endMonth,
        military, context,
        // The role's own wording: the dated line minus its dates, or the line
        // above when the dates sit on a line of their own.
        title: lineWithoutDates || (lines[index - 1] || '').trim(),
      });
    }
  });
  const total = new Set(), military = new Set(), civilian = new Set();
  roles.forEach(role => {
    for (let month = role.startMonth; month < role.endMonth; month += 1) {
      total.add(month);
      (role.military ? military : civilian).add(month);
    }
  });
  const latest = roles.slice().sort((a, b) => b.endMonth - a.endMonth)[0];
  const current = roles.find(role => /present|current|now/i.test(role.endDate)) || latest;
  const companies = unique(roles.map(role => role.context
    .replace(range, ' ')
    .replace(/\s*[|•·]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()).filter(value => value && value.length <= 140));
  const years = months => Math.round((months / 12) * 10) / 10;
  return {
    roles,
    workMonths: total.size,
    workYears: years(total.size),
    militaryYears: years(military.size),
    civilianWorkYears: years(civilian.size),
    currentRole: current?.context || null,
    currentCompany: current?.context || null,
    companies,
    datesResolved: roles.length > 0,
  };
}

// Progression is rarely announced with the word "promoted". Titles that imply
// seniority, an appointment, or an explicitly widened scope all count as
// source-backed progression evidence.
const CAREER_PROGRESSION_PATTERN = /\b(promoted|promotion|progressed|advanced|senior|manager|director|head|partner|principal|vice president|vp|chief|team lead|team leader|commander|appointed|elevated|rose to|took over|increasing responsibility|(?:expanded|growing|grew|broader|wider)\s+(?:scope|role|remit|responsibilit\w+|team)|now\s+(?:managing|leading|heading|commanding))/i;

// When no line states progression outright, a dated role history with two or
// more distinct roles is still real evidence: it shows the candidate moved
// from one role to the next. It is recorded as a plain chronological summary
// so the scorer credits it as "present, not yet quantified" rather than
// leaving the KPI empty even though the CV answered it.
export function summarizeRoleProgression(timeline) {
  const seen = new Set();
  const ordered = (timeline?.roles || [])
    .slice()
    .sort((a, b) => a.startMonth - b.startMonth)
    .map(role => (role.title ? `${role.title} (${role.startDate} to ${role.endDate})` : ''))
    .map(label => String(label || '').replace(/\s+/g, ' ').trim())
    .filter(label => label && label.length <= 160 && !seen.has(label.toLowerCase()) && seen.add(label.toLowerCase()));
  if (ordered.length < 2) return null;
  return `Role history, earliest to latest: ${ordered.join(' -> ')}`;
}

function extractEvidence(text) {
  const lines = joinWrapped(text).split(/\n+|(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean);
  const leadershipEvidence = unique(lines.filter(line => /\b(led|managed|supervised|founded|captain|headed|mentored|directed|owned|leadership|commander|commanded|in charge of|team of \d+|\d+\s+(?:soldiers|people|staff|reports))/i.test(line))).slice(0, 8);
  const achievementsImpact = unique(lines.filter(line => /\b(achieved|increased|reduced|grew|improved|launched|built|won|awarded|promoted|saved|generated|impact)\b|\b\d+(?:\.\d+)?%/i.test(line))).slice(0, 8);
  return {
    leadershipEvidence,
    achievementsImpact,
    careerProgression: unique(lines.filter(line => CAREER_PROGRESSION_PATTERN.test(line))).slice(0, 8),
    internationalExposure: unique(lines.filter(line => /\b(international|global|cross-border|countries|languages|multinational|overseas)/i.test(line))).slice(0, 8),
    community: unique(lines.filter(line => /\b(volunteer|community|nonprofit|ngo|extracurricular|pro bono|mentored)/i.test(line))).slice(0, 8),
  };
}

function confirmedAbsent(text, field) {
  const rules = {
    leadershipEvidence: /\b(no|without|do not have|don't have|never had)\b.{0,35}\b(leadership|led|managed)/i,
    community: /\b(no|without|do not have|don't have|never)\b.{0,35}\b(volunteer|community|extracurricular)/i,
    research: /\b(no|without|do not have|don't have|never)\b.{0,35}\bresearch/i,
    recommenders: /\b(no|without|do not have|don't have)\b.{0,35}\brecommender/i,
  };
  return rules[field]?.test(text) || false;
}

function inferredAskedFields(messages = []) {
  const assistantText = messages.filter(m => m?.role === 'ai' || m?.role === 'assistant').map(m => m.text || '').join('\n');
  const patterns = {
    workYears: /how many years|work experience|employment dates/i,
    leadershipEvidence: /leadership|when you led|managed a team/i,
    careerProgression: /promotion|career progression|increasing responsibility/i,
    achievementsImpact: /achievement|measurable impact|quantif/i,
    testScore: /gmat|gre|sat|act|test score|testing plan/i,
    academic: /gpa|grades|transcript|academic record/i,
    whyMBA: /why mba|why now/i,
    postMbaGoal: /post[- ]mba|career goal|target role/i,
    recommenders: /recommender|recommendation/i,
    research: /research experience|thesis|publication/i,
    targetSchools: /specific schools|want recommendations/i,
    // Doctoral one-at-a-time follow-ups — remembering these is what stops the
    // same research KPI being asked twice across turns.
    researchField: /research field|field of study|field of research|speciali[sz]ation/i,
    researchDirection: /research (?:interests?|direction|problems?|questions?)|problems? (?:do you want|you want) to (?:solve|work on)/i,
    postPhdGoal: /post[- ]phd|after (?:your|the) phd|right after the program|academia,? or industry/i,
    targetGeography: /where do you want to study|target geography|which countr/i,
    applicationRound: /when do you want to apply/i,
  };
  return Object.entries(patterns).filter(([, pattern]) => pattern.test(assistantText)).map(([field]) => field);
}

function fieldValue(facts, field) {
  const aliases = {
    academic: facts.academic || facts.gpa || facts.grades || facts.transcriptStatus || facts.transcript || facts.education || facts.degrees || facts.school || facts.university,
    testScore: facts.testScore || facts.gmat || facts.gre || facts.sat || facts.act || facts.tests,
    activities: facts.activities || facts.extracurriculars || facts.strongestActivity,
    subjects: facts.subjects || facts.interests || facts.favoriteSubjects || facts.interestCluster,
    achievementsImpact: facts.achievementsImpact || facts.achievements || facts.awards,
    leadershipEvidence: facts.leadershipEvidence || facts.leadership,
    careerProgression: facts.careerProgression,
    whyMBA: facts.whyMBA || facts.whyMba || facts.narrative,
    postMbaGoal: facts.postMbaGoal || facts.goals || facts.goalClarity,
    goalClarity: facts.goalClarity || facts.goals || facts.postMbaGoal,
    narrative: facts.narrative || facts.whyMBA || facts.whyMba || facts.whyNow || facts.goalClarity || facts.postMbaGoal,
    researchDirection: facts.researchDirection || facts.researchInterests || facts.goals,
    researchField: facts.researchField || facts.field || facts.specialization || facts.thesis,
    postPhdGoal: facts.postPhdGoal || facts.goalClarity || facts.postMbaGoal || facts.goals,
    currentRole: facts.currentRole || facts.role,
  };
  return aliases[field] ?? facts[field];
}

export function isAdvanceRequest(value, question) {
  const text = String(value || '').trim();
  if (text.length > MAX_REQUEST_CHARS || isCvText(text)) return false;
  return /^(?:next|continue|advance|proceed|move on)(?:\s+(?:my|the|to))?(?:\s+(?:analysis|next step|pipeline))?[.!]?$/i.test(text)
    || /(?:please\s+)?(?:advance|proceed|move)\s+(?:me\s+)?to\s+the\s+next\s+(?:step|stage)/i.test(text)
    || /continue\s+(?:with\s+)?(?:my|the)?\s*analysis/i.test(text)
    || /recommend\s+(?:me\s+)?(?:my\s+)?(?:school\s+)?portfolio/i.test(text)
    || /extract\s+(?:it\s+)?from\s+(?:the\s+|my\s+)?(?:cv|resume|résumé)/i.test(text)
    || isSchoolListRequest(text, question);
}

// "I want to help build schools" answers the goal question; it asks for no list.
const OWN_GOAL = /^(?:(?:honestly|well|actually|i think|probably)[,\s]+)*(?:(?:i (?:want|would like|hope|aim|plan) to|i['’]d (?:like|love) to|my goal is to)\s+(?!(?:see|show|get|view|find|look|check|browse|compare|have|apply)\b)|help\s+(?!me\b))/i;
const ABOUT_A_LIST = /\b(?:me|list|portfolio|matches|recommend\w*|suggest\w*|my (?:schools?|programs?|options))\b/i;

const isGoalAboutSchools = (text, question) => SCHOOL_LIST_INTENT.test(String(text || '')) && !isSchoolListRequest(text, question)
  && intakeField(question) === 'postMbaGoal';

// `question` is what the advisor asked just before, when the caller knows it.
export function isSchoolListRequest(value, question) {
  const text = String(value || '').trim();
  if (text.length > MAX_REQUEST_CHARS || isCvText(text)) return false;
  if (intakeField(question) === 'postMbaGoal' && OWN_GOAL.test(text) && !ABOUT_A_LIST.test(text)) return false;
  return SCHOOL_LIST_INTENT.test(text) || asksForNewList(text)
    || /^(?:next|continue|proceed|move on)[.!]?$/i.test(text)
    || /\bcontinue\s+(?:my\s+)?analysis\b/i.test(text);
}

// Asking for a list to be made, rather than to see the one there is.
export const wantsNewList = (value) => isSchoolListRequest(value)
  && /\b(?:recommend|generate|build|create|rebuild|regenerate|redo|refresh|update|suggest|new|another|fresh)\b/i.test(String(value));

// A new list in so many words. It is made again even when no limit changed,
// because grades, scores or activities may have been added since.
const NEW_LIST = /\b(?:rebuild|regenerate|redo|refresh|update)\b.{0,24}\blist\b|\b(?:new|another|fresh|updated)\b.{0,24}\blist\b/i;
export const asksForNewList = (value) => {
  const text = String(value || '').trim();
  return text.length <= 90 && NEW_LIST.test(text) 
    && !/\b(?:with|add|remove|without|not|don['’]?t|no)\b|\b(?:activit|reading|task|to-?do|check|document|scholarship|job|subject|essay)/i.test(text);
};

export function hasStrongProfileBaseline({ sourceTextExists = false, usefulEvidenceCount = 0 } = {}) {
  return sourceTextExists === true && Number(usefulEvidenceCount) >= 3;
}

// "No US schools please" rules a country out and "the US is fine" lets it back.
// A saved list is changed by the latest message only; one still being read from
// the conversation, by everything said.
function applyExclusionChanges(merged, profile, messages = []) {
  const saved = excludedFrom(profile);
  const current = { ...merged, excludedCountries: saved ?? merged.excludedCountries };
  const said = messages.filter((message) => message?.role === 'user').map((message) => message.text);
  for (const text of saved === undefined ? said : said.slice(-1)) {
    const change = isCvText(text) ? null : exclusionChange(text, current);
    if (!change) continue;
    Object.assign(current, change);
    Object.assign(merged, change);
  }
  if (current.excludedCountries !== undefined) merged.excludedCountries = current.excludedCountries;
}

export function buildCandidateFacts(input = {}) {
  const {
    cvExtraction = {}, extraText = '', profileSources = {}, messages = [], profile = {}, scores = {},
    candidateType, targetSchools = [], askedFields = [], now = new Date(),
  } = { ...input, profile: withoutAppText(input.profile), cvExtraction: withoutAppText(input.cvExtraction) };
  const sourceFileText = profileSources?.fileText || cvExtraction;
  const sourceExtraText = [
    profileSources?.pastedText,
    profileSources?.additionalText,
    extraText,
    profile?.normalizedSourceEnglish,
    profile?.candidateFacts?.normalizedSourceEnglish,
  ].filter(Boolean).join('\n\n');
  const text = allText(messages, sourceExtraText, sourceFileText);
  const written = allText(outsideIntake(messages), sourceExtraText, sourceFileText);
  const blocks = profileBlocks(messages);
  const extractedObject = cvExtraction && typeof cvExtraction === 'object' ? cvExtraction : {};
  const merged = Object.assign({}, extractedObject, ...blocks, profile?.candidateFacts || {}, profile);
  const asking = allText(messages.filter((message, index) => !isGoalAboutSchools(message?.text, messages[index - 1]?.text)), sourceExtraText, sourceFileText);
  Object.assign(merged, parseEducationFacts(text), parseScoreFacts(text), parseNarrativeFacts(written), parseTargetFacts(asking), parseGeographyFacts(written), parseProgramFacts(text));
  const answered = parseAnsweredQuestions(messages);
  // A reply about location lists every place; the text patterns above may have
  // caught only the first. A saved destination still wins.
  if (answered.targetCountries && !isKnown(profile?.targetCountries || profile?.destination)) {
    Object.assign(merged, { targetCountries: answered.targetCountries, destination: answered.destination });
    if (excludedFrom(profile) === undefined && answered.excludedCountries.length) merged.excludedCountries = answered.excludedCountries;
  }
  // Saved as "To decide" by the caller; never read here as an answer.
  if (answered.deferred) merged.deferred = answered.deferred;
  for (const [key, value] of Object.entries(answered)) {
    if (key !== 'deferred' && !isKnown(merged[key])) merged[key] = value;
  }
  // A correction in the latest turn replaces the goal saved before it.
  const [asked, reply] = messages.slice(-2);
  const correction = goalCorrection(asked?.text, reply?.text);
  if (correction) Object.assign(merged, { postMbaGoal: correction, goalClarity: correction });
  const timeline = extractWorkTimeline(text, now);
  if (timeline.datesResolved) Object.assign(merged, timeline);
  const evidence = extractEvidence(text);
  for (const [key, value] of Object.entries(evidence)) {
    if (value.length) merged[key] = unique([...(Array.isArray(merged[key]) ? merged[key] : [merged[key]]), ...value]);
  }
  if (!isKnown(merged.careerProgression)) {
    const roleProgression = summarizeRoleProgression(timeline);
    if (roleProgression) {
      merged.careerProgression = [roleProgression];
      merged.careerProgressionSource = 'role-timeline';
    }
  }
  merged.targetSchools = unique([...(Array.isArray(merged.targetSchools) ? merged.targetSchools : []), ...targetSchools]);
  if (merged.targetSchools.length) merged.schoolChoice = 'specific';
  merged.selectedCandidateType = resolveCandidateSchemaKey(merged, candidateType);
  if (isUndergraduateProfile(merged, merged.selectedCandidateType)) Object.assign(merged, normalizeUndergradProfile({ ...merged, category: 'Undergraduate' }));
  merged.scores = scores && typeof scores === 'object' ? { ...scores } : {};
  merged.sources = {
    uploadedFileText: isKnown(profileSources?.fileText || cvExtraction),
    pastedText: isKnown(profileSources?.pastedText),
    additionalText: isKnown(profileSources?.additionalText || extraText),
    chatHistory: messages.length > 0,
    profileState: isKnown(profile),
    scores: isKnown(scores),
    selectedCandidateType: true,
    targetSchools: merged.targetSchools.length > 0,
    normalizationRequested: profileSources?.normalizeToEnglish === true,
    normalizationLanguage: profile?.normalizationLanguage || merged.normalizationLanguage || profileSources?.targetLanguage || null,
  };
  merged.sourceLanguages = unique([
    ...(Array.isArray(profile?.sourceLanguages) ? profile.sourceLanguages : [profile?.sourceLanguages]),
    ...(Array.isArray(merged.sourceLanguages) ? merged.sourceLanguages : [merged.sourceLanguages]),
  ]);
  merged.normalizationLanguage = profile?.normalizationLanguage || merged.normalizationLanguage || profileSources?.targetLanguage || null;

  // After a file, what it did not say is asked, whatever was asked before it.
  const fileAt = messages.findLastIndex(message => isCvText(message?.text));
  const gapsOn = !profile?.noCv && (fileAt >= 0 || profile?.firstVisit === true) && gapsFor(merged).length > 0;
  // A second file does not bring back what was asked, or skipped, after the first.
  const saidSince = messages.slice(Math.max(0, messages.findIndex(message => isCvText(message?.text))));
  const gapsAsked = gapsOn ? gapsFor(merged).filter(field => saidSince.some(message => message?.role !== 'user' && intakeField(message?.text) === field)) : [];
  const gaps = gapsOn && fileAt >= 0 ? profileGaps(merged).filter(field => !gapsAsked.includes(field)) : [];

  const schema = getCandidateKpiSchema(merged, candidateType);
  const required = schema.requiredFacts || [];
  const optional = schema.optionalFacts || [];
  const knownFields = unique([...required, ...optional].filter(field => isKnown(fieldValue(merged, field))));
  const missingFields = required.filter(field => !isKnown(fieldValue(merged, field)) && !confirmedAbsent(text, field));
  const confirmedAbsentFields = unique([...required, ...optional].filter(field => confirmedAbsent(text, field)));
  const rememberedAsked = unique([
    ...(profile?.profileCompleteness?.askedFields || []),
    ...(merged?.profileCompleteness?.askedFields || []),
    ...askedFields,
    ...inferredAskedFields(messages),
    ...gapsAsked.map(gapKpi),
    // Put off with "not sure yet": not asked again.
    ...Object.entries(DEFER_AS).filter(([, key]) => answered.deferred?.[key] || profile?.[key] === DEFERRED).map(([field]) => field),
  ]);
  const evidenceCount = required.filter(field => isKnown(fieldValue(merged, field))).length;
  const usefulEvidenceCount = [
    fieldValue(merged, 'academic'), fieldValue(merged, 'testScore'), merged.workYears,
    merged.currentRole || merged.currentCompany || merged.roles,
    fieldValue(merged, 'leadershipEvidence'), fieldValue(merged, 'careerProgression'),
    fieldValue(merged, 'achievementsImpact'), fieldValue(merged, 'whyMBA'),
    fieldValue(merged, 'postMbaGoal'), merged.research || merged.researchExperience,
    merged.activities || merged.community,
  ].filter(isKnown).length;
  const confidence = required.length ? Math.round((evidenceCount / required.length) * 100) / 100 : 0;
  const unaskedMissing = missingFields.filter(field => !rememberedAsked.includes(field));
  const fromCandidate = (message) => message?.role === 'user' || message?.role === 'candidate';
  const latestUserAt = messages.findLastIndex(fromCandidate);
  const latestUserText = messages[latestUserAt]?.text || '';
  const askedBefore = messages[latestUserAt - 1]?.text;
  const userHistoryText = messages
    .filter((message, index) => fromCandidate(message) && !isCvText(message?.text) && !isGoalAboutSchools(message.text, messages[index - 1]?.text))
    .map(message => message?.text || '')
    .join('\n');
  const schoolListRequested = isSchoolListRequest(latestUserText, askedBefore) || SCHOOL_LIST_INTENT.test(userHistoryText);
  if (schoolListRequested) merged.schoolChoice = 'recommendations';
  const advanceRequested = isAdvanceRequest(latestUserText, askedBefore) || schoolListRequested;
  const sourceCoverage = merged.sourceCoverage || profile?.sourceCoverage || {};
  const sourceTextExists = isKnown(profileSources?.fileText || cvExtraction)
    || isKnown(profileSources?.pastedText)
    || isKnown(profileSources?.additionalText || extraText)
    || sourceCoverage.uploadedFileText === true
    || sourceCoverage.pastedText === true
    || sourceCoverage.additionalText === true
    // The CV itself is only sent on the turn it is uploaded.
    || messages.some(message => isCvText(message?.text))
    || profile?.candidateFacts?.hasStrongProfileBaseline === true;
  const strongProfileBaseline = hasStrongProfileBaseline({ sourceTextExists, usefulEvidenceCount });
  const explicitProgramType = merged.degree || merged.programType || merged.program;
  const isUndergrad = isUndergraduateProfile(merged, merged.selectedCandidateType);
  const programTypeKnown = isUndergrad || (isKnown(explicitProgramType)
    && !/^(?:graduate|master'?s?)$/i.test(String(explicitProgramType).trim()));
  const undergradMaturity = isUndergrad ? undergradBaseline(merged) : null;
  applyExclusionChanges(merged, profile, messages);
  const targetGeographyKnown = isKnown(merged.targetCountries || merged.countries || merged.destination);
  const namedSchoolRequestWithoutNames = merged.schoolChoice === 'specific' && merged.targetSchools.length === 0;
  // Doctoral candidates get research-shaped follow-ups instead of the generic
  // MBA geography/goal pair: anything the CV already evidences (field, thesis,
  // publications) drops out here, so only genuinely missing research KPIs are
  // ever asked — and one at a time (see nextQuestionFields slice below).
  const isDoctoral = merged.selectedCandidateType === 'Postgraduate / Doctoral';
  // Someone exploring a direction has no programme questions to answer.
  const exploring = merged.selectedCandidateType === 'Personal Development';
  const criticalMissingFields = isUndergrad ? undergradMaturity.missing : exploring ? [] : isDoctoral ? [
    !isKnown(fieldValue(merged, 'researchField')) ? 'researchField' : null,
    !isKnown(fieldValue(merged, 'researchDirection')) ? 'researchDirection' : null,
    !isKnown(fieldValue(merged, 'postPhdGoal')) ? 'postPhdGoal' : null,
    !targetGeographyKnown ? 'targetGeography' : null,
    // The school path is asked by the finished analysis, as for the others.
    namedSchoolRequestWithoutNames ? 'targetSchools' : null,
  ].filter(Boolean) : [
    !isKnown(fieldValue(merged, 'postMbaGoal')) ? 'postMbaGoal' : null,
    !targetGeographyKnown ? 'targetGeography' : null,
    // Asked in the first visit only, so no one already under way gets it.
    merged.firstVisit === true && merged.selectedCandidateType === 'MBA' && !isKnown(merged.applicationRound) ? 'applicationRound' : null,
    // Not asked here: the finished analysis ends with the school-path question.
    namedSchoolRequestWithoutNames ? 'targetSchools' : null,
  ].filter(Boolean);
  // A list asked for before a new file does not stop the questions about it.
  const listSinceFile = isSchoolListRequest(latestUserText, askedBefore)
    || saidSince.slice(1).some((message, index) => fromCandidate(message) && !isGoalAboutSchools(message.text, saidSince[index]?.text) && SCHOOL_LIST_INTENT.test(String(message.text || '').slice(0, MAX_REQUEST_CHARS)));
  const nextQuestionFields = [...(listSinceFile ? [] : gaps), ...criticalMissingFields.filter(field => !rememberedAsked.includes(field))].slice(0, 1);
  const checklistExhausted = (missingFields.length > 0 && unaskedMissing.length === 0)
    || (criticalMissingFields.length > 0 && nextQuestionFields.length === 0);

  merged.profileCompleteness = {
    missingFields,
    askedFields: rememberedAsked,
    knownFields,
    confirmedAbsentFields,
    criticalMissingFields,
    hasStrongProfileBaseline: strongProfileBaseline,
    evidenceCount,
    usefulEvidenceCount,
    programTypeKnown,
    confidence,
    status: missingFields.length ? 'incomplete' : 'complete',
  };
  // A candidate can explicitly move on with a partial profile. Unknown fields
  // remain incomplete and become tasks/weaknesses; they must not trap the chat.
  merged.advanceRequested = advanceRequested;
  merged.schoolListRequested = schoolListRequested;
  merged.hasStrongProfileBaseline = strongProfileBaseline;
  merged.programTypeKnown = programTypeKnown;
  // Someone exploring a direction is never set a geography task.
  merged.targetGeographyKnown = targetGeographyKnown || exploring;
  const standardReady = missingFields.length === 0 && confidence >= 0.75;
  merged.readyForScoring = isUndergrad
    ? undergradMaturity.ready
    : merged.selectedCandidateType === 'MBA'
    ? (standardReady
      || (strongProfileBaseline && evidenceCount >= 3)
      || (advanceRequested && evidenceCount >= 2)
      || (checklistExhausted && evidenceCount >= 2))
    : standardReady || ((advanceRequested || checklistExhausted) && evidenceCount >= 2);
  // The first visit ends with a result once its questions have been asked.
  if ((merged.firstVisit === true || gapsOn) && !isUndergrad && !nextQuestionFields.length && (evidenceCount >= 1 || (isDoctoral && sourceTextExists))) merged.readyForScoring = true;
  // A graduate who asks for schools gets the list once what is asked has been
  // answered or skipped. What is still unknown makes it provisional; it never
  // drops it.
  if (!isUndergrad && schoolListRequested && (Object.keys(merged.scores).length
    || (!nextQuestionFields.length && (merged.firstVisit === true || (isDoctoral && sourceTextExists))))) merged.readyForScoring = true;
  const recommendationPathKnown = merged.schoolChoice === 'recommendations'
    || schoolListRequested
    || (targetGeographyKnown && merged.schoolChoice !== 'specific');
  const specificPathReady = merged.schoolChoice === 'specific' && merged.targetSchools.length > 0;
  merged.readyForPrograms = isUndergrad
    ? undergradReadyForExploratoryPrograms(merged)
    : merged.readyForScoring && programTypeKnown && (recommendationPathKnown || specificPathReady);
  merged.needsMatchingFollowUp = (strongProfileBaseline || (gapsOn && fileAt >= 0))
    && nextQuestionFields.length > 0
    && (gapsOn && fileAt >= 0 ? !listSinceFile && !isAdvanceRequest(latestUserText, askedBefore) : !advanceRequested && !schoolListRequested);
  merged.nextMissingFields = unaskedMissing;
  merged.nextQuestionFields = nextQuestionFields;
  return merged;
}

export function buildComplementaryQuestion(candidateFacts) {
  if (!candidateFacts?.needsMatchingFollowUp && (candidateFacts?.schoolListRequested || candidateFacts?.advanceRequested)) return '';
  // The goal after a PhD is the same question as the goal after any program.
  const fields = (candidateFacts?.nextQuestionFields || []).slice(0, 1).map(field => (field === 'postPhdGoal' ? 'postMbaGoal' : field));
  if (!fields.length) return '';
  if (INTAKE_QUESTIONS[fields[0]]) {
    const type = candidateFacts.selectedCandidateType;
    return intakeText(fields[0], { category: candidateFacts.category || type, degree: candidateFacts.degree || candidateFacts.programType || (type === 'MBA' ? 'MBA' : '') });
  }
  const prompts = {
    targetSchools: 'Which schools do you have in mind? Name them, or say “recommend my portfolio.”',
  };
  return prompts[fields[0]] || QUESTION_LABELS[fields[0]] || fields[0];
}

export function candidateFactsPrompt(candidateFacts) {
  const compact = {
    selectedCandidateType: candidateFacts.selectedCandidateType,
    factualBaseline: Object.fromEntries(Object.entries(candidateFacts)
      .filter(([key, value]) => !['scores', 'sources', 'roles', 'nextMissingFields'].includes(key) && isKnown(value))),
    sources: candidateFacts.sources,
    profileCompleteness: candidateFacts.profileCompleteness,
    readyForScoring: candidateFacts.readyForScoring,
    readyForPrograms: candidateFacts.readyForPrograms,
    advanceRequested: candidateFacts.advanceRequested,
    hasStrongProfileBaseline: candidateFacts.hasStrongProfileBaseline,
    needsMatchingFollowUp: candidateFacts.needsMatchingFollowUp,
    nextQuestionFields: candidateFacts.nextQuestionFields,
  };
  return [
    'TRUSTED CANDIDATE FACTS (authoritative):',
    JSON.stringify(compact),
    ...(candidateFacts.excludedCountries?.length
      ? [`EXCLUDED COUNTRIES (an exclusion, not a target): ${candidateFacts.excludedCountries.join(', ')}. Recommend schools anywhere else and include none with a campus only there. Give every school a location with its country.`]
      : []),
    'Use this same object for advising, scoring, and program generation.',
    'The uploaded file, pasted text, and additional text are one baseline. If any source is not English, translate its full meaning to English before extracting, checking completeness, scoring, or matching.',
    'Never ask for a knownFields item. After a source-backed profile, ask only the one matching-critical question in nextQuestionFields. Never bundle questions.',
    'Postgraduate / Doctoral candidates instead get ONE research question per turn: nextQuestionFields carries exactly one missing research KPI at a time (field, interests, post-PhD goal, then geography/school path). Ask only that question, never re-ask anything the CV already answered, and stop as soon as nextQuestionFields is empty.',
    'Unknown evidence is incomplete, never weak or zero. Only confirmedAbsentFields may receive a low score.',
    'When readyForScoring is true and needsMatchingFollowUp is false, emit PROFILE, SCORES, STRENGTHS, WEAKNESSES, and TASKS now. Unknown optional evidence becomes a gap/task, never another blocking question.',
    'When readyForPrograms is true and the candidate asks for schools, emit PROGRAMS immediately with at least 10 programs. Missing geography defaults to a global top-fit portfolio and becomes a TASK.',
  ].join('\n');
}

export function stripStructuredBlocks(raw, tags = []) {
  return tags.reduce((value, tag) => value.replace(new RegExp(`<${tag}>[\\s\\S]*?<\\/${tag}>`, 'gi'), ''), String(raw || '')).trim();
}
