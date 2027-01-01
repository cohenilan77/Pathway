// Where the checked list for school students reaches. It holds US schools only,
// and a country it does not hold is said, never filled with others.
import { placeOf, spoken, statedPlaces } from '../exclusions.js';

const A_US_SCHOOL = { location: 'Boston, MA' };
export const covered = place => placeOf(A_US_SCHOOL, [place]) === 'inside';
export const uncoveredPlaces = profile => statedPlaces(profile).filter(place => !covered(place));
export const notCovered = places => `I do not have checked schools in ${spoken(places)} yet.`;
export const SHOW_US = 'Show me schools in the US';
export const asksForUs = message => /\bschools? in the (?:us|usa|u\.s\.|united states)\b/i.test(String(message || ''));
