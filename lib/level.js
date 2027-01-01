// The one rule for Reach, Target and Likely. The server, the browser and the
// chat all ask here; an AI answer never sets a level.
//
// 1. Where the student stands against the school's typical score and grades.
// 2. How many the school admits.
// Everything else about a student only orders schools inside a level.
import { collegeNames, degreeInText, isCollege, lookupAdmitRate } from './known-admit-rates.js';
import { degreeKey } from './degrees.js';
import { normalizeProfileFacts } from './profile-facts.js';
import { gradesOf, marksOf, ukGrades } from './grades.js';
import { allScores, comparableScore, isFocus, possibleScore } from './test-scores.js';
import { UNDERGRAD_SCHOOLS } from './undergrad/known-schools.js';
import { CATALOG_TAG } from './study-limits.js';

export const HARD = 15;
export const OPEN = 40;
// A college that admits four in five turns few away for a low score.
export const VERY_OPEN = 80;

// Saved lists keep these keys; people see the names.
export const LEVELS = {
  stretch: { label: 'Reach', color: 'red', status: 'Reach' },
  possible: { label: 'Target', color: 'yellow', status: 'Competitive' },
  safe: { label: 'Likely', color: 'green', status: 'Strong' },
  locked: { label: 'Locked', color: 'grey', status: 'Not Eligible' },
};
export const NO_LEVEL = { selective: 'Selective', open: 'More open', unknown: 'No level yet' };
export const LEVEL_CAVEAT = 'An estimate, not your chance of getting in.';

const ORDER = ['stretch', 'possible', 'safe'];
const lower = (a, b) => ORDER[Math.min(ORDER.indexOf(a), ORDER.indexOf(b))];
// How far from the typical score still counts as close to it.
const CLOSE = { SAT: 50, ACT: 2, GMAT: 20, GRE: 4, LSAT: 2, MCAT: 3 };
const CLOSE_GPA = 0.15;
// Typical scores that go with grades below 3.0, and below 3.3.
const MODEST = { SAT: [1100, 1180], ACT: [22, 24] };
// Law masters and doctorates do not pick on these tests.
const NO_TEST = new Set(['llm', 'phd']);

const number = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const found = typeof value === 'string' && value.match(/\d+(?:\.\d+)?/);
  return found ? Number(found[0]) : null;
};
const found = new Map();
function listed(name) {
  const key = String(name || '').trim();
  if (!key) return null;
  if (!found.has(key)) {
    if (found.size > 500) found.clear();
    const names = collegeNames(key);
    found.set(key, UNDERGRAD_SCHOOLS.find(school => isCollege(school.name, names)) || null);
  }
  return found.get(key);
}

export function programDegree(program = {}, profile = null) {
  const own = degreeInText(program.name) || degreeInText(`${program.programGroup || ''} ; ${program.degree || ''}`);
  if (own) return own;
  if (profile?.category === 'Undergraduate') return 'undergraduate';
  const key = profile ? degreeKey(profile) : null;
  return ['mba', 'emba', 'jd', 'md', 'llm', 'phd'].includes(key) ? key : key === 'masters' || key === 'mpp' ? 'masters' : null;
}

// The admit rate, and whether it is one this app holds or one an AI wrote.
export function rateOf(program = {}, profile = null) {
  const degree = programDegree(program, profile);
  if (program.sourceTag === CATALOG_TAG && number(program.admitRate) > 0) return { rate: number(program.admitRate), held: true, source: program.admitRateSource };
  const school = degree === 'undergraduate' && listed(program.name);
  if (school) return { rate: Math.round(school.admitRate * 1000) / 10, held: true, source: 'Approximate, from school reports' };
  const known = lookupAdmitRate(program.name, degree || 'unknown');
  if (known) return { rate: known.admitRate, held: true, source: known.admitRateSource };
  // Earlier versions gave this label to rates of other schools and degrees, and
  // a rate for a whole university says nothing about a doctorate.
  const source = String(program.admitRateSource || '');
  const rate = number(program.admitRate ?? program.acceptanceRate);
  if (rate == null || rate <= 0 || rate > 100 || degree === 'phd' || /^official 2024$|^known database$/i.test(source)) return { rate: null, held: false, source: null };
  return { rate, held: false, source: source && source !== 'Not available' ? source : 'AI estimate' };
}

