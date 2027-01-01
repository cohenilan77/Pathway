// A list for any graduate degree from the one school file, with no AI call.
// The subject, the country and the teaching language decide what is shown. UK
// programs say the least they ask for; what those who get in have is not
// published in one place, so no level is made up. Null when the file does not reach where the person wants to study.
import { degreeKey } from '../degrees.js';
import { excludedFrom, placeOf, spoken, statedPlaces } from '../exclusions.js';
import { CATALOG_TAG } from '../study-limits.js';
import { LEVELS, schoolLevel, studentFigures } from '../level.js';
import { COUNTRIES_HELD, LOCAL, catalog, languageCodes, languageName, schoolsWith } from './data.js';
import { CLOSE, MEDICINE, bandOf, fieldsOf, keyWords, namedFields, takeTurns } from './fields.js';
import { lengthLine } from './match.js';
import { ASKS_NOTE, readinessNotes, readinessOf } from './readiness.js';

export const FIELD_QUESTION = 'Which subject do you want to study?';
const WANT = 12;
const KINDS = { mba: 'a', emba: 'ae', llm: 'lm', jd: 'j', mpp: 'pm', md: 'db', phd: 'r', masters: 'mpl' };
const NAMES = { mba: 'MBA', emba: 'Executive MBA', llm: 'LLM', jd: 'JD', mpp: 'public policy', md: 'medicine', phd: 'PhD', masters: "master's" };
const FLEXIBLE = /\b(?:part[\s-]?time|online|distance|executive|evening|weekend|flexible|blended)\b/i;
const LAW = /\b(?:laws?|legal|ll\.?m|derecho|droit|recht\w*|diritto|giuri\w*|prawo|juri\w*|rights|derechos|arbitration|tax\w*|competition|compliance)\b/i;
const ONLINE = /\b(?:digital immersion|online|global campus|world campus|worldwide)\b/i;
// What the person said they want to study, the most exact words first.
export const focusOf = profile => [profile.specialism, profile.researchField, profile.field, profile.fieldOfStudy, profile.intendedMajor, profile.program, profile.degree]
  .filter(value => typeof value === 'string' && value.trim() && !/^(?:not sure.*|undecided|skip|other|graduate)$/i.test(value.trim())).join(' ; ').replace(/\b(?:master|bachelor|doctor)['’]?s?\b(?: of| in)?|\bLL\.?M\b|\bJ\.?D\b|\bM\.?D\b|\b(?:executive )?MBA\b|\bPh\.?D\b|\bM\.?Sc\b|\bM\.?A\b|\bMPP\b|\bMPA\b/gi, ' ');

// Whether a program is the degree that was asked for.
function isDegree(program, key, school, flexible) {
  const { country } = school;
  if (key === 'llm') return program.kind === 'l' || (!['USA', 'UK', 'Ireland'].includes(country) && LAW.test(program.title) && program.fields.includes('law') && !/criminolog/i.test(program.title));
  if (key === 'mpp') return program.kind === 'p' || program.fields[0] === 'public_policy';
  if (key === 'md') return program.kind === 'd' || (country !== 'USA' && MEDICINE.test(program.title));
  if (!flexible && ONLINE.test(school.name)) return false;
  if (key === 'emba') return program.kind === 'e' || /executive/i.test(program.title);
  if (key === 'mba') return !flexible || FLEXIBLE.test(program.title);
  return true;
}

function score(program, { wanted, later, close, said, key }) {
  let points = key === 'llm' && program.kind === 'l' ? 8 : key === 'mpp' && /policy|policies/i.test(program.title) && program.fields.includes('public_policy') ? 10 : 0;
  if (key === 'mpp' && program.kind === 'p') points += /policy|policies/i.test(program.title) ? 14 : 8;
  if (wanted.length) {
    const at = wanted.findIndex(field => program.fields.includes(field));
    if (at >= 0) points += (at ? 30 : 40) + (program.fields[0] === wanted[at] ? 6 : 0) + (wanted.filter(field => program.fields.includes(field)).length > 1 ? 12 : 0);
    else if (later.some(field => program.fields.includes(field))) points += 20;
    else if (close.some(field => program.fields.includes(field))) points += 14;
    else return -1;
  }
  const title = program.title.toLowerCase();
  const hits = said.filter(word => title.includes(word)).length;
  points += Math.min(24, hits * 12);
  // A title about exactly this says more than one that adds three other things.
  points += Math.max(0, 6 - program.title.split(/\s+/).length / 2);
  points += program.lang === 'en' ? 6 : program.lang === 'x' ? 2 : 0;
  if (program.graduates && ['m', 'r'].includes(program.kind)) points += Math.min(4, 2 * Math.log10(program.graduates + 1));
  if (program.url) points += 1;
  return points;
}

// The student's own UK degree class is under the one this program asks for.
const tooLow = (program, figures) => schoolLevel({ sourceTag: CATALOG_TAG, asks: program.entry }, {}, figures).level === 'stretch';
const inPlace = (school, places) => placeOf({ location: school.location }, places) === 'inside';
// Large research universities, middle ones and the rest: with no entry numbers,
// a list keeps some of each. A strong profile gets more of the first, a weaker
// one more of the rest.
const quotas = ready => (ready == null ? [4, 4, 4] : ready >= 72 ? [8, 3, 1] : ready < 57 ? [0, 4, 8] : [4, 5, 3]);
// Between programs that fit the subject about as well, the same decides the order.
const nearBand = (ready, band) => (ready == null ? 0 : ready >= 72 ? [10, 4, 0][band] : ready < 57 ? [-12, 0, 4][band] : [0, 3, 0][band]);

function choose(rows, lands, ready, seed) {
  const quota = quotas(ready); const picked = [];
  const each = Math.ceil(WANT / Math.max(1, Math.min(lands, 6)));
  for (const strict of [2, 1, 0]) {
    for (const row of rows) {
      if (picked.length >= WANT) break;
      if (picked.includes(row)) continue;
      if (strict && picked.filter(item => item.land === row.land).length >= each) continue;
      if (strict === 2 && picked.filter(item => item.band === row.band).length >= quota[row.band]) continue;
      // A list is never padded with programs that fit far worse.
      if (picked.length >= 6 && row.points < rows[0].points - 34) continue;
      picked.push(row);
    }
  }
  return takeTurns(picked, { score: row => Math.round(row.points / 4), band: row => row.band, name: row => row.school.name, seed });
}

export function matchPrograms(profile = {}) {
  const key = degreeKey(profile);
  if (!KINDS[key]) return null;
  const places = statedPlaces(profile); const excluded = excludedFrom(profile) || [];
  const covered = place => COUNTRIES_HELD.some(country => placeOf({ location: country }, [place]) === 'inside');
  const inside = places.filter(covered);
  // Nothing held where they want to study: the advisor looks there instead.
  if (places.length && !inside.length) return null;
  const focus = focusOf(profile); const fixedField = ['llm', 'jd', 'md', 'emba', 'mba', 'mpp'].includes(key);
  const wanted = fixedField ? [] : namedFields(focus);
  // What the words also touch: biology, for marine biology.
  const later = fieldsOf(focus, 4).filter(field => !wanted.includes(field) && !(fixedField && ['law', 'business', 'medicine', 'public_policy'].includes(field)));
  if (!fixedField && !wanted.length && !later.length) return { ask: true };
  const said = keyWords(focus); const close = [...new Set(wanted.flatMap(field => CLOSE[field] || []))];
  const flexible = FLEXIBLE.test([profile.degree, profile.programType, profile.program, profile.studyFormat].filter(Boolean).join(' '));
  const spoke = new Set(['en', 'x', ...languageCodes([profile.languages, profile.studyLanguage, profile.languageSkills].flat().map(item => (typeof item === 'string' ? item : item?.name || item?.language || '')).join(' '))]);
  const seed = [key, focus.toLowerCase().trim(), profile.gpa || '', places.join()].join('|');
  const aims = { wanted: wanted.length || fixedField ? wanted : later, later, close, said, key };
  const figures = studentFigures(profile);
  const readiness = readinessOf(profile, figures); const { ready } = readiness;
  const rows = []; let compared = 0; let universities = 0;
  const local = [];
  for (const school of schoolsWith(KINDS[key])) {
    if (places.length && !inPlace(school, places)) continue;
    if (excluded.length && inPlace(school, excluded)) continue;
    const mine = school.programs.filter(program => isDegree(program, key, school, flexible)); if (!mine.length) continue;
    universities += 1; compared += mine.length;
    const ranked = mine.filter(program => !(profile.programYears && program.years && program.years > profile.programYears + 0.25))
      .map(program => ({ program, points: score(program, aims) - (program.entry && tooLow(program, figures) ? 12 : 0) + (fixedField && later.some(field => program.fields.includes(field)) ? 20 : 0) }))
      .filter(item => item.points >= 0).sort((a, b) => b.points - a.points || a.program.title.length - b.program.title.length);
    const open = ranked.filter(item => spoke.has(item.program.lang)); const best = open[0] || ranked[0]; if (!best) continue;
    const row = { ...best, school, land: school.country, band: bandOf(school.rank, school.country === 'USA'), more: (open[0] ? open : ranked).slice(1).filter(item => item.points >= best.points - 14).map(item => item.program.title).slice(0, 2) };
    row.points += nearBand(ready, row.band);
    (open[0] ? rows : local).push(row);
  }
  const order = (a, b) => b.points - a.points || (a.school.rank || 999) - (b.school.rank || 999);
  takeTurns(rows, { score: row => Math.round(row.points), band: row => row.band, name: row => row.school.name, seed });
  let chosen = choose(rows, new Set(rows.map(row => row.land)).size, ready, seed);
  // Programs in the local language come only when a country has next to nothing else.
  const lacking = (places.length ? inside : []).filter(place => rows.filter(row => inPlace(row.school, [place])).length < 3);
  const extra = local.filter(row => (chosen.length < 3 && !places.length) || lacking.some(place => inPlace(row.school, [place]))).sort(order);
  if (extra.length) chosen = [...chosen.slice(0, Math.max(WANT - 4, WANT - extra.length)), ...choose(extra, 1, ready, seed)].slice(0, WANT);
  // Leading universities there whose pages could not be read are named, not hidden.
  const unread = places.length && places.length < 4 ? catalog().schools.filter(school => !school.p.length && school.r && school.r <= 12 && inPlace({ location: school.l }, places)).sort((a, b) => a.r - b.r).slice(0, 3).map(school => school.n) : [];
  return { unread, readiness, mixed: new Set(chosen.map(row => row.band)).size > 1 && chosen.some(row => row.band === 0),
    key, said, compared, universities, even: chosen.length > 5 && chosen[0].points - chosen.at(-1).points < 1.5, fits: rows.length, focus: wanted, local: extra.length && chosen.some(row => !spoke.has(row.program.lang)),
    close: chosen.length && wanted.length && !fixedField ? chosen.filter(row => !aims.wanted.some(field => row.program.fields.includes(field))).length : 0,
    missing: places.filter(place => !chosen.some(row => inPlace(row.school, [place]))),
    programs: chosen.map((row, at) => toProgram(row, { key, profile, figures, wanted: aims.wanted, at })),
  };
}

const GROUP = { a: 'MBA', e: 'Executive MBA', l: 'LLM', j: 'JD', d: 'MD', r: 'PhD' };
function toProgram({ program, school, more }, { key, profile, figures, wanted, at }) {
  const group = key === 'emba' ? 'Executive MBA' : GROUP[program.kind] || (key === 'md' ? 'Medicine' : program.degree || "Master's");
  const base = { name: school.name, location: school.location, programGroup: group, program: program.title, sourceTag: CATALOG_TAG, ...(program.entry ? { asks: program.entry } : {}) };
  const level = schoolLevel(base, profile, figures); const tier = level.level;
  const english = ['USA', 'UK', 'Ireland', 'Malta'].includes(school.country);
  const facts = [`Program: ${program.title}.`,
    wanted.length && !wanted.some(field => program.fields.includes(field)) ? 'The closest program I hold, not an exact match.' : '',
    english ? '' : program.lang === 'x' ? `May be taught in ${LOCAL[school.country] || 'the local language'}. Check the program page.` : `Taught in ${languageName(program.lang)}.`,
    program.years ? lengthLine(program.years, program.years * 12) : profile.programYears ? 'Length not known yet.' : '',
    program.entry ? `Asks for a ${program.entry === 'First' ? 'first-class' : program.entry} degree.` : '',
    program.graduates ? `${program.graduates.toLocaleString('en-US')} ${program.graduates === 1 ? 'person finishes' : 'people finish'} this degree a year.` : '',
    more.length ? `Also here: ${more.join('; ')}.` : ''].filter(Boolean);
  return {
    ...base,
    ...(tier ? { tier, tierLabel: LEVELS[tier].label } : { levelUnset: true, tierLabel: level.label }),
    fit: null, profileFit: null, notes: facts.join(' '), fitExplanation: facts.join(' '), facts,
    costLine: 'Cost not known yet. Check the school’s page.', unknown: ['cost'], url: program.url || school.url, source: program.url || school.url,
    language: program.lang === 'x' ? null : languageName(program.lang), matchOrder: at + 1,
  };
}

const counted = (count, one, many) => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
export function programNotes(found, profile = {}) {
  const { key, compared, universities, programs, missing, said } = found;
  return [`I compared ${counted(compared, 'program', 'programs')} at ${counted(universities, 'university', 'universities')}.`,
    !programs.every(item => item.levelUnset) && programs.some(item => item.levelUnset) ? 'Some have no level yet, because I hold no entry numbers for them.' : '',
    key === 'llm' && said.length && programs.some(item => /^(?:Advanced law|Laws?$|General law)/i.test(item.program)) ? 'Some are general LLMs, so check your focus on the page.' : '',
    found.even ? 'They match equally well so far. Name a city, a focus or a budget and I will sort them.' : '',
    programs.length > 5 && found.mixed ? 'The list mixes large research universities with smaller ones.' : '',
    found.close && found.close === programs.length ? 'I hold no exact match for your subject there, so these are close ones.' : '',
    found.local ? 'Some are taught in the local language, because I hold few or none in English there.' : '',
    profile.studyBudget ? 'I do not have their prices yet, so check each page against your budget.' : '',
    found.unread.length ? `I could not read the course pages of ${spoken(found.unread)}, so look there yourself.` : '',
    missing.length ? `I hold no ${NAMES[key]} programs that fit in ${spoken(missing)}.` : '',
    ...(programs.every(item => item.levelUnset) ? readinessNotes(found.readiness, programs) : programs.some(item => item.asks) ? [ASKS_NOTE] : [])].filter(Boolean);
}

// { programs, message }, { ask } when the subject is not known yet, or null.
export function programList(profile = {}) {
  const found = matchPrograms(profile);
  if (!found || found.ask) return found;
  // One or two schools are not a list to choose from.
  if (found.programs.length < 3) return null;
  return { programs: found.programs, message: ['Here are programs to start with. Add the ones you like.', ...programNotes(found, profile)].join(' ') };
}
