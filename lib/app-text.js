// The app's own instructions to the advisor are never facts about a candidate.
// Some were saved as answers; those are ignored when read, not edited.
const OPENINGS = [
  'You are an admissions advisor guiding a student',
  'CURRENT STAGE:',
  'MANDATORY RESPONSE RULES',
  'NEXT FOCUS:',
  'Other dimensions still needing a missing-data question',
  'Ask ONE direct, specific question to fill this gap',
  'Explicitly confirm this with the candidate',
  'PROGRAM LIST RECOVERY:',
  'STAGE GUARDRAIL:',
  'FAST PROFILE CYCLE',
  'DETERMINISTIC KPI ENGINE',
  'Do not finalize or invent a deterministic overall score',
  'Do not ask a generic follow-up here',
  'Missing KPI facts:',
  'LOCKED TARGET SCHOOLS (authoritative current state)',
  'CANDIDATE PROFILE DATA (authoritative',
];

export const isAppText = value => typeof value === 'string' && OPENINGS.some(opening => value.trim().startsWith(opening));

// A copy without those strings; the same object when there are none.
export function withoutAppText(value) {
  if (Array.isArray(value)) {
    const next = value.filter(item => !isAppText(item)).map(withoutAppText);
    return next.length === value.length && next.every((item, i) => item === value[i]) ? value : next;
  }
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value;
  const entries = Object.entries(value);
  const next = entries.filter(([, item]) => !isAppText(item)).map(([key, item]) => [key, withoutAppText(item)]);
  return next.length === entries.length && next.every(([, item], i) => item === entries[i][1]) ? value : Object.fromEntries(next);
}