// What the school publishes as typical, by test.
function typicalOf(program, mine) {
  const out = {};
  const school = program.sourceTag !== CATALOG_TAG && listed(program.name);
  if (school && mine.undergraduate) return { SAT: school.medianSAT, ACT: school.medianACT };
  for (const test of Object.keys(CLOSE)) {
    const name = test[0] + test.slice(1).toLowerCase();
    const value = number(program[`median${test}`] ?? program[`avg${test}`] ?? program[`avg${name}`]);
    if (value != null && possibleScore(test, value)) out[test] = value;
  }
  const loose = number(program.medianTest);
  if (loose != null && !Object.keys(out).length) {
    const test = Object.keys(mine.tests).find(item => CLOSE[item] && possibleScore(item, loose));
    if (test) out[test] = loose;
  }
  return out;
}

// The figures of a student that a level rests on.
export function studentFigures(profile = {}) {
  const grades = gradesOf(profile, {});
  const facts = normalizeProfileFacts(profile, {}, {});
  return {
    undergraduate: profile.category === 'Undergraduate',
    degree: degreeKey(profile),
    tests: allScores(profile),
    noTest: !!(facts.testing.testNotNeeded || facts.testing.testOptional),
    gpa: grades.gpa, gpaEstimated: grades.gpaEstimated,
    // Written in a way that cannot be compared, such as 17/20.
    gradesWritten: grades.gpa == null && !!grades.gpaWritten,
    uk: ukGrades(grades),
    workYears: facts.experience.workYears,
  };
}

const sideOf = (gap, close) => (gap > close ? 1 : gap < -close ? -1 : 0);

// -1 below, 0 close, 1 above; null when it cannot be said, with what is missing.
function position(program, mine, degree) {
  const typical = NO_TEST.has(degree) ? {} : typicalOf(program, mine);
  const sides = Object.keys(typical).filter(test => mine.tests[test]).map((test) => {
    const score = comparableScore(mine.tests[test]);
    const middle = comparableScore({ testType: test, testScore: typical[test], testFocus: false }) ?? typical[test];
    return { by: test, side: sideOf(score - middle, CLOSE[test]), gap: score - middle, middle };
  // Schools take the better of two tests.
  }).sort((a, b) => b.side - a.side);
  const test = sides[0] || null;
  const typicalGpa = mine.undergraduate ? null : number(program.medianGPA ?? program.avgGPA ?? program.avgGpa);
  const usesGpa = typicalGpa != null && typicalGpa > 0 && typicalGpa <= 4.3;
  const needsTest = Object.keys(typical).length > 0 && !test && !(mine.noTest && !mine.undergraduate);
  const hasGrades = mine.gpa != null || mine.gradesWritten;
  // A GRE cannot be held against a typical GMAT: that is not a missing score.
  const other = needsTest && Object.keys(mine.tests).find(item => CLOSE[item]);
  if (other) return { side: null, missing: 'other', by: other };
  if (needsTest) return { side: null, missing: 'test' };
  if ((usesGpa || mine.undergraduate) && !hasGrades) return { side: null, missing: 'grades' };
  const gpa = usesGpa && mine.gpa != null
    ? { by: 'GPA', side: Math.min(sideOf(Math.round((mine.gpa - typicalGpa) * 100) / 100, CLOSE_GPA), mine.gpaEstimated ? 0 : 1) } : null;
  if (!test && !gpa) return { side: null, missing: usesGpa ? 'figures' : 'typical' };
  if (test?.side === -1) return test;
  if (gpa?.side === -1) return gpa;
  if (!test) return gpa;
  // Above needs nothing that holds it back, and grades that can be read.
  if (test.side === 1 && usesGpa && !gpa) return { by: test.by, side: 0, held: 'unread' };
  return test;
}

