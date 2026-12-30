// Where a school student stands against their chosen schools. Figures come only
// from the curated list; a school that is not on it gets none.
import { UNDERGRAD_SCHOOLS } from './known-schools.js';

export { rateGroup } from './known-schools.js';

const known = value => [].concat(value ?? []).some(item => !/^\s*(?:|unknown|none(?: yet)?|no|not yet|not sure.*|n\/a|tbd)\s*$/i.test(String(item)));
const bare = (value, min, max) => {
  const number = Number(String(value ?? '').trim() || NaN);
  return number >= min && number <= max ? number : null;
};

export function testScores(profile = {}) {
  const text = [profile.testScore, profile.tests].flat().map(value => (typeof value === 'string' ? value : JSON.stringify(value) || '')).join(' ; ');
  const read = pattern => { const found = text.match(pattern); return found ? Number(found[1]) : null; };
  return {
    sat: bare(profile.satScore, 400, 1600) ?? bare(profile.sat, 400, 1600) ?? read(/(?<!P)\bSAT\b\D{0,15}?\b(1[0-6]\d\d|[4-9]\d\d)\b/i),
    act: bare(profile.actScore, 1, 36) ?? bare(profile.act, 1, 36) ?? read(/\bACT\b\D{0,10}?\b([12]\d|3[0-6])\b/),
  };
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

export function levelSummary({ profile = {}, chosenSchools = [] } = {}) {
  const { sat, act } = testScores(profile);
  const test = sat != null ? 'SAT' : act != null ? 'ACT' : '';
  const mine = sat ?? act;
  const grades = gradesText(profile);
  const have = [test && `${test} ${mine}`, grades].filter(Boolean);
  let widest = null;
  const schools = (chosenSchools || []).map((name) => {
    const school = knownSchool(name);
    if (!school) return { school: name, text: `${name}: We don't hold figures for this school. Check its site.` };
    const label = test || 'SAT';
    const middle = label === 'ACT' ? school.medianACT : school.medianSAT;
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
    when: 'When to apply: autumn of grade 12. Many US schools close around 1 November (early) or early January (regular). Check each school.',
    caveat: 'Approximate figures. A high score does not guarantee a place.',
  };
}
