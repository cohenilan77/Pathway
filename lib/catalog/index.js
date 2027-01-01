// The checked school data, as the matcher reads it. Server only.
import { US_COLLEGES } from './us-colleges.js';
import { EUROPE_BACHELORS } from './europe-bachelors.js';
import { MBAS } from './mbas.js';
import { statedPlaces } from '../exclusions.js';
import { matchSchools } from './match.js';

export const BACHELORS = [...US_COLLEGES, ...EUROPE_BACHELORS];
export { MBAS };

// Someone who named no country sees US colleges, as the app always did.
export function matchBachelors(profile) {
  const open = !statedPlaces(profile).length && !/\b(?:global|anywhere|any country)\b/i.test([profile.countries, profile.targetCountries, profile.destination].flat().join(' '));
  return matchSchools(open ? US_COLLEGES : BACHELORS, { ...profile, category: 'Undergraduate' });
}
export const matchMbas = profile => matchSchools(MBAS, profile);
