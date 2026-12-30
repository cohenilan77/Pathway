// How far one application is, from what is saved. The bubble's ring and the
// school's list both read it here, so they cannot disagree.
import { essayNotes } from './essay-notes.js';
import { daysUntil } from './platform-view.js';
import { schoolDates } from './planner.js';
import { replyOf } from './school-reply.js';
import { storyState } from './story.js';

const SENT = 'sent:';
const PEOPLE = 'recommenders:';
const has = value => (Array.isArray(value) ? value.length > 0
  : value && typeof value === 'object' ? Object.keys(value).length > 0 : !!String(value ?? '').trim());
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const SCHOOL_COLOURS = ['pink', 'sky', 'lime', 'peach', 'lilac'];

const today = (now) => {
  const day = new Date(now);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
};
// What the candidate ticks themselves. Unticking removes the entry.
export const sentChange = (school, on, now = Date.now()) => ({ [`${SENT}${school}`]: on ? today(now) : null, ...(on ? {} : { [`reply:${school}`]: null }) });
export const peopleChange = (school, on, now = Date.now()) => ({ [`${PEOPLE}${school}`]: on ? today(now) : null });

function essayPart(school, { essays, essayText, essaySchool, essayReviews }) {
  const text = school === (essaySchool || '') ? essayText : essays?.[school]?.text;
  if (!has(text)) return { share: 0, note: 'Not started' };
  const review = essayReviews?.[school];
  if (!review) return { share: 0.5, note: 'Draft written. Feedback is next' };
  const open = essayNotes(review, text).filter(item => !item.done).length;
  return open ? { share: 0.5, note: `${count(open, 'note')} to look at` } : { share: 1, note: 'Every note looked at' };
}

export function schoolProgress(school, saved = {}, now = Date.now()) {
  const { planner, cvText, chat, profile, narrative, narrativeText } = saved;
  const date = schoolDates(planner)[school] || '';
  const sent = String(planner?.[`${SENT}${school}`] || '');
  const people = planner?.[`${PEOPLE}${school}`] || '';
  const essay = essayPart(school, saved);
  const told = has(narrative) || has(narrativeText) || has(profile?.narrativeChoice) || storyState(chat, profile || {}).complete;
  const parts = [
    ...(profile?.category === 'Undergraduate'
      // A score on file says nothing about whether it is enough, so it is only "added".
      ? [{ id: 'test', note: 'Score added', done: saved.undergrad?.testingPlan?.status === 'complete' || [profile.testScore, profile.sat, profile.act, profile.tests, profile.satScore, profile.actScore].some(value => /\d{2}/.test(String(value ?? ''))) }]
      : [{ id: 'cv', done: has(cvText) }, { id: 'story', done: told }]),
    { id: 'essay', done: essay.share === 1, note: essay.note },
    { id: 'people', done: !!people },
    { id: 'sent', done: !!sent, date: sent },
  ];
  const share = sent ? 1 : parts.reduce((sum, part) => sum + (part.id === 'essay' ? essay.share : part.done ? 1 : 0), 0) / parts.length;
  return { school, date, days: daysUntil(date, now), sent, reply: sent ? replyOf(planner, school) : '', parts, share, next: sent ? null : parts.find(part => !part.done)?.id || null };
}

// The short name on a bubble. The full one stays where two would read the
// same, and where the rest is not a name of its own.
const TAIL = /[,\s]+(?:graduate\s+)?(?:business school|school of (?:business|management)(?: (?:and|&) \w+)?)$/i;
const NOT_A_NAME = /^(?:london|the|graduate|national|international|european|university.*|.*\b(?:of|for|and|&))$/i;
export function bubbleNames(names = []) {
  const cut = names.map((name) => {
    const short = String(name).replace(/\s+MBA$/i, '').replace(TAIL, '').trim();
    // "University of Oxford Saïd" is known by its own two words.
    const own = short.replace(/^University of (?=\S+ \S)/i, '');
    return own && !NOT_A_NAME.test(own) ? own : String(name);
  });
  return Object.fromEntries(names.map((name, i) => [name, cut.filter(item => item === cut[i]).length > 1 ? name : cut[i]]));
}

// The nearest date comes first; a school without one, or already sent, after.
export function schoolBubbles(chosen = [], saved = {}, now = Date.now()) {
  const at = item => (item.sent ? 1e6 : item.days == null ? 1e5 : item.days < 0 ? 1e4 : item.days);
  return (chosen || []).map((school, index) => ({ ...schoolProgress(school, saved, now), colour: SCHOOL_COLOURS[index % SCHOOL_COLOURS.length] }))
    .sort((a, b) => at(a) - at(b));
}
