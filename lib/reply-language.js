// The language the student chose, known to every reply written for them in one
// request. Agents that only sort or save facts are left out: those are kept in
// English, which the app matches on and, for scholarships, shares between people.
import { AsyncLocalStorage } from 'node:async_hooks';
import { LANGUAGES } from '../src/constants.js';

const store = new AsyncLocalStorage();
const NOT_READ = new Set(['MainAgent', 'ProfileAgent', 'DocumentAgent', 'MatchingAgent', 'ScholarshipAgent']);

export const knownLanguage = language => (LANGUAGES.includes(language) ? language : undefined);
export const inLanguage = (language, run) => store.run(knownLanguage(language), run);

export function languageNote(language = store.getStore()) {
  if (!language || language === 'English') return '';
  return `\n\nLANGUAGE: Write everything the student reads, including every option, in ${language}, even where earlier messages are in another language. An option whose exact wording is given to you in these instructions stays in English exactly as given: the app shows it in ${language}. Use "?" as the question mark and 0-9 for numbers. Keep tags, JSON keys, fixed values, names of schools, programs and tests, and everything saved through tools in English. An essay or letter for an application stays in the language it is written in, or in English when it is new.`;
}

export const noteFor = agentName => (NOT_READ.has(agentName) ? '' : languageNote());
