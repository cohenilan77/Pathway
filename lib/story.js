// Which parts of the application story the chat has already answered, so that
// nothing is asked for twice.
import { NARRATIVE_QUESTIONS, PHD_RESEARCH_QUESTIONS } from './selection-continuity.js';
import { isAskingSomething, isCvText, isSchoolListRequest } from './candidate-facts.js';

// The words that open the first task, in place of the first question.
export const FIRST_TASK = 'Start here:';

const COMMAND = /^(?:i confirm these target schools|i['’]?d like to move forward|regenerate\b|show my analysis)/i;
const SKIPPED = /^\s*(?:i(?:['’]?m| am)\s+)?(?:not sure|unsure|skip|i don['’]?t know)\b[^.!]{0,20}[.!]?\s*$/i;

export const storyQuestions = profile => (/doctoral|phd/i.test(`${profile?.category} ${profile?.degree}`) ? PHD_RESEARCH_QUESTIONS : NARRATIVE_QUESTIONS);

export function storyState(chat, profile) {
  const questions = storyQuestions(profile);
  const answers = new Map();
  let open = null;
  let answeredLast = null;
  for (const message of chat || []) {
    // A question about an essay note and its answer are no part of the story.
    if (String(message?.sourceMessageId || '').startsWith('note-')) continue;
    const text = String(message?.text || '').trim();
    if (message?.role === 'ai') {
      const named = text.includes(FIRST_TASK) ? 0 : questions.findIndex(question => text.includes(question));
      if (named >= 0) open = named;
      // A follow-up in other words still moves the story on.
      else if (answeredLast != null && text.includes('?') && answeredLast + 1 < questions.length) open = answeredLast + 1;
      // A follow-up question on the same part leaves it open.
      else if (!text.includes('?')) open = null;
      answeredLast = null;
    } else if (message?.role === 'user' && open != null) {
      if (SKIPPED.test(text)) answers.set(open, '');
      else if (text.length > 12 && !COMMAND.test(text) && !isCvText(text) && !isSchoolListRequest(text) && !isAskingSomething(text)) answers.set(open, text);
      else continue;
      answeredLast = open;
      open = null;
    }
  }
  const next = questions.findIndex((_, index) => !answers.has(index));
  return { answers, open, next: next < 0 ? null : next, complete: next < 0 };
}

const quoted = (answers) => {
  const said = [...answers.values()].filter(Boolean).at(-1);
  if (!said) return '';
  const short = said.length > 160 ? `${said.slice(0, 160).replace(/\s+\S*$/, '')}…` : said;
  return `You told me: “${short}”\n`;
};

// The next part to ask for, after the student's own words. Empty when told.
export function storyAsk(chat, profile) {
  const { answers, next } = storyState(chat, profile);
  return next == null ? '' : `${quoted(answers)}${storyQuestions(profile)[next]}`;
}
