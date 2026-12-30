// What a school answered, kept in the planner beside its date and its tick.
// The chat, the school's card and the next step all read it here.
import { isSent } from './planner.js';

const REPLY = 'reply:';
export const REPLIES = [
  { id: 'interview', label: 'Interview', shown: 'Interview' },
  { id: 'offer', label: 'Offer', shown: 'Offer' },
  { id: 'waitlist', label: 'Waitlist', shown: 'Waitlist' },
  // What the student taps is plain. What stays on the card is kinder.
  { id: 'rejected', label: 'Rejected', shown: 'Not this time' },
];
const find = id => REPLIES.find(item => item.id === id);
export const replyOf = (planner, school) => find(planner?.[`${REPLY}${school}`])?.id || '';
export const replyShown = id => find(id)?.shown || '';

const today = (now) => {
  const day = new Date(now);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
};
// A school that answered has the application, so it is marked as sent too.
export const replyChange = (planner, school, id, now = Date.now()) => ({
  [`${REPLY}${school}`]: find(id) ? id : null,
  ...(find(id) && !isSent(planner, school) ? { [`sent:${school}`]: today(now) } : {}),
});

export const MORE_COUNTRIES = 'Which country should I search next?';
export const COMPARE_REQUEST = 'compare my offers';

const settled = id => id === 'offer' || id === 'rejected';
// Whose answer it can be: sent and still open first, then any sent, then any chosen.
export function mayReply(chosen, planner) {
  const all = chosen || [];
  const sent = all.filter(school => isSent(planner, school));
  const open = sent.filter(school => !settled(replyOf(planner, school)));
  return open.length ? open : sent.length ? sent : all;
}

const practised = (school, { interviews, chat }) => !!interviews?.[school]
  || (chat || []).some(message => message?.role === 'user' && String(message.text || '').toLowerCase().includes(`mock interview for ${school.toLowerCase()}`));

// An interview is the most urgent thing there is.
export const interviewDue = (chosen, planner, saved) => (chosen || []).find(school => replyOf(planner, school) === 'interview' && !practised(school, saved || {})) || '';

// Once every school has given a final answer: the offers, or none.
export function outcome(chosen, planner) {
  if (!chosen?.length || !chosen.every(school => settled(replyOf(planner, school)))) return null;
  return { offers: chosen.filter(school => replyOf(planner, school) === 'offer') };
}
