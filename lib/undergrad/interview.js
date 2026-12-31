// A school student's practice interview: the app asks six questions one at a
// time, then one model call reads all the answers and scores them.
import { isCvText } from '../candidate-facts.js';
import { InterviewAgent } from '../agents/sub/InterviewAgent.js';
import { looksLikeUndergradSchoolListRequest } from './school-list-intent.js';

export const INTERVIEW_QUESTIONS = [
  'How would you describe yourself to someone you just met?',
  'What do you want to study, and why?',
  'Why do you want to go to this school?',
  'Which activity matters most to you, and what did you do in it?',
  'What was hard for you, and what did you learn from it?',
  'What will you bring to the other students?',
];
const SKIP = 'Skip';
const STOP = 'Stop the interview';
const NEXT = 'What should I do next?';
const START = /^I[\u2019']d like to do my mock interview(?: for (.+?))?[.!]*$/i;

const isAdvisor = entry => entry?.role === 'ai' || entry?.role === 'assistant';
const said = entry => String(entry?.text ?? entry?.content ?? '').trim();
const askedIn = text => INTERVIEW_QUESTIONS.findIndex(question => text.includes(question));
const ask = index => `Question ${index + 1} of ${INTERVIEW_QUESTIONS.length}. ${INTERVIEW_QUESTIONS[index]} → ${SKIP} | ${STOP}`;
const skipped = text => /^(?:skip|pass|i don[\u2019']?t know|no idea|not sure)[.!]*$/i.test(text);
// A question or a request to the advisor is not an answer.
const leaves = text => /\?$/.test(text) || isCvText(text) || looksLikeUndergradSchoolListRequest(text)
  || /^(?:show|find|recommend|review|correct this|help me|give me)\b/i.test(text);

// Null when this message is not part of an interview.
export async function interviewTurn(message, history = [], { chosenSchools = [], language } = {}, agent = () => new InterviewAgent()) {
  const text = String(message || '').trim();
  const turn = (reply, extra = {}) => ({ agent: 'InterviewAgent', message: reply, statePatch: {}, usage: null, model: '', ...extra });
  if (START.test(text)) return turn(ask(0));

  const entries = Array.isArray(history) ? history : [];
  const before = entries.at(-1)?.role === 'user' && said(entries.at(-1)) === text ? entries.slice(0, -1) : entries;
  const lastAt = before.findLastIndex(isAdvisor);
  const index = lastAt < 0 ? -1 : askedIn(said(before[lastAt]));
  if (index < 0 || !text) return null;
  if (/^stop\b/i.test(text)) return turn(`The interview is stopped. Nothing was scored. → ${NEXT}`);
  if (leaves(text)) return null;
  if (index + 1 < INTERVIEW_QUESTIONS.length) return turn(ask(index + 1));

  const startAt = before.findLastIndex(entry => entry?.role === 'user' && START.test(said(entry)));
  const school = START.exec(said(before[startAt]))?.[1] || chosenSchools[0] || '';
  const answers = new Map();
  let open = -1;
  for (const entry of [...before.slice(startAt + 1), { role: 'user', text }]) {
    if (isAdvisor(entry)) open = askedIn(said(entry));
    else if (open >= 0 && !skipped(said(entry))) answers.set(open, said(entry));
  }
  if (!answers.size) return turn(`You skipped every question, so there is no score. → ${NEXT}`);
  const pairs = INTERVIEW_QUESTIONS.map((question, at) => ({ question, answer: answers.get(at) || '(skipped)' }));
  const { result, usage, model } = await agent().scoreStudent(pairs, school, language);
  return turn(`Score ${result.rating} of 10. ${[result.feedback, ...result.nextSteps].join(' ')} → ${NEXT}`, {
    ...(school ? { statePatch: { interviews: { [school]: { school, ...result } } } } : {}), usage, model,
  });
}
