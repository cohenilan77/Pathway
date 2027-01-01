// What a message says about where and how someone can study, as profile fields.
// Said again later, the newer words win. Used in the browser and on the server.
import { excludedFrom, statedPlaces } from './exclusions.js';
import { isNonAnswer, limitsOnly, markPlaces, readPlaces } from './intake-reading.js';
import { degreeKey } from './degrees.js';
import { budgetText, lengthText, readLimits } from './study-limits.js';

export const LIMIT_FIELDS = ['studyBudget', 'programYears', 'startTerm', 'specialism'];
const isUndergrad = profile => profile?.category === 'Undergraduate';
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const lastAsked = messages => [...(messages || [])].reverse().find(item => item?.role === 'ai' || item?.role === 'assistant')?.text || '';
// "Where did you grow up?" is not about where to study.
const ABOUT_STUDY = /\b(?:countr(?:y|ies)|region|where)\b[^?]{0,60}\b(?:study|apply|universit\w*|college|schools?)\b|\b(?:which|what) countr/i;
const ABOUT_LIFE = /\b(?:live|from|born|grow|grew|work|worked|citizen|passport)\b/i;

// { patch, said, pure }, or null when the message says none of it.
export function statedWishes(message, profile = {}, asked = '') {
  const undergrad = isUndergrad(profile);
  // "I said Europe" says Europe again.
  const text = String(message || '').replace(/^\s*(?:(?:but|no|again|as)[, ]+)*i(?:'ve| have)? (?:already )?(?:said|asked for|told you|wrote)\s+/i, '');
  const { patch, said } = readLimits(text, { undergrad });
  // The same amount said again without "in total" is still the total.
  const before = profile?.studyBudget;
  if (patch.studyBudget && !patch.studyBudget.per && before?.per && before.amount === patch.studyBudget.amount && before.currency === patch.studyBudget.currency) {
    said[said.indexOf(budgetText(patch.studyBudget))] = budgetText(before);
    patch.studyBudget = before;
  }
  const found = { ...patch };
  const words = [...said];
  const places = /[?？؟]/.test(text) ? null : readPlaces(text);
  // Places on their own count when several are named, or when that was asked.
  const placed = places?.clear && !excludedFrom(profile)?.some(place => places.places.includes(place))
    && (said.length || (isNonAnswer(text) && !ABOUT_LIFE.test(asked) && (places.places.length > 1 || ABOUT_STUDY.test(asked))));
  // "In the US I can pay $25,000" is about one of the places, not a choice of it.
  const saved = statedPlaces(profile);
  const oneOf = placed && !ABOUT_STUDY.test(asked) && places.places.length < saved.length && places.places.every(place => saved.includes(place))
    && !/\b(?:only|just)\s+(?:in\s+)?(?:the\s+)?§/i.test(markPlaces(text).text);
  if (placed && !oneOf) {
    if (undergrad) found.countries = places.places;
    else if (said.length || ABOUT_STUDY.test(asked)) Object.assign(found, { targetCountries: places.places, destination: places.places.join(', ') });
    if (found.countries || found.targetCountries) words.unshift(...places.places);
  }
  return words.length ? { patch: found, said: words, pure: limitsOnly(text) || (!said.length && !!placed) } : null;
}

// Whether the places in it differ from the ones a list was made for.
export const movesPlaces = (wishes, profile) => {
  const next = wishes?.patch.countries || wishes?.patch.targetCountries;
  return !!next && !same([...next].sort(), [...statedPlaces(profile)].sort());
};

// A full-time MBA and a first degree are matched against the checked data.
export const fromCatalog = profile => isUndergrad(profile) || degreeKey(profile || {}) === 'mba';
const SORTS = ['studyBudget', 'programYears', 'specialism', 'sizeTier', 'affordabilityPreference'];
// Whether a list made before this no longer answers what was asked for.
export const changesList = (wishes, profile) => movesPlaces(wishes, profile)
  || (fromCatalog(profile) && SORTS.some(key => wishes?.patch[key] !== undefined && !same(wishes.patch[key], profile?.[key])));

export const savedLine = wishes => (wishes?.said.length ? `Saved: ${wishes.said.join(' \u00b7 ')}.` : '');
// Put before a reply that does not say it already.
export const withReadBack = (reply, wishes) => (!wishes?.said.length || !String(reply || '').trim() || /\bSaved: /.test(reply) ? reply : `${savedLine(wishes)} ${reply}`);
export const WRONG = 'Tell me if any of it is wrong.';
// Other degrees have no checked fees or lengths yet, so this is said, not hidden.
export const NOT_CHECKED = 'I do not have checked costs or course lengths yet, so look at each school\u2019s own page.';

// The whole reply when a message says only this and no question is open.
export function wishesReply(wishes, profile, { hasList } = {}) {
  const limits = wishes.said.length > (wishes.patch.countries || wishes.patch.targetCountries || []).length;
  const checked = fromCatalog(profile);
  return [savedLine(wishes), WRONG, hasList && limits && !checked ? 'Your list is not sorted by this yet.' : '',
    hasList && checked && changesList(wishes, profile) ? 'A new list will use this.' : '',
    !checked && (wishes.patch.studyBudget || wishes.patch.programYears) ? NOT_CHECKED : ''].filter(Boolean).join(' ')
    + (hasList && changesList(wishes, profile) ? ' \u2192 Regenerate my school list' : '');
}

// For the AI: limits to keep to, and what it may not invent.
export function wishesForAdvisor(profile = {}) {
  const places = statedPlaces(profile);
  const kept = [places.length && `study in ${places.join(' or ')}`, budgetText(profile.studyBudget), lengthText(profile.programYears),
    profile.startTerm && `start in ${profile.startTerm}`, profile.specialism && `specialism ${profile.specialism}`].filter(Boolean);
  return `${kept.length ? ` WHAT THIS PERSON ASKED FOR: ${kept.join('; ')}. Keep to it, never offer to drop it, and say plainly when a school may not meet it or when you do not know.` : ''} Never state a cost, a fee, a course length or a deadline unless it is in the data given to you: say you do not have it checked and to look at the school's own page.`;
}

