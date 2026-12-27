// "What I notice": two or three sentences from the AI under the computed
// result. They are shown only if they pass the checks here; otherwise the card
// stands without them.
import { addsFact } from './essay-facts.js';

export const NOTICE_SYSTEM = `You are an admissions advisor. Write "What I notice" for this candidate: two or three short sentences, addressed to them as "you".
Say what a school would make of their background, the biggest gap for their stated goal, and why the next step matters.
Use only what is in their CV and answers. Quote at least one real detail from the CV in double quotes, copied exactly.
No odds, chances or predictions. No school names. No facts, numbers or names that are not in the material.
Return only the sentences, with no heading, list or question.`;

const ODDS = /\b(?:chances?|odds|likely|unlikely|probabl\w*|guarantee\w*|will (?:get in|be admitted)|acceptance rate)\b/i;
const flat = value => String(value || '').toLowerCase().replace(/[“”]/g, '"').replace(/[’]/g, "'").replace(/\s+/g, ' ');
// Ordinary capitalised words an advisor writes that no CV needs to hold.
const PLAIN_NAMES = ['mba', 'gmat', 'gre', 'phd', 'cv', 'schools', 'admissions'];

export function checkNotice(text, sources = []) {
  const notice = String(text || '').trim().replace(/^["“]|["”]$/g, '').trim();
  if (!notice || notice.length > 600 || /[<>?→]|^\s*[-*#]/m.test(notice)) return '';
  if (notice.split(/(?<=[.!])\s+/).length > 4 || !/[.!"”]$/.test(notice)) return '';
  if (ODDS.test(notice)) return '';
  if (addsFact(notice, [...sources, ...PLAIN_NAMES])) return '';
  const material = flat(JSON.stringify(sources)).replace(/\\n/g, ' ');
  const quoted = [...flat(notice).matchAll(/"([^"]{3,})"/g)].map(match => match[1].replace(/[.,;]$/, ''));
  if (!quoted.length || quoted.some(words => !material.includes(words))) return '';
  return notice;
}
