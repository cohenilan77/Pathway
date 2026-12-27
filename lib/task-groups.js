// The open work by subject: profile gaps and saved tasks about the same thing
// are one task, with a short name and the saved wording kept as its details.
const SHORT = 44;

// First match wins, so the order matters.
const SUBJECTS = [
  ['recommenders', /recommend(er|ation)|referee|reference letter/i, 'Confirm your recommenders'],
  ['testScore', /\b(gmat|gre|lsat|toefl|ielts|sat)\b|standardi[sz]ed test|test (score|plan|date)/i, 'Plan your test'],
  ['cv', /\bcv\b|resume|résumé/i, 'Work on your CV'],
  ['interview', /interview/i, 'Practise an interview'],
  ['narrative', /why (this|an?|the) (degree|mba|program)|narrative|\bstory\b/i, 'Write your story'],
  ['goalClarity', /\bgoals?\b|target role/i, 'Make your goal clear'],
  ['leadership', /leadership/i, 'Add a leadership example'],
  ['achievementsImpact', /achievement|measurable|\bresults?\b|\bimpact\b/i, 'Add a result'],
  ['professional', /work (history|experience)/i, 'Add your work history'],
  ['academic', /transcript|\bgrades?\b|\bgpa\b/i, 'Add your studies'],
];
export const GAP_TASKS = {
  testScore: 'Add your test score', academic: 'Add your studies', professional: 'Add your work history', goalClarity: 'Add your goal',
  narrative: 'Add why this degree', achievementsImpact: 'Add a result', leadership: 'Add a leadership example', recommenders: 'Add your recommenders',
};

export const subjectOf = text => SUBJECTS.find(([, pattern]) => pattern.test(String(text || '')))?.[0] || null;

// A long sentence with no known subject is cut at its first clause.
function shorten(text) {
  const clause = text.split(/[.;:(]|,| — | - | and | so that | before | to make /)[0].trim();
  if (clause.length <= SHORT) return clause;
  const words = [];
  for (const word of clause.split(' ')) {
    if ([...words, word].join(' ').length > SHORT) break;
    words.push(word);
  }
  while (words.length > 2 && /^(and|or|the|a|an|to|of|for|with|your|their|that|can|in|on)$/i.test(words.at(-1))) words.pop();
  return words.join(' ');
}

export function savedSteps({ tasks, completedTasks, undergrad } = {}) {
  const engine = (undergrad?.tasks || []).filter(item => item?.title && item.owner !== 'consultant' && item.visibility !== 'consultant')
    .map(item => ({ source: 'engine', ref: item.id, title: item.title, done: ['done', 'completed'].includes(item.status) }));
  const written = (Array.isArray(tasks) ? tasks : []).map(item => String(item?.text || item?.title || item).trim()).filter(Boolean)
    .map(title => ({ source: 'list', ref: title, title, done: !!completedTasks?.[title] }));
  const seen = new Set();
  return [...engine, ...written].filter(step => !seen.has(step.title.toLowerCase()) && seen.add(step.title.toLowerCase()));
}

export function taskGroups({ gaps = [], steps = [] } = {}) {
  const groups = gaps.map(gap => ({ subject: gap.key, gap, steps: [] }));
  for (const step of steps) {
    const subject = subjectOf(step.title);
    const group = subject && groups.find(item => item.subject === subject);
    if (group) group.steps.push(step);
    else groups.push({ subject, steps: [step] });
  }
  return groups.map(group => {
    const [first] = group.steps;
    const title = group.gap ? GAP_TASKS[group.subject] || `Add ${group.gap.label.toLowerCase()}`
      : group.steps.length === 1 && first.title.length <= SHORT ? first.title
        : SUBJECTS.find(([key]) => key === group.subject)?.[2] || shorten(first.title);
    return {
      ...group,
      title,
      details: group.steps.map(step => step.title).filter(text => text !== title),
      done: group.steps.length ? group.steps.every(step => step.done) : null,
    };
  });
}
