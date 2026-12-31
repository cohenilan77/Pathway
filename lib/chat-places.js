// Where a card stands in the conversation: with the message that brought it,
// so whatever is said next always comes after it.
import { isSchoolListRequest } from './candidate-facts.js';
import { PROGRAM_GENERATION_FAILURE_REPLY } from './program-validation.js';

export const TOP = -1; // before the first message
const fromAdvisor = message => message?.role === 'ai';
const ONLY_ON = /^\s*(?:next|continue|proceed|move on)[.!]?\s*$/i;

// The latest message that delivered an analysis, or null.
export function resultPlace(chat = []) {
  const asked = chat.findLastIndex(message => fromAdvisor(message) && String(message.text).includes('Do you want me to recommend'));
  if (asked >= 0) return asked;
  const ready = chat.findLastIndex(message => fromAdvisor(message) && /\bYour analysis is (?:ready|updated)\b/.test(message.text || ''));
  return ready >= 0 ? ready : null;
}

// The latest answer to someone asking for schools, or null.
export function listPlace(chat = []) {
  for (let index = chat.length - 1; index > 0; index -= 1) {
    if (!fromAdvisor(chat[index]) || chat[index - 1].role !== 'user') continue;
    const said = chat[index - 1].text;
    if (!ONLY_ON.test(said || '') && isSchoolListRequest(said, chat[index - 2]?.text) && !String(chat[index].text).includes(PROGRAM_GENERATION_FAILURE_REPLY)) return index;
  }
  return null;
}

// Remembers when a card first showed. `known` is where the conversation says it
// belongs. A card that shows up while the person is here stands at the end of
// what was said by then; one that was saved earlier never lands under newer talk.
export function placeCard(memory, { key, known = null, last, ready = true }) {
  if (!key) return { key: '', at: null, watching: ready && last >= 0 };
  if (key === memory.key) return { ...memory, at: Math.min(memory.live ? Math.max(memory.seen, known ?? TOP) : known ?? memory.seen, last) };
  const live = !!memory.watching || !!memory.key;
  const seen = live ? last : TOP;
  return { key, live, seen, watching: false, at: Math.min(live ? Math.max(seen, known ?? TOP) : known ?? TOP, last) };
}
