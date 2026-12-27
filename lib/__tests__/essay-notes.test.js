import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptNote, essayNotes, markPieces, undoNote, withDone } from '../essay-notes.js';
import { parseEssayReview } from '../essay-review.js';
import { diffSession, mergeSession } from '../session-merge.js';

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

const saved = { essayReviews: { Wharton: { school: 'Wharton', reviewedAt: 5, ...review } } };
const save = (stored, base, state) => mergeSession(stored, diffSession(base, state));

test('two tabs keep reviews of different schools and each other’s notes', () => {
  const first = { essayReviews: { Wharton: withDone(saved.essayReviews.Wharton, 0, { kind: 'accepted', at: 14 }, 10), Booth: { reviewedAt: 6 } } };
  const second = { essayReviews: { Wharton: withDone(saved.essayReviews.Wharton, 2, { kind: 'kept' }, 11) } };
  const merged = save(save(saved, saved, first), saved, second).essayReviews;
  assert.deepEqual(Object.keys(merged).sort(), ['Booth', 'Wharton']);
  assert.deepEqual(Object.entries(merged.Wharton.done).map(([i, d]) => [i, d.kind]), [['0', 'accepted'], ['2', 'kept']]);
});

test('an undo and a removed review are not brought back', () => {
  const done = { essayReviews: { Wharton: withDone(saved.essayReviews.Wharton, 0, { kind: 'kept' }, 10) } };
  const undone = { essayReviews: { Wharton: withDone(done.essayReviews.Wharton, 0, null, 20) } };
  const other = { essayReviews: { Wharton: withDone(done.essayReviews.Wharton, 2, { kind: 'kept' }, 15) } };
  const merged = save(save(done, done, undone), done, other);
  assert.equal(merged.essayReviews.Wharton.done['0'].kind, 'open');
  assert.equal(essayNotes(merged.essayReviews.Wharton, draft)[0].done, null);
  assert.deepEqual(save(merged, merged, { essayReviews: {} }).essayReviews, {});
});

test('two tabs keep each other’s reminders, and a removed one stays removed', () => {
  const reminder = (id, dueAt = 1) => ({ id, title: id, dueAt });
  const base = { reminders: [reminder('a'), reminder('b')] };
  const first = { reminders: [reminder('b'), reminder('c')] };
  const second = { reminders: [reminder('a'), reminder('b', 9), reminder('d')] };
  const merged = save(save(base, base, first), base, second).reminders;
  assert.deepEqual(merged.map(item => [item.id, item.dueAt]), [['b', 9], ['c', 1], ['d', 1]]);
});

test('a note keeps why it matters when the reviewer says so', () => {
  const read = parseEssayReview(JSON.stringify({ verdict: 'Fine', specificFeedback: [{ line: 'a', issue: 'b', why: 'c', suggestion: 'd' }, { line: 'e', issue: 'f' }] }));
  assert.equal(read.specificFeedback[0].why, 'c');
  assert.equal('why' in read.specificFeedback[1], false);
});
