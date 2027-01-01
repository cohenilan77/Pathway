// Where a school student stands against their chosen schools. Figures come only
// from the checked data; a school that is not in it gets none.
import { allScores } from '../test-scores.js';
import { UNDERGRAD_SCHOOLS } from './known-schools.js';
import { CATALOG_TAG } from '../study-limits.js';
import { undergradGradeNumber } from '../undergrad-profile.js';

export { rateGroup } from './known-schools.js';

const known = value => [].concat(value ?? []).some(item => !/^\s*(?:|unknown|none(?: yet)?|no|not yet|not sure.*|n\/a|tbd)\s*$/i.test(String(item)));

export function testScores(profile = {}) {
  const all = allScores(profile);
  return { sat: all.SAT?.testScore ?? null, act: all.ACT?.testScore ?? null };
}

export const hasTestScore = profile => { const { sat, act } = testScores(profile || {}); return sat != null || act != null; };

export function gradesText(profile = {}) {
  if (profile.gpa || profile.GPA) return `GPA ${profile.gpa || profile.GPA}`;
  const said = String(profile.usualGrades || (typeof profile.grades === 'string' ? profile.grades : '') || '').trim();
  if (!said || said === 'Skip') return '';
  return `grades ${said === 'Mostly A' || said === 'Mostly B or lower' ? said.charAt(0).toLowerCase() + said.slice(1) : said}`;
}

const plainName = name => String(name || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
export const knownSchool = name => UNDERGRAD_SCHOOLS.find(school => plainName(school.name) === plainName(name)) || null;

const APPLY_NOW = 'Apply now: many US schools close in early January. Check each school’s date today.';
// A school from the checked data brings its own figures with it.
const heldBy = (programs, name) => (programs || []).find(program => program.sourceTag === CATALOG_TAG && plainName(program.name) === plainName(name));
export function levelSummary({ profile = {}, chosenSchools = [], programs = [], now = new Date() } = {}) {
  const closing = undergradGradeNumber(profile) === 12 && ((now.getMonth() === 11 && now.getDate() >= 10) || (now.getMonth() === 0 && now.getDate() <= 20));
  const { sat, act } = testScores(profile);
  const test = sat != null ? 'SAT' : act != null ? 'ACT' : '';
  const mine = sat ?? act;
  const grades = gradesText(profile);
  const have = [test && `${test} ${mine}`, grades].filter(Boolean);
  let widest = null;
  const schools = (chosenSchools || []).map((name) => {
    const school = heldBy(programs, name) || knownSchool(name);
    const label = test || 'SAT';
    const middle = label === 'ACT' ? school?.medianACT : school?.medianSAT;
    if (!middle) return { school: name, text: `${name}: We don't hold figures for this school. Check its site.` };
    const start = `${name}: middle ${label} about ${middle}.`;
    if (!test) return { school: name, text: `${start} Add a score to compare` };
    const short = middle - mine;
    if (short <= 0) return { school: name, text: `${start} You are at the middle score or above.` };
    if (!widest || short > widest.short) widest = { short, name };
    return { school: name, text: `${start} You are ${short} below.` };
  });
  const gaps = [
    widest && `Your ${test} is ${widest.short} below the middle score at ${widest.name}.`,
    ![profile.activities, profile.extracurriculars, profile.strongestActivity].some(known) && 'Tell me about an activity you do.',
    ![profile.leadership, profile.leadershipEvidence].some(known) && 'Tell me about a time you led something.',
  ].filter(Boolean).slice(0, 3);
  return {
    now: `You now: ${have.length ? have.join(' · ') : 'Not told yet'}`,
    schools,
    gaps,
    when: closing ? APPLY_NOW : 'When to apply: autumn of grade 12. Many US schools close around 1 November (early) or early January (regular). Check each school.',
    caveat: 'Approximate figures. A high score does not guarantee a place.',
  };
}
