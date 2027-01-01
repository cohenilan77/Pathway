// The one school file, data/catalog.json, as the matchers read it. It is made by
// `npm run catalog` from official registers and universities' own pages, never
// by hand. Read once, when first needed. Server only.
import { readFileSync } from 'node:fs';
import path from 'node:path';
export { COUNTRIES_HELD } from './countries.js';

let file = null;
export function catalog() {
  file ||= JSON.parse(readFileSync(path.join(process.cwd(), 'data', 'catalog.json'), 'utf8'));
  return file;
}

const LANGUAGE = { en: 'English', de: 'German', fr: 'French', es: 'Spanish', it: 'Italian', nl: 'Dutch', pl: 'Polish', sv: 'Swedish', fi: 'Finnish', da: 'Danish', pt: 'Portuguese', el: 'Greek', cs: 'Czech', hu: 'Hungarian', ro: 'Romanian', bg: 'Bulgarian', hr: 'Croatian', et: 'Estonian', lv: 'Latvian', lt: 'Lithuanian', sk: 'Slovak', sl: 'Slovenian' };
export const languageName = code => LANGUAGE[code] || '';
export const languageCodes = text => Object.entries(LANGUAGE).filter(([, name]) => new RegExp(`\\b${name}\\b`, 'i').test(String(text || ''))).map(([code]) => code);

// Every school with its programs of the kinds asked for:
// b bachelor's, m master's, a MBA, e Executive MBA, l LLM, j JD, p public policy, d medical doctor, r doctorate.
const held = new Map();
export function schoolsWith(kinds) {
  if (held.has(kinds)) return held.get(kinds);
  const { titles, degrees, fields, langs, sources, entries = [], schools } = catalog();
  const out = schools.map(({ n, c, l, u, r, p }) => ({
    name: n, country: c, location: l, url: u || null, rank: r || null,
    programs: p.filter(row => kinds.includes(row[1])).map(([title, kind, degree, about, lang, source, years, graduates, url, entry]) => ({
      title: titles[title], kind, degree: degrees[degree], fields: about.map(at => fields[at]), lang: langs[lang], source: sources[source], years: years || null, graduates: graduates || null,
      url: !url ? null : /^https?:/.test(url) ? url : `${u}${url}`,
      // What its own page asks for: a degree class, or A-level grades.
      entry: entries[entry] || null,
    })),
  })).filter(school => school.programs.length);
  held.set(kinds, out);
  return out;
}

// How many programs of these kinds a country has here.
export const heldIn = (country, kinds) => schoolsWith(kinds).reduce((sum, school) => sum + (school.country === country ? school.programs.length : 0), 0);

// What a country mostly teaches in, for programs whose language is not given.
export const LOCAL = { Austria: 'German', Belgium: 'Dutch or French', Bulgaria: 'Bulgarian', Croatia: 'Croatian', Cyprus: 'Greek or Turkish', 'Czech Republic': 'Czech', Denmark: 'Danish', Estonia: 'Estonian', Finland: 'Finnish or Swedish', France: 'French', Germany: 'German', Greece: 'Greek', Hungary: 'Hungarian', Italy: 'Italian', Latvia: 'Latvian', Lithuania: 'Lithuanian', Luxembourg: 'French or German', Netherlands: 'Dutch', Poland: 'Polish', Portugal: 'Portuguese', Romania: 'Romanian', Slovakia: 'Slovak', Slovenia: 'Slovenian', Spain: 'Spanish', Sweden: 'Swedish' };
