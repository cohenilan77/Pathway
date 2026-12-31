// What "New session" says before it deletes everything (lib/clear-session.js).
import { undergradFreeExhausted } from '../../lib/undergrad-free-tier.js';

export const NEW_SESSION = {
  title: 'Are you certain?',
  text: 'This deletes all your history and files. You cannot undo it.',
  stays: 'Messages in Community, Live Chat and other apps stay.',
  used: 'Your free analysis is used. Full advice needs a paid plan.',
  cancel: 'Cancel',
  confirm: 'Delete and start over',
  done: 'Everything is deleted. You are starting fresh.',
  late: 'Not deleted yet. We will keep trying.',
};

export const freeIsUsed = ({ plan, scores, chat, profile }) => plan === 'free'
  && (profile?.category === 'Undergraduate' ? undergradFreeExhausted(chat, profile) : !!scores && Object.keys(scores).length > 0);

// A delete the server has not confirmed yet, kept in this browser per person.
const unfinishedKey = userId => `pathway_clear_${userId}`;
export function readUnfinished(userId) {
  try { return (userId && JSON.parse(localStorage.getItem(unfinishedKey(userId)))) || null; } catch { return null; }
}
export function keepUnfinished(userId, note) {
  if (!userId) return;
  try { if (note) localStorage.setItem(unfinishedKey(userId), JSON.stringify(note)); else localStorage.removeItem(unfinishedKey(userId)); } catch { /* private browsing */ }
}
