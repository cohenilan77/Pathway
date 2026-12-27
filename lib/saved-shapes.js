// What is saved was written by several versions and by the model, so a field
// may not have the shape a screen expects. Screens read it through here. Only
// the copy that is shown is changed; what is stored stays as it is.
import { withoutAppText } from './app-text.js';

const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const string = value => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');
const line = item => string(item) || string(item?.text) || string(item?.title) || string(item?.name);

// The same input gives the same copy, so a screen does not see a change on
// every render. A field that is not saved stays as it was.
const once = (read) => {
  const seen = new WeakMap();
  return (value) => {
    if (value === null || value === undefined) return value;
    if (typeof value !== 'object') return read(value);
    if (!seen.has(value)) seen.set(value, read(value));
    return seen.get(value);
  };
};

const texts = once(value => (Array.isArray(value) ? value : [value]).map(line).filter(text => text.trim()));
const record = once(value => (isRecord(value) ? value : {}));
const records = once(value => (Array.isArray(value) ? value.filter(isRecord) : []));

export const insightItems = insights => (Array.isArray(insights) ? insights : typeof insights === 'string' ? [insights] : [])
  .map(item => ({ type: item?.type, text: line(item) })).filter(item => item.text.trim());
export const insightNotes = insights => insightItems(insights).map(item => item.text);

const review = once((value) => {
  if (!isRecord(value)) return null;
  const score = number => (Number.isFinite(number) ? number : null);
  return {
    ...value,
    school: string(value.school),
    verdict: string(value.verdict),
    overallScore: score(value.overallScore),
    scores: Object.fromEntries(Object.entries(record(value.scores) || {}).filter(([, number]) => Number.isFinite(number))),
    strengths: texts(value.strengths) || [],
    weaknesses: texts(value.weaknesses) || [],
    // Each note keeps its place: what was done to it is saved by position.
    specificFeedback: (Array.isArray(value.specificFeedback) ? value.specificFeedback : []).map((item) => {
      if (!isRecord(item)) return { line: '', issue: '', suggestion: string(item) };
      return { ...item, line: string(item.line), issue: string(item.issue), suggestion: string(item.suggestion), replacement: string(item.replacement) };
    }),
    done: record(value.done) || {},
  };
});

export const savedReview = value => review(value) || null;

const chat = once(value => (Array.isArray(value) ? value : []).map(message => (isRecord(message) && typeof message.text === 'string'
  ? message : { ...(isRecord(message) ? message : {}), text: string(message?.text) })));

const essays = once(value => Object.fromEntries(Object.entries(isRecord(value) ? value : {}).filter(([, essay]) => isRecord(essay))
  .map(([school, essay]) => [school, { ...essay, text: string(essay.text), question: string(essay.question) }])));

const documents = once(value => (records(value) || []).map(doc => ({ ...doc, name: string(doc.name), text: string(doc.text) })));

const interviews = once(value => Object.fromEntries(Object.entries(isRecord(value) ? value : {}).filter(([, result]) => isRecord(result))
  .map(([school, result]) => [school, { ...result, nextSteps: texts(result.nextSteps) || [] }])));

const FIELDS = {
  chat, essays, documents, interviews,
  chosenSchools: texts, strengths: texts, weaknesses: texts, tasks: texts,
  programs: records, completedTasks: record, essayReview: savedReview,
  cvText: string, essayText: string, essaySchool: string, essayQuestion: string,
};

const views = new WeakMap();

export function savedView(state) {
  if (!state) return state;
  if (!views.has(state)) {
    const view = { ...state };
    for (const [key, read] of Object.entries(FIELDS)) if (state[key] !== undefined && state[key] !== null) view[key] = read(state[key]);
    // An answer that is the app's own wording is not shown as the candidate's.
    if (view.profile) view.profile = withoutAppText(view.profile);
    views.set(state, view);
  }
  return views.get(state);
}
