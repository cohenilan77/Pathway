// The advisor's line about the screen beside it: one observation from saved
// data and at most two things to do about it. Plain rules, no AI. With nothing
// true to say there is no hint. Hints are shown, never stored as messages.
import { hoursWords } from './plan.js';
import { profileView, schoolRows, shortNames, visibleSchools } from './platform-view.js';
import { schoolDates } from './planner.js';
import { essayNotes } from './essay-notes.js';
import { isRequestText } from './intake-reading.js';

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
  const rows = schoolRows({ programs: visible.programs, chosen: visible.chosen, essays, dates: schoolDates(planner), profile });
  const short = shortNames(rows.map(row => row.name));
  const open = rows.filter(row => !row.chosen && !row.locked && row.match != null);
  const best = [...open].sort((a, b) => b.match - a.match)[0];
  if (!visible.chosen.length) {
    if (!best) return null;
    const tied = open.filter(row => row.match === best.match).length;
    if (tied > 1) return { text: `${tied} schools match you equally well.`, actions: [] };
    return { text: `${short[best.name]} is the closest match on this list.`, actions: [{ label: `Add ${short[best.name]}`, type: 'confirm', name: best.name }] };
  }
  const chosen = rows.filter(row => row.chosen && row.match != null).sort((a, b) => a.match - b.match)[0];
  // A Reach and a Likely school are not alternatives, so only one level is compared.
  if (best && chosen && best.tierLabel === chosen.tierLabel && best.match >= chosen.match) {
    return {
      text: `${short[best.name]} fits you ${best.match > chosen.match ? 'better than' : 'as well as'} ${short[chosen.name]} and isn’t in your plan.`,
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
  if (note.done?.kind === 'answered') return { ...hint, remove: '', insert: '', detail: 'Added to your draft.', actions: [{ label: 'Undo', type: 'note-undo', index: note.index }] };
  if (note.done) return { ...hint, detail: 'Left as it is.', actions: [] };
  if (note.replacement && note.found) {
    const caution = note.check ? 'Check this is true before you use it.' : 'Only accept what is true.';
    return { ...hint, caution, actions: [{ label: note.check ? 'I checked, use it' : 'Accept', type: 'note-accept', index: note.index }, { label: 'Keep it', type: 'note-keep', index: note.index }] };
  }
  if (note.ask) hint.detail = [hint.detail, note.ask].filter(Boolean).join(' ');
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

// An over-full day comes first, with the one move that fixes it.
export function planHint({ plan, move, dayName, step }) {
  const day = plan.over[0];
  if (day != null) {
    const text = `${day === 0 ? 'Today' : dayName(day)} needs ${hoursWords(plan.loads[day])}, more than your ${hoursWords(plan.limit)}.`;
    if (!move) return { text, detail: 'Nothing can move without missing a date. Shorten a task, or raise your hours.', actions: [] };
    const row = plan.rows.find(item => item.key === move.task.row);
    return {
      text,
      detail: `Moving “${move.task.title}”${move.task.school ? ` for ${row.label}` : ''} to ${dayName(move.start)} fixes that day.`,
      actions: [{ label: 'Move it', type: 'move', task: move.task, start: move.start }],
    };
  }
  // The line names the same next step as the rest of the product. A draft is
  // only suggested when writing is that step.
  if (step && step.id !== 'essays') return { text: `Next: ${step.title}.`, detail: step.why, actions: [{ label: step.actionLabel, type: 'next' }] };
  const soon = plan.rows.filter(row => row.due != null && row.due >= 0).sort((a, b) => a.due - b.due)[0];
  const essay = soon && plan.tasks.find(task => task.id === `essay:${soon.key}` && task.title === 'Write essay' && !task.done);
  if (essay) {
    return { text: `${soon.label} is due ${soon.due === 0 ? 'today' : `in ${soon.due} day${soon.due === 1 ? '' : 's'}`} and has no essay draft.`, actions: [{ label: 'Start it', type: 'essay', name: soon.key }] };
  }
  const undated = plan.rows.find(row => row.key && !row.date);
  if (undated) return { text: `No date saved for ${undated.label} yet.`, actions: [{ label: 'Add date', type: 'date', name: undated.key }] };
  return null;
}

// The advisor's earlier words without a question the saved data has answered,
// so it does not read as still waiting.
export function withoutAnswered(text, state) {
  const sentences = String(text || '').match(/[^.!?\n]+[.!?]*\s*|[.!?\n]+\s*/g) || [];
  return sentences.filter(sentence => !(sentence.includes('?') && answeredBySaved(sentence, state))).join('').trim();
}

// The same words the result card uses for why each of these matters.
const KNOWN_ANSWERS = [
  [/\b(?:gmat|gre|test scores?)\b/i, 'A test score shows you can handle the coursework.'],
  [/\b(?:gpa|grades)\b/i, 'Grades show you can handle the coursework.'],
  [/\bleadership\b/i, 'Schools look for people who can lead others.'],
  [/\b(?:recommenders?|recommendation)\b/i, 'A recommender is someone else who can back up your application.'],
];

// A question after the free analysis is not passed off as answered: say what
// answers it, then the one next step.
export function afterFreeReply(message, nextStep) {
  if (!isRequestText(message)) return nextStep;
  const known = KNOWN_ANSWERS.find(([topic]) => topic.test(message))?.[1];
  return `${known ? `${known} ` : ''}Questions after the free analysis are part of the AI plan. ${nextStep}`;
}