// With a rate this app holds. An unknown rate never gives Likely.
function fromRate(side, rate) {
  if (rate != null && rate < HARD) return 'stretch';
  if (side < 0) return 'stretch';
  if (rate != null && rate >= OPEN && side > 0) return 'safe';
  return 'possible';
}

// What a program's own page asks for. It is the least a school wants, not what
// those who get in have: under it is a Reach, and meeting it sets no level.
const CLASSES = ['third-class degree', '2:2', '2:1', 'first-class degree'];
const CLASS_AT = { '2:2': 1, '2:1': 2, First: 3 };
const OFFER = /(?:A\*|[A-E]){3}/g;
function fromEntry(program, mine) {
  const asks = program.sourceTag === CATALOG_TAG ? String(program.asks || '') : '';
  const offers = mine.undergraduate ? (asks.match(OFFER) || []).map(marksOf) : [];
  if (mine.undergraduate ? !offers.length : !CLASS_AT[asks]) return null;
  const wants = mine.undergraduate ? asks : CLASSES[CLASS_AT[asks]];
  const has = mine.undergraduate ? mine.uk.aLevels : mine.uk.ukClass;
  const open = { level: null, label: NO_LEVEL.unknown, missing: 'typical' };
  if (has == null) return { ...open, reason: `They ask for ${mine.undergraduate ? `${wants} at A level` : `a ${wants}`}. We cannot compare your grades with that.` };
  const yours = mine.uk.predicted ? 'Your predicted grades' : 'Your grades';
  if (has < (mine.undergraduate ? Math.min(...offers) : CLASS_AT[asks])) return { level: 'stretch', label: LEVELS.stretch.label, missing: null, reason: `${yours} are below the ${wants} they ask for.` };
  return { ...open, reason: `${yours} meet the ${wants} they ask for. ${mine.undergraduate ? 'Check the subjects they need.' : 'Places can still be limited.'}` };
}

const NAMES = { GPA: 'grades' };
const where = { '-1': 'below', 0: 'close to', 1: 'above' };

function sentence({ level, side, by, capped }, rate) {
  if (rate != null && rate < HARD) return `Admits about ${rate}%. A reach for everyone.`;
  if (capped === 'open') return level === 'safe' ? `Admits about ${rate}%, and your ${by} fits.` : `Admits about ${rate}%, even with ${by} scores below their typical one.`;
  if (capped === 'grades') return level === 'stretch' ? 'Your grades make this a Reach.' : 'Your grades keep this at Target.';
  if (capped === 'unread') return 'Your test score fits. We could not compare your grades.';
  if (capped === 'work') return level === 'stretch' ? 'Most students here have more work experience.' : 'Your years of work keep this at Target.';
  return `Your ${NAMES[by] || by} ${by === 'GPA' ? 'are' : 'is'} ${where[side]} their typical ${by === 'GPA' ? 'grades' : 'score'}.`;
}

const MISSING = {
  test: 'Add a test score to see your level.',
  grades: 'Add your grades to see your level.',
  work: 'Add your years of work to see your level.',
  typical: 'We do not have this school’s typical scores.',
  figures: 'We could not compare your grades with this school’s.',
};

