import test from 'node:test';
import assert from 'node:assert/strict';
import { followChoice } from '../planner.js';
import { nextStep } from '../next-step.js';
import { storyQuestions, storyState } from '../story.js';
import { bubbleNames, peopleChange, schoolBubbles, schoolProgress, sentChange } from '../school-progress.js';
import { answerNote, essayNotes, markPieces, undoNote, withDone } from '../essay-notes.js';
import { schoolDates, withPlanner } from '../planner.js';

const NOW = new Date(2026, 11, 29, 12).getTime();
const review = { school: 'A', specificFeedback: [{ line: 'I want an MBA', issue: 'Why this school?', suggestion: 'Say why.' }], done: {} };

test('a school starts empty and fills only with saved work', () => {
  assert.equal(schoolProgress('A', {}, NOW).share, 0);
  const half = schoolProgress('A', { cvText: 'cv', essays: { A: { text: 'I want an MBA.' } } }, NOW);
  assert.equal(half.share, 0.3);
  assert.equal(half.next, 'story');
  assert.equal(schoolProgress('B', { essays: { A: { text: 'words' } } }, NOW).parts[2].note, 'Not started');
});

test('an essay counts as done only once its notes are dealt with', () => {
  const saved = { essays: { A: { text: 'I want an MBA.' } }, essayReviews: { A: review } };
  assert.equal(schoolProgress('A', saved, NOW).parts[2].note, '1 note to look at');
  const kept = { ...saved, essayReviews: { A: withDone(review, 0, { kind: 'kept' }) } };
  assert.equal(schoolProgress('A', kept, NOW).parts[2].done, true);
});

test('the draft open in the editor is the one that counts', () => {
  assert.equal(schoolProgress('A', { essaySchool: 'A', essayText: '', essays: { A: { text: 'old' } } }, NOW).parts[2].note, 'Not started');
});

test('ticks are kept beside the dates and can be taken back', () => {
  let planner = withPlanner({ 'date:A': '2027-01-08' }, { ...sentChange('A', true, NOW), ...peopleChange('A', true, NOW) });
  assert.deepEqual(schoolDates(planner), { A: '2027-01-08' });
  assert.equal(schoolProgress('A', { planner }, NOW).share, 1);
  assert.equal(schoolProgress('A', { planner }, NOW).sent, '2026-12-29');
  planner = withPlanner(planner, sentChange('A', false));
  assert.equal(schoolProgress('A', { planner }, NOW).sent, '');
  assert.equal(schoolProgress('A', { planner }, NOW).days, 10);
});

test('the nearest date comes first, colours stay with the school', () => {
  const planner = { 'date:A': '2027-02-01', 'date:B': '2027-01-08', 'date:D': '2026-12-01', 'date:E': '2026-12-30', 'sent:E': '2026-12-20' };
  const list = schoolBubbles(['A', 'B', 'C', 'D', 'E'], { planner }, NOW);
  assert.deepEqual(list.map(item => item.school), ['B', 'A', 'D', 'C', 'E']);
  assert.equal(list[0].colour, 'sky');
});

test('an answer goes in word for word after its sentence and comes out again', () => {
  const draft = 'I want an MBA. I am ready.';
  const [note] = essayNotes(review, draft);
  const result = answerNote(draft, note, '  Their lab & my $& shop.  ');
  assert.equal(result.text, 'I want an MBA. Their lab & my $& shop. I am ready.');
  const done = withDone(review, 0, { kind: 'answered', at: result.at, text: result.added });
  const [after] = essayNotes(done, result.text);
  assert.equal(markPieces(result.text, [after])[1].text, 'Their lab & my $& shop.');
  assert.equal(undoNote(result.text, after), draft);
  assert.equal(undoNote('Something else', after), null);
});

test('an answer to a note about the whole essay becomes the last paragraph', () => {
  const result = answerNote('One.\n', { line: '' }, 'Two.');
  assert.equal(result.text, 'One.\n\nTwo.');
  assert.equal(answerNote('One.', { line: '' }, '   '), null);
  assert.equal(answerNote('', {}, 'Two.').text, 'Two.');
});

test('bubble names are short, and full where short would mislead', () => {
  const names = ['Bayes Business School', 'London Business School', 'Cranfield School of Management', 'University of Oxford Saïd Business School', 'INSEAD MBA', 'University of Edinburgh Business School', 'Yale School of Management', 'Yale Business School', 'University of Leeds'];
  assert.deepEqual(Object.values(bubbleNames(names)), ['Bayes', 'London Business School', 'Cranfield', 'Oxford Saïd', 'INSEAD', 'University of Edinburgh Business School', 'Yale School of Management', 'Yale Business School', 'University of Leeds']);
  assert.deepEqual(bubbleNames(), {});
});

test('an essay note and its answer are no part of the story', () => {
  const profile = { degree: 'MBA' };
  const [first] = storyQuestions(profile);
  const chat = [{ role: 'ai', text: first },
    { role: 'ai', text: 'What would you say there?', sourceMessageId: 'note-5-0-1' },
    { role: 'user', text: 'Their founders lab lets me test this.', sourceMessageId: 'note-said-2' },
    { role: 'ai', text: 'It is in your essay, in your words.', sourceMessageId: 'note-reply-3' }];
  assert.deepEqual([storyState(chat, profile).answers.size, storyState(chat, profile).open], [0, 0]);
});

test('a sent school gets no reminder and no next step', () => {
  const planner = { 'date:Bayes': '2030-05-20', ...sentChange('Bayes', true) };
  assert.deepEqual(followChoice([], planner, [], ['Bayes'], Date.UTC(2030, 0, 1)), []);
  assert.equal(followChoice([], { 'date:Bayes': '2030-05-20' }, [], ['Bayes'], Date.UTC(2030, 0, 1)).length, 1);
  const saved = { profile: { category: 'Graduate', degree: 'MBA' }, scores: { a: 1 }, programs: [{ name: 'Bayes' }], chosenSchools: ['Bayes'], plan: 'ai', essays: { Bayes: { text: 'Draft.' } }, essayReviews: { Bayes: { specificFeedback: [{ issue: 'Too short' }] } } };
  assert.equal(nextStep(saved).id, 'notes');
  assert.notEqual(nextStep({ ...saved, planner }).id, 'notes');
});
