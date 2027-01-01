// Where the checked lists reach. A country they do not hold is said, never
// filled with schools from somewhere else.
import { placeOf, spoken, statedPlaces } from '../exclusions.js';

import { COUNTRIES_HELD } from '../catalog/countries.js';

const HELD = ['Boston, MA', ...COUNTRIES_HELD.filter(country => country !== 'USA')].map(location => ({ location }));
export const covered = place => HELD.some(school => placeOf(school, [place]) === 'inside');
export const inUs = place => placeOf(HELD[0], [place]) === 'inside';
export const uncoveredPlaces = profile => statedPlaces(profile).filter(place => !covered(place));
export const notCovered = places => `I do not have checked schools in ${spoken(places)} yet.`;
export const SHOW_US = 'Show me schools in the US';
export const asksForUs = message => /\bschools? in the (?:us|usa|u\.s\.|united states)\b/i.test(String(message || ''));