// { level, label, reason, rate, rateHeld, rateSource, missing }
// `level` is null when nothing can be compared; `label` then says how open it is.
export function schoolLevel(program = {}, profile = {}, figures = null) {
  const mine = figures || studentFigures(profile);
  const { rate, held, source } = rateOf(program, profile);
  const degree = programDegree(program, profile);
  const base = { rate, rateHeld: held, rateSource: source };
  if (rate != null && rate < HARD) return { ...base, level: 'stretch', label: 'Reach', reason: sentence({}, rate), missing: null };
  const entry = fromEntry(program, mine);
  if (entry) return { ...base, ...entry };
  // Under a lowest figure the school itself states.
  if (program.sourceTag === CATALOG_TAG && degree === 'mba') {
    if (program.minYears && mine.workYears != null && mine.workYears < program.minYears) return { ...base, level: 'stretch', label: 'Reach', reason: `They ask for at least ${program.minYears} years of work.`, missing: null };
    // On the scale the test was taken on; another test is another matter.
    const gmat = mine.tests.GMAT; const least = gmat && program.minGMAT?.[isFocus(gmat.testScore, gmat.testFocus) ? 1 : 0];
    if (least && gmat.testScore < least && !mine.tests.GRE) return { ...base, level: 'stretch', label: 'Reach', reason: 'Your GMAT is below the lowest they ask for.', missing: null };
  }
  const stands = position(program, mine, degree);
  if (stands.side == null) {
    const label = rate == null ? NO_LEVEL.unknown : rate < OPEN ? NO_LEVEL.selective : NO_LEVEL.open;
    return { ...base, level: null, label, reason: stands.missing === 'other' ? `We do not have this school’s typical ${stands.by} score.` : MISSING[stands.missing], missing: stands.missing };
  }
  // Below on a score is a Reach whatever the rest; otherwise years of work matter
  // too, and leaving them out must not look better than having few.
  if (degree === 'mba' && mine.workYears == null && stands.side >= 0 && (rate == null || rate < OPEN)) {
    return { ...base, level: null, label: rate == null ? NO_LEVEL.unknown : NO_LEVEL.selective, reason: MISSING.work, missing: 'work' };
  }
  let level = fromRate(stands.side, held ? rate : null);
  // A rate from an AI can only make it more careful.
  if (!held && rate != null) level = lower(level, fromRate(stands.side, rate));
  let capped = stands.held || '';
  const cap = (to, why) => { const next = lower(level, to); if (next !== level) { level = next; capped = why; } };
  const picky = rate == null || rate < OPEN;
  if (mine.undergraduate) {
    if (mine.gpa == null) { cap('possible', 'unread'); } else {
      if (mine.gpa < 3.3) cap('possible', 'grades');
      if (mine.gpa < 3 && picky) cap('stretch', 'grades');
      if (mine.gpa < 2.5 && (rate == null || rate < VERY_OPEN)) cap('stretch', 'grades');
    }
  }
  // Very open colleges, for grades that can be read and are not failing ones. A
  // score far below stays a Reach, and low grades are only Likely where the
  // typical score is modest: a high one means most who apply are strong.
  if (mine.undergraduate && held && rate >= VERY_OPEN && mine.gpa >= 2) {
    const steps = MODEST[stands.by]; const near = steps && stands.gap >= -3 * CLOSE[stands.by];
    const modest = steps && stands.middle <= (mine.gpa >= 3.3 ? Infinity : mine.gpa >= 3 ? steps[1] : steps[0]);
    const fair = !near ? 'stretch' : stands.side < 0 || mine.gpa < 2.5 || !modest ? 'possible' : 'safe';
    if (ORDER.indexOf(fair) > ORDER.indexOf(level)) { level = fair; capped = 'open'; }
  }
  if (degree === 'mba') {
    if (mine.workYears == null || mine.workYears < 2) cap('possible', 'work');
    if (mine.workYears != null && mine.workYears < 2 && picky) cap('stretch', 'work');
  }
  return { ...base, level, label: LEVELS[level].label, reason: sentence({ level, side: stands.side, by: stands.by, capped }, rate), missing: null };
}

// The internal 0–100 figure orders schools inside a level. It never sets one, so
// it is kept within the level's own range.
const RANGE = { stretch: [5, 49], possible: [50, 80], safe: [81, 95], locked: [0, 35] };
export function orderWithin(level, strength) {
  const [from, to] = RANGE[level] || RANGE.possible;
  const share = Math.max(0, Math.min(100, Number(strength) || 0)) / 100;
  return Math.round(from + (to - from) * share);
}

export const levelCounts = (items = []) => ['Reach', 'Target', 'Likely'].map(label => [label, items.filter(item => item.label === label).length]);
