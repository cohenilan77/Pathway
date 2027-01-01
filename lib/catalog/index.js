// The checked school data, as the matcher reads it. Server only.
import { statedPlaces } from '../exclusions.js';
import { catalog, schoolsWith } from './data.js';
import { fieldsOf } from './fields.js';
import { matchSchools } from './match.js';

const US_SOURCE = 'US Department of Education, College Scorecard';
// The same university under the name its price was checked with.
const LISTED_AS = { 'Royal Holloway, University of London': 'Royal Holloway University of London', 'London School of Economics': 'London School of Economics and Political Science', 'Radboud University': 'Radboud University Nijmegen' };
let us = null; let all = null;
// US colleges with their figures, counted by subject.
export const usColleges = () => { us ||= catalog().colleges.map(college => (college.rate == null ? college : { ...college, rateSource: US_SOURCE })); return us; };

// The same and Europe's universities. Courses with a checked price come first;
// the rest come from the registers, with the language they are taught in.
export function bachelors() {
  if (all) return all;
  const listed = schoolsWith('b').filter(school => school.country !== 'USA');
  const named = new Map(listed.map(school => [`${school.name}|${school.country === 'UK' ? 'UK' : school.country}`, school]));
  const courseOf = item => ({ title: item.title, fields: item.fields, lang: item.lang, ...(item.years ? { years: item.years } : {}), source: item.url, ...(item.entry ? { entry: item.entry } : {}), listed: true });
  const priced = catalog().courses.map((school) => {
    const key = `${LISTED_AS[school.name] || school.name}|${school.location.split(', ').at(-1)}`;
    const more = named.get(key); named.delete(key);
    const asks = new Map((more?.programs || []).filter(item => item.entry).map(item => [item.url, item.entry]));
    return { ...school, rank: more?.rank || null, courses: [...school.courses.map(course => ({ ...course, ...(!course.entry && asks.has(course.source) ? { entry: asks.get(course.source) } : {}), fields: fieldsOf(course.title) })), ...(more?.programs || []).map(courseOf)] };
  });
  const rest = [...named.values()].map(school => ({ name: school.name, location: school.location, rank: school.rank, url: school.url, source: school.url, courses: school.programs.map(courseOf) }));
  all = [...usColleges(), ...priced, ...rest];
  return all;
}
export const mbas = () => catalog().mbas;

// Someone who named no country sees US colleges, as the app always did.
export function matchBachelors(profile) {
  const open = !statedPlaces(profile).length && !/\b(?:global|anywhere|any country)\b/i.test([profile.countries, profile.targetCountries, profile.destination].flat().join(' '));
  return matchSchools(open ? usColleges() : bachelors(), { ...profile, category: 'Undergraduate' });
}
export const matchMbas = profile => matchSchools(mbas(), profile);
