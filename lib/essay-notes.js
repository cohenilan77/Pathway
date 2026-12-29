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
    // An answer the candidate gave in the chat stays marked where it went.
    const added = done?.kind === 'answered' ? String(done.text || '').trim() : '';
    if (added) {
      const found = draft.indexOf(added);
      if (found >= 0 && !overlaps(marks, found, added.length)) {
        at = found;
        marks.push([found, found + added.length]);
      }
    }
    if (!done && item.line) {
      const found = draft.indexOf(item.line);
      if (found >= 0 && !overlaps(marks, found, item.line.length)) {
        at = found;
        marks.push([found, found + item.line.length]);
      }
    }
    const check = !!item.replacement && addsClaim(item.replacement, [draft, sources]);
    return { ...item, index, done, at, length: added ? added.length : item.line?.length || 0, check, found: !!item.line && draft.includes(item.line) };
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

// The candidate's own answer, word for word, after the sentence the note is
// about, or as the last paragraph when that sentence is not there.
export function answerNote(text, note, answer) {
  const said = String(answer || '').trim();
  if (!said) return null;
  const draft = String(text || '');
  const found = note?.line ? draft.indexOf(note.line) : -1;
  if (found < 0) {
    const body = draft.trimEnd();
    const added = `${body ? '\n\n' : ''}${said}`;
    return { text: body + added, at: body.length, added, after: '' };
  }
  const { at, ended } = sentenceEnd(draft, found + note.line.length);
  const added = `${ended ? ' ' : '\n\n'}${said}`;
  return { text: draft.slice(0, at) + added + draft.slice(at), at, added, after: draft.slice(at, at + 12) };
}

// A quote may stop in the middle of a sentence. An answer goes after the whole
// sentence, or after the paragraph when that has no full stop.
const STOP = /(?<!\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|Inc|Ltd|e\.g|i\.e|[A-Z]))[.!?…]+["'”’)]*(?=\s|$)|[。！？]+[”’」）]*/;
function sentenceEnd(draft, from) {
  if (/[.!?…。！？]["'”’)]*$/.test(draft.slice(0, from)) && /^(\s|$)/.test(draft.slice(from))) return { at: from, ended: true };
  const line = draft.slice(from).split('\n')[0];
  const stop = STOP.exec(line);
  return stop ? { at: from + stop.index + stop[0].length, ended: true } : { at: from + line.trimEnd().length, ended: false };
}

// Words that turn the question down. They are never put in an essay.
const DECLINE = /^(?:(?:no|nope|nah|yes|yeah|ok|okay|skip|cancel|stop|pass|later|nothing|thanks|thank you|please|sorry|not now|not sure(?: yet)?|unsure|never ?mind|forget (?:it|this)|leave (?:it|this)(?: as it is| alone| out)?|skip (?:it|this)|for now|i don['’]?t know|i do not know|don['’]?t know|idk|i['’]?m not sure(?: yet)?|i am not sure(?: yet)?|maybe later|sí|si|vale|ahora no|no gracias|gracias|no (?:lo )?sé|no estoy segur[oa]|más tarde|déjalo(?: así)?|cancelar|cancela|nada)(?:[\s,.!…]+|$))+$/i;
export const isDecline = text => DECLINE.test(String(text || '').trim());

// The draft as it was before one accepted or answered note, or null when the
// new passage has been edited since.
export function undoNote(text, note) {
  if (note?.done?.kind === 'answered') {
    const { text: added, at, after } = note.done;
    if (!added) return null;
    let from = at;
    if (text.slice(from, from + added.length) !== added) {
      from = text.indexOf(added);
      if (from < 0 || text.indexOf(added, from + 1) >= 0) return null;
    }
    // More written straight after it is part of the answer now.
    const rest = text.slice(from + added.length);
    if (after !== undefined && !(rest === '' || rest.startsWith('\n') || (after && rest.startsWith(after)))) return null;
    return text.slice(0, from) + rest;
  }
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
    from = note.at + (note.length ?? note.line.length);
    pieces.push({ text: text.slice(note.at, from), index: note.index });
  }
  if (from < text.length) pieces.push({ text: text.slice(from) });
  return pieces;
}
