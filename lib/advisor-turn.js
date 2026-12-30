// How one advisor message is laid out in the one-question-at-a-time chat.

const OPTIONS_PATTERN = /→\s*([\s\S]+)$/;
const OPTIONS_TRAILING_PROMPT = /\s+(?:What should we work on next\??|Inquire about your strategy…?)\s*$/i;

export const PRACTICE = /^I[\u2019']d like to do my mock interview for .{1,120}$/;

export function parseOptions(text) {
  const match = OPTIONS_PATTERN.exec(text || '');
  if (!match) return null;
  const optionText = match[1].replace(OPTIONS_TRAILING_PROMPT, '').trim();
  const options = optionText.split('|').map(o => o.replace(OPTIONS_TRAILING_PROMPT, '').trim()).filter(Boolean);
  if (!options.length) return null;
  // One option is a button only when it is clearly an action after a finished
  // sentence ("... → Build my list"), not an arrow inside prose ("A → B").
  // A practice interview may carry a long school name.
  if (options.length === 1 && !PRACTICE.test(options[0]) && !(options[0].length <= 40 && /^[A-Z][^.\n]*$/.test(options[0]) && /[.!?]\s*$/.test(text.slice(0, match.index)))) return null;
  return { mainText: text.slice(0, match.index).trim(), options };
}

// Splits "context. Question?" so the question can be the largest thing on
// screen. Long or unclear questions stay in the body: never cut the text.
export function splitQuestion(text) {
  const clean = String(text || '').trim();
  const end = clean.lastIndexOf('?');
  if (end < 0) return { lead: clean, question: '', after: '' };
  const before = clean.slice(0, end + 1);
  const breaks = [...before.slice(0, -1).matchAll(/(?:[.!?…:]["')*\]]*\s+|\n+|\p{Extended_Pictographic}\uFE0F?\s+)/gu)];
  const last = breaks[breaks.length - 1];
  const start = last ? last.index + last[0].length : 0;
  const question = before.slice(start).trim();
  if (question.length > 170) return { lead: clean, question: '', after: '' };
  return { lead: before.slice(0, start).trim(), question: question.replace(/\*\*/g, '').replace(/^[-•*]\s+/, ''), after: clean.slice(end + 1).replace(/^\*+/, '').trim() };
}

export function isOpenQuestion(message) {
  return message?.role === 'ai' && (/\?/.test(message.text || '') || !!parseOptions(message.text));
}

// Questions whose answer is one number get a slider. Only clear cases: the
// text field is always there for anything else.
export function numberQuestion(question) {
  const text = String(question || '').toLowerCase();
  if (/hours/.test(text) && /week/.test(text) && /how many|how much/.test(text)) return { min: 1, max: 40, start: 5, unit: 'hours a week', one: 'hour a week' };
  if (/how many (?:people|students|members|kids|children|users)/.test(text)) return { min: 1, max: 100, start: 10, unit: 'people', one: 'person' };
  if (/how many years/.test(text)) return { min: 1, max: 20, start: 3, unit: 'years', one: 'year' };
  return null;
}

// What to show large now, and what belongs to the earlier conversation.
export function focusStart(chat) {
  const last = chat.length - 1;
  if (last < 1) return 0;
  return chat[last].role === 'ai' && chat[last - 1].role === 'user' ? last - 1 : last;
}
