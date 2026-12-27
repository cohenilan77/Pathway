// The notes a review leaves on a draft. A note is marked only where its quote
// is in the draft word for word, and only that passage is ever replaced.
import { addsClaim } from './essay-facts.js';
import { savedReview } from './saved-shapes.js';

const overlaps = (marks, at, length) => marks.some(([from, to]) => at < to && at + length > from);

// `sources` is what the candidate wrote elsewhere: CV, story and answers.
export function essayNotes(review, text, sources = []) {
  const draft = String(text || '');
  const marks = [];
  const read = savedReview(review);
  return (read?.specificFeedback || []).map((item, index) => {
    const saved = read.done[index];
    const done = saved && saved.kind !== 'open' ? saved : null;
    let at = null;
    if (!done && item.line) {
      const found = draft.indexOf(item.line);
      if (found >= 0 && !overlaps(marks, found, item.line.length)) {
        at = found;
        marks.push([found, found + item.line.length]);
      }
    }
    const check = !!item.replacement && addsClaim(item.replacement, [draft, sources]);
    return { ...item, index, done, at, check, found: !!item.line && draft.includes(item.line) };
    // An empty entry is not a note.
  }).filter(note => note.line || note.issue || note.suggestion);
}

// The draft with one note's passage replaced, or null when the passage is no
// longer there as it was reviewed.
export function acceptNote(text, note) {
  const at = String(text).indexOf(note?.line || '');
  if (!note?.line || !note.replacement || at < 0) return null;
  return { text: text.slice(0, at) + note.replacement + text.slice(at + note.line.length), at };
}

// The draft as it was before one accepted note, or null when the new passage
// has been edited since.
export function undoNote(text, note) {
  const next = note?.replacement;
  if (!next || note.done?.kind !== 'accepted') return null;
  let at = note.done.at;
  if (text.slice(at, at + next.length) !== next) {
    at = text.indexOf(next);
    if (at < 0 || text.indexOf(next, at + 1) >= 0) return null;
  }
  return text.slice(0, at) + note.line + text.slice(at + next.length);
}

// An undone note is kept as "open" with its time, so the undo also wins over an
// older copy in another tab.
export const withDone = (review, index, done, when = Date.now()) => ({
  ...review,
  done: { ...(review.done || {}), [index]: { ...(done || { kind: 'open' }), when } },
});

// The text cut into plain and marked pieces, in order.
export function markPieces(text, notes) {
  const pieces = [];
  let from = 0;
  for (const note of notes.filter(item => item.at != null).sort((a, b) => a.at - b.at)) {
    if (note.at > from) pieces.push({ text: text.slice(from, note.at) });
    from = note.at + note.line.length;
    pieces.push({ text: text.slice(note.at, from), index: note.index });
  }
  if (from < text.length) pieces.push({ text: text.slice(from) });
  return pieces;
}
