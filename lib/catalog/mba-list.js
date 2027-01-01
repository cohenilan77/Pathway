// A full-time MBA list from the checked data, with no AI call. Null when the
// data does not reach where the person wants to study, so the AI can look there.
import { degreeKey } from '../degrees.js';
import { matchMbas } from './index.js';
import { listNotes } from './match.js';

const OTHER_FORMAT = /\b(?:part[\s-]?time|online|executive|evening|weekend|emba)\b/i;

export function mbaList(profile = {}) {
  if (degreeKey(profile) !== 'mba' || OTHER_FORMAT.test([profile.degree, profile.programType, profile.program, profile.studyFormat].filter(Boolean).join(' '))) return null;
  // Prices and lengths are known for these, so they come before the wider file.
  const found = matchMbas(profile);
  // One or two schools are not a list to choose from.
  if (found.looked < 3) return null;
  return { programs: found.programs, message: [found.programs.length ? 'Here are MBA programs to start with. Add the ones you like.' : '', ...listNotes(found, profile)].filter(Boolean).join(' ') };
}
