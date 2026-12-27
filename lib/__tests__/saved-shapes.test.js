import test from 'node:test';
import assert from 'node:assert/strict';
import { insightNotes, savedReview, savedView } from '../saved-shapes.js';
import { essayNotes } from '../essay-notes.js';
import { essayHint, planHint, profileHint, schoolsHint } from '../platform-hints.js';
import { nextStep } from '../next-step.js';
import { buildPlan } from '../plan.js';
import { analysisSummary } from '../analysis-summary.js';

test('insights saved as an object, a list or a sentence all read as a list of lines', () => {
  assert.deepEqual(insightNotes({ scoreDetails: {}, deterministicKpiEngine: true }), []);
  assert.deepEqual(insightNotes([{ text: 'One' }, 'Two', null, { other: 1 }]), ['One', 'Two']);
  assert.deepEqual(insightNotes('Three'), ['Three']);
  assert.deepEqual(insightNotes(null), []);
  assert.deepEqual(insightNotes(7), []);
});

test('a saved review always has its lists and numbers', () => {
  for (const stored of [null, undefined, 'text', 3, []]) assert.equal(savedReview(stored), null);
  const review = savedReview({ school: 'A', strengths: 'Clear opening', specificFeedback: { line: 'x' }, scores: null, done: 'no' });
  assert.deepEqual(review.strengths, ['Clear opening']);
  assert.deepEqual(review.weaknesses, []);
  assert.deepEqual(review.specificFeedback, []);
  assert.deepEqual(review.scores, {});
  assert.deepEqual(review.done, {});
  assert.equal(review.overallScore, null);
  // A note keeps its place, so what was done to it still belongs to it.
  const noted = savedReview({ specificFeedback: [null, 'Say more', { line: 5, issue: 'Vague' }], done: { 1: { kind: 'kept' } } });
  assert.equal(noted.specificFeedback.length, 3);
  const notes = essayNotes({ specificFeedback: [null, 'Say more', { issue: 'Vague' }], done: { 1: { kind: 'kept' } } }, 'draft');
  assert.deepEqual(notes.map(note => [note.index, note.issue || note.suggestion]), [[1, 'Say more'], [2, 'Vague']]);
  assert.equal(notes[0].done.kind, 'kept');
});

const odd = {
  chat: [{ role: 'user' }, null, { role: 'ai', text: 5 }],
  profile: { category: 'Graduate', degree: 'MBA', currentRole: 'Analyst' },
  scores: { overall: 60 },
  programs: { name: 'A' },
  chosenSchools: 'Alpha MBA',
  strengths: { text: 'x' },
  weaknesses: 'Testing',
  tasks: { first: 'x' },
  completedTasks: [],
  essays: [null],
  documents: { id: 1 },
  interviews: 'none',
  reminders: {},
  insights: { scoreDetails: {} },
  essayReview: { specificFeedback: 'x' },
  cvText: 42,
};

test('every saved field reads in the shape the screens expect', () => {
  const view = savedView(odd);
  assert.deepEqual(view.chosenSchools, ['Alpha MBA']);
  for (const key of ['strengths', 'weaknesses', 'tasks', 'documents', 'programs']) assert.ok(Array.isArray(view[key]), key);
  for (const key of ['essays', 'completedTasks', 'interviews']) assert.ok(view[key] && !Array.isArray(view[key]) && typeof view[key] === 'object', key);
  assert.equal(view.chat.length, 3);
  assert.ok(view.chat.every(message => typeof message.text === 'string'));
  assert.equal(typeof view.cvText, 'string');
  assert.equal(savedView(odd).chosenSchools, view.chosenSchools);
});

test('fields that are not saved yet stay not saved', () => {
  const view = savedView({ chosenSchools: null, tasks: null, programs: null, strengths: null });
  for (const key of ['chosenSchools', 'tasks', 'programs', 'strengths']) assert.equal(view[key], null, key);
});

test('the rules behind the screens run on any stored shape', () => {
  const view = savedView(odd);
  const step = nextStep(view);
  const plan = buildPlan({ ...view, step });
  planHint({ plan, move: null, dayName: String, hoursText: String, step });
  schoolsHint(view);
  profileHint(view);
  essayHint({ ...view, essaySchool: 'Alpha MBA', essayText: 'draft' });
  analysisSummary({ ...view, scoreDetails: view.insights?.scoreDetails });
});

test('the app’s own wording is left out of the profile the screens read', () => {
  const profile = { whyMBA: 'NEXT FOCUS: ask one question.', postMbaGoal: 'Consulting' };
  assert.deepEqual(savedView({ profile }).profile, { postMbaGoal: 'Consulting' });
});
