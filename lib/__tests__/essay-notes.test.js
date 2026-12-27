import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptNote, essayNotes, markPieces, undoNote, withDone } from '../essay-notes.js';
import { parseEssayReview } from '../essay-review.js';

const draft = 'I led a team. We shipped it. I learned a lot.';
const review = { specificFeedback: [
  { line: 'We shipped it.', issue: 'No outcome', suggestion: 'Say what changed', replacement: 'We cut failed payouts by half.' },
  { line: 'we shipped it', issue: 'Case differs', suggestion: '' },
  { line: 'I learned a lot.', issue: 'Vague', suggestion: 'Name one thing' },
] };

test('a passage is marked only where the quote matches exactly', () => {
  const notes = essayNotes(review, draft);
  assert.deepEqual(notes.map(note => note.at), [14, null, 29]);
  assert.deepEqual(markPieces(draft, notes).map(piece => piece.index ?? null), [null, 0, null, 2]);
});

test('accepting changes only that passage and can be undone', () => {
  const [note] = essayNotes(review, draft);
  const { text, at } = acceptNote(draft, note);
  assert.equal(text, 'I led a team. We cut failed payouts by half. I learned a lot.');
  const after = essayNotes(withDone(review, 0, { kind: 'accepted', at }), `New first line. ${text}`);
  assert.equal(undoNote(`New first line. ${text}`, after[0]), `New first line. ${draft}`);
});

test('text edited since the review is never touched', () => {
  const [note] = essayNotes(review, draft);
  assert.equal(acceptNote('I led a team. We shipped it late.', note), null);
  const done = { ...note, done: { kind: 'accepted', at: 14 } };
  assert.equal(undoNote('I led a team. We cut payouts.', done), null);
});

test('a note without new text cannot be accepted', () => {
  assert.equal(acceptNote(draft, essayNotes(review, draft)[2]), null);
});

test('the review parser keeps new text only when it is given', () => {
  const parsed = parseEssayReview(JSON.stringify({ overallScore: 7, specificFeedback: [
    { line: 'a', issue: 'i', suggestion: 's', replacement: ' b ' },
    { line: 'a', issue: 'i', suggestion: 's', replacement: '' },
    { line: 'a', issue: 'i', suggestion: 's', replacement: 'a' },
    { line: 'a', issue: 'i', suggestion: 's', replacement: { x: 1 } },
  ] }));
  assert.deepEqual(parsed.specificFeedback.map(item => item.replacement), ['b', undefined, undefined, undefined]);
  assert.equal('replacement' in parsed.specificFeedback[1], false);
});
