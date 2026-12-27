// The advisor's line about the screen beside it: one observation from saved
// data and at most two things to do about it. Plain rules, no AI. With nothing
// true to say there is no hint. Hints are shown, never stored as messages.
import { profileView, schoolRows, shortNames, visibleSchools } from './platform-view.js';
import { schoolDates } from './planner.js';
import { essayNotes } from './essay-notes.js';

const QUESTIONS = [
  { asks: /recommend a school portfolio|should i recommend schools|should i start it now/i, answered: s => s.chosenSchools?.length > 0 || s.programs?.length > 0 },
  { asks: /which schools do you have in mind/i, answered: s => s.chosenSchools?.length > 0 },
  { asks: /where do you want to study\?/i, answered: s => [s.profile?.targetCountries, s.profile?.destination].flat().some(Boolean) },
  { asks: /what do you want to do right after the program\?/i, answered: s => !!(s.profile?.postMbaGoal || s.profile?.careerGoal) },
];

// A question the saved data already answers is not put to the candidate again.
export function answeredBySaved(text, state) {
  const question = QUESTIONS.find(item => item.asks.test(String(text || '')));
  return !!question && !!question.answered(state);
}

export function schoolsHint({ programs, chosenSchools, essays, profile, planner }) {
  if (!programs?.length) return null;
  const visible = visibleSchools({ programs, chosen: chosenSchools, profile });
  // The screen already says an outdated list is outdated, with the one button.
  if (profile?.listOutdated) return null;
  const rows = schoolRows({ programs: visible.programs, chosen: visible.chosen, essays, dates: schoolDates(planner) });
  const short = shortNames(rows.map(row => row.name));
  const open = rows.filter(row => !row.chosen && !row.locked && row.fit != null);
  const best = open[0];
  if (!visible.chosen.length) {
    if (!best) return null;
    return { text: `${short[best.name]} is the closest fit on this list.`, actions: [{ label: `Add ${short[best.name]}`, type: 'confirm', name: best.name }] };
  }
  const chosen = rows.filter(row => row.chosen && row.fit != null).sort((a, b) => a.fit - b.fit)[0];
  if (best && chosen && best.fit >= chosen.fit) {
    return {
      text: `${short[best.name]} fits you ${best.fit > chosen.fit ? 'better than' : 'as well as'} ${short[chosen.name]} and isn’t in your plan.`,
      actions: [{ label: `Add ${short[best.name]}`, type: 'add-school', name: best.name }],
    };
  }
  const undrafted = rows.find(row => row.chosen && !row.draftWords);
  if (undrafted) return { text: `There is no essay draft for ${short[undrafted.name]} yet.`, actions: [{ label: 'Start it', type: 'essay', name: undrafted.name }] };
  return null;
}

export function profileHint({ profile, scores, cvText, programs }) {
  const { facts, gaps } = profileView({ profile, scores, cvText, programs });
  const gap = gaps[0];
  if (!gap || !facts.length) return null;
  const actions = [{ label: `Add ${gap.label.toLowerCase()}`, type: 'gap', row: gap }];
  if (!cvText) actions.push({ label: 'Add my CV', type: 'cv' });
  return { text: `${gap.label} is still missing.${gap.usedIn ? ' Your school fit reads it.' : ''}`, actions };
}

// A note the candidate opened takes the advisor's place beside the draft.
export function noteHint(note) {
  if (!note) return null;
  const hint = { force: true, text: note.issue || note.suggestion, detail: note.issue ? note.suggestion : '', remove: note.replacement ? note.line : '', insert: note.replacement || '' };
  if (note.done?.kind === 'accepted') return { ...hint, detail: 'Changed in your draft.', actions: [{ label: 'Undo', type: 'note-undo', index: note.index }] };
  if (note.done) return { ...hint, detail: 'Left as it is.', actions: [] };
  if (note.replacement && note.found) {
    return { ...hint, actions: [{ label: 'Accept', type: 'note-accept', index: note.index }, { label: 'Keep it', type: 'note-keep', index: note.index }] };
  }
  const changed = note.replacement ? 'This passage has changed since the review, so it is not replaced.' : '';
  return { ...hint, detail: [hint.detail, changed].filter(Boolean).join(' '), quote: note.line, actions: [{ label: 'Got it', type: 'note-keep', index: note.index }] };
}

export function essayHint({ essaySchool, essayText, essayReview, chosenSchools, note }) {
  if (note) return noteHint(note);
  const review = essayReview && (essayReview.school || '') === (essaySchool || '') ? essayReview : null;
  if (!String(essayText || '').trim()) {
    return essaySchool && chosenSchools?.includes(essaySchool)
      ? { text: `There is no draft for ${essaySchool} yet.`, actions: [{ label: 'Start writing', type: 'write' }] }
      : null;
  }
  if (!review) return { text: 'This draft has not had feedback yet.', actions: [{ label: 'Get feedback', type: 'review' }] };
  const notes = essayNotes(review, essayText);
  const open = notes.filter(item => !item.done);
  if (open.length) return { text: `${open.length} note${open.length === 1 ? '' : 's'} to look at.`, actions: [{ label: 'Show me the first one', type: 'note-show', index: open[0].index }] };
  return notes.length ? { text: 'You have been through every note.', actions: [] } : null;
}
