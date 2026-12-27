import { isSchoolListRequest } from './candidate-facts.js';
import { looksLikeProfileText } from './hybrid-coordinator.js';

// How long the models may take on one turn, so the browser is never left
// waiting: per call, and for all the calls of the turn together.
const LIMITS = {
  cv: { callMs: 25_000, budgetMs: 30_000 },
  list: { callMs: 120_000, budgetMs: 260_000 },
  message: { callMs: 75_000, budgetMs: 90_000 },
};

export function turnLimits(message) {
  const text = String(message || '');
  const kind = /^here is my (?:cv|resume)/i.test(text) || looksLikeProfileText(text) ? 'cv'
    : isSchoolListRequest(text) ? 'list' : 'message';
  return { kind, ...LIMITS[kind] };
}
