// Rows for the Schools and Profile screens of the platform shell. Everything
// shown comes from saved data. Where nothing is saved the value is null, and
// the screen says so.
import { normalizeProfileFacts } from './profile-facts.js';
import { getCandidateKpiSchema } from './candidate-kpi-schemas.js';
import { allowedPrograms, excludedFrom } from './exclusions.js';
import { knownSchool, rateGroup, testScores } from './undergrad/level.js';
import { scoredFit } from './undergrad/known-schools.js';

export const APPROXIMATE_SOURCE = 'Approximate, from school reports';
// Lists saved earlier carry an internal source name.
const sourceName = source => (/curated undergrad|hotfix/i.test(String(source)) ? APPROXIMATE_SOURCE : source);
// The school's own note, without the fit claim older lists put in front of it.
const schoolNote = program => knownSchool(program.name)?.notes
  || String(program.notes || '').replace(/^[^;]*academically[^;]*;\s*strong in [^—]*—\s*/i, '') || null;

// Added to any programme without official figures. It says nothing about the
// candidate, so it is shown as a note on the row and not as a weakness.
const UNVERIFIED = 'Official benchmark data needs verification.';

// Saved reasons in the words the candidate would use. Anything not listed here
// is shown as it was saved.
const PLAIN = {
  'Strong subject or career-goal alignment': 'Matches your subject or goal',
  'Program resources align with the candidate direction': 'Its resources suit your direction',
  'Direct evidence supports a program requirement': 'You show something this program asks for',
  'Strong achievement and impact evidence': 'Your results stand out',
  'Confirmed achievement impact is limited': 'Your results show limited impact so far',
  'Strong leadership evidence': 'Your leadership stands out',
  'Confirmed leadership evidence is weak': 'Your leadership example is thin so far',
  'Direct evaluator recommender not confirmed': 'No recommender confirmed yet',
  'Recommendation strategy pending': 'No recommender confirmed yet',
  'Clear degree and career narrative': 'Your reason for the degree is clear',
  'Confirmed narrative/program fit is weak': 'Your story does not yet point to this program',
  'Clear post-degree goal': 'Your goal after the degree is clear',
  'Direct evaluator recommender': 'You have a recommender who has seen your work',
  'International exposure': 'You have international experience',
  'Sustained community involvement': 'You have kept up community work',
  'Unexplained career gap': 'A career gap is not explained yet',
  'High program selectivity creates reach-level application risk': 'Very selective, so it is a reach',
  'Hard metrics support a strong-fit portfolio role': 'Your numbers support a strong fit',
  'Selective program retained as a competitive portfolio option': 'Selective, kept as an ambitious option',
  'Candidate already clears stronger same-category benchmarks': 'More within reach',
  'Strong candidate fit, but lower strategic value for the stated goal.': 'You fit well, but it does less for your goal.',
};
export const plain = text => PLAIN[text] || text;

const list = value => (Array.isArray(value) ? value : value ? [value] : [])
  .map(item => String(item?.text || item?.name || item).trim()).filter(Boolean);
const words = text => String(text || '').trim().split(/\s+/).filter(Boolean).length;
const number = value => (value !== null && value !== '' && Number.isFinite(Number(value)) ? Math.round(Number(value)) : null);

export const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

export function formatDue(value) {
  if (!isDate(value)) return null;
  return new Date(`${value}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function daysUntil(value, now = Date.now()) {
  if (!isDate(value)) return null;
  const today = new Date(now);
  return Math.round((Date.parse(`${value}T00:00:00Z`) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
}

// A school in a ruled-out country is not shown anywhere, chosen or not. The
// saved list and choices are left as they are.
export function visibleSchools({ programs = [], chosen = [], profile = null } = {}) {
  const excluded = excludedFrom(profile);
  const picked = new Set(chosen || []);
  const all = (programs || []).filter(program => program?.name);
  const allowed = new Set(excluded?.length ? allowedPrograms(all, excluded) : all);
  // A school the candidate chose stays until they remove it, and says why.
  const shown = all.filter(program => picked.has(program.name) || (allowed.has(program) && !program.carried));
  const kept = {};
  for (const name of picked) {
    const program = all.find(item => item.name === name);
    if (program && !allowed.has(program)) kept[name] = 'ruled-out';
    else if (program ? program.carried : all.length) kept[name] = 'not-listed';
  }
  return { programs: shown, chosen: [...picked], kept, hidden: all.filter(program => !allowed.has(program) && !picked.has(program.name)).length };
}

// A new list never drops a chosen school: its record is carried over and marked.
export function keepChosen({ programs = [], previous = [], chosen = [], replied = [] } = {}) {
  const listed = new Set(programs.map(program => program?.name));
  const picked = new Set(chosen || []);
  const carried = (previous || []).filter(program => picked.has(program?.name) && !listed.has(program.name))
    .map(program => ({ ...program, carried: true }));
  return { programs: [...programs, ...carried], chosen: [...new Set([...picked, ...(replied || [])])] };
}

// Where a saved list is read: each layout has its own place for it.
export const savedListTab = (category, inShell) => (category === 'Undergraduate' ? 'universities' : inShell ? 'schools' : 'advisor');

const MBA = /\s*[-–,]?\s*\(?\bMBA\b\)?\s*$/i;

// "MBA" says nothing when every school on the list is one.
export function shortNames(names = []) {
  const trim = names.every(name => MBA.test(name) && name.replace(MBA, '').trim());
  return Object.fromEntries(names.map(name => [name, trim ? name.replace(MBA, '').trim() : name]));
}

// Best fit first; schools the candidate is not eligible for come last.
// `byRate` is for a student with no test score: no fit, grouped by admit rate.
// `student` is a school student with a score: fit is worked out again from it.
export function schoolRows({ programs = [], chosen = [], essays = {}, dates = {}, byRate = false, student = null } = {}) {
  const scores = student && testScores(student);
  const mine = scores && { ...student, satScore: scores.sat ?? undefined, actScore: scores.act ?? undefined };
  const chosenSet = new Set(chosen || []);
  const known = (programs || []).filter(program => program?.name);
  const extra = [...chosenSet].filter(name => !known.some(program => program.name === name)).map(name => ({ name }));
  return [...known, ...extra].map(program => {
    const essay = essays?.[program.name];
    const holds = [...list(program.riskFlags), ...list(program.evidenceGaps)];
    const due = dates?.[program.name];
    const rate = number(program.admitRate);
    const group = byRate ? rateGroup(rate) : null;
    const school = mine && knownSchool(program.name);
    const read = school ? scoredFit(mine, school) : { fit: number(program.fitIndex ?? program.fit), tier: program.tier, tierLabel: program.tierLabel };
    // A tier with no fit behind it says nothing, so it is not shown.
    const rated = read.fit != null || read.tier === 'locked';
    return {
      name: program.name,
      fit: byRate ? null : read.fit,
      tier: byRate ? group?.key || null : (rated && read.tier) || null,
      tierLabel: byRate ? group?.label || null : (rated && read.tierLabel) || null,
      locked: program.tier === 'locked',
      chosen: chosenSet.has(program.name),
      helps: [...new Set(list(program.fitDrivers).map(plain))],
      holds: [...new Set(holds.filter(item => item !== UNVERIFIED).map(plain))],
      unverified: holds.includes(UNVERIFIED),
      admitRate: rate,
      admitRateSource: program.admitRateSource ? sourceName(program.admitRateSource) : null,
      selectivity: program.selectivityLabel || null,
      money: program.scholarshipNote || null,
      explanation: byRate ? schoolNote(program) : program.fitExplanation || plain(program.notes) || null,
      due: isDate(due) ? due : null,
      draftWords: words(essay?.text),
    };
  }).sort((a, b) => Number(a.locked) - Number(b.locked) || (byRate ? (a.admitRate ?? 101) - (b.admitRate ?? 101) : (b.fit ?? -1) - (a.fit ?? -1)) || a.name.localeCompare(b.name));
}

// The short list: the best two of each level, then the best of what is left.
export function startingRows(rows = [], size = 6) {
  const taken = new Map();
  const first = rows.filter((row) => {
    const count = (taken.get(row.tier) || 0) + 1;
    taken.set(row.tier, count);
    return count <= 2;
  }).slice(0, size);
  const picked = new Set([...first, ...rows.filter((row) => !first.includes(row)).slice(0, size - first.length)]);
  return rows.filter((row) => picked.has(row));
}

// A reason most schools share says nothing about any one of them, so it is said
// once and left out of the rows.
export function sharedReasons(rows = []) {
  const shared = (key) => {
    const counts = new Map();
    for (const row of rows) for (const text of row[key]) counts.set(text, (counts.get(text) || 0) + 1);
    return rows.length < 3 ? [] : [...counts].filter(([, count]) => count > rows.length / 2).map(([text, count]) => ({ text, count }));
  };
  const helps = shared('helps');
  const holds = shared('holds');
  const without = (items, common) => items.filter(text => !common.some(item => item.text === text));
  return { helps, holds, rows: rows.map(row => ({ ...row, helps: without(row.helps, helps), holds: without(row.holds, holds) })) };
}

// What most schools still need, as one sentence: the things to get first, then
// anything that was saved as a sentence of its own.
export function workOnLine(holds = []) {
  const things = [];
  const rest = [];
  for (const { text } of holds) {
    const test = /^(gmat|gre|lsat|mcat|sat|act|ielts|toefl)(?: score)?$/i.exec(text.trim());
    if (test) {
      const name = test[1].toUpperCase();
      things.unshift(`${/^(LSAT|MCAT|SAT|ACT|IELTS)$/.test(name) ? 'an' : 'a'} ${name} score`);
    } else if (text === 'No recommender confirmed yet') things.push('a confirmed recommender');
    else rest.push(text);
  }
  const first = things.length > 1 ? `${things.slice(0, -1).join(', ')} and ${things.at(-1)}` : things[0];
  return [first, ...rest].filter(Boolean).map(text => `${text.replace(/[.]+$/, '')}.`).join(' ');
}

const join = (...values) => [...new Set(values.flatMap(list))].join('; ') || null;

const FACTS = [
  ['professional', 'Work', f => join(f.experience.currentRole && [f.experience.currentRole, f.experience.currentCompany].filter(Boolean).join(', '), f.experience.workYears != null && `${f.experience.workYears} years of work`)],
  ['leadership', 'Leadership', f => join(f.leadership.leadershipScope, f.leadership.teamSize != null && `Team of ${f.leadership.teamSize}`, f.leadership.ledProjects)],
  ['careerProgression', 'Career progression', (f, p) => join(p.careerProgression || p.progression || p.promotions)],
  ['achievementsImpact', 'Result', f => join(f.experience.achievements, f.experience.quantifiedImpact)],
  ['research', 'Research', f => join(f.research.researchExperience)],
  ['publications', 'Publications', f => join(f.research.publications)],
  ['testScore', 'Test score', f => (f.testing.testScore != null ? [f.testing.testType, f.testing.testScore].filter(Boolean).join(' ') : null)],
  ['academic', 'Studies', (f, p) => join(p.education, p.academicRecord, p.degrees, (p.gpa ?? p.GPA) && `GPA ${p.gpa ?? p.GPA}`)],
  ['goalClarity', 'Goal', f => join(f.narrative.careerGoal)],
  ['narrative', 'Why this degree', (f, p) => join(p.whyDegree, p.whyMBA, p.mbaMotivation, p.degreeMotivation)],
  ['recommenders', 'Recommenders', f => join(f.recommenders.strongestRecommenders)],
  ['internationalExposure', 'International experience', f => join(f.experience.internationalExposure, f.experience.internationalCountries)],
  ['community', 'Community', (f, p) => join(p.community, p.communityActivities, p.communityInvolvement, p.activities, p.extracurriculars)],
];

// The scores the school-fit estimate reads (lib/matching-engine.js).
const USED_BY_FIT = new Set(['testScore', 'academic', 'professional', 'achievementsImpact', 'leadership', 'narrative', 'goalClarity', 'recommenders', 'internationalExposure', 'community']);

const flat = text => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();

// "In your CV" only when the saved words are really there.
function inCv(value, cvText) {
  const cv = flat(cvText);
  if (!cv) return false;
  return value.split('; ').some(part => {
    const text = flat(part);
    if (/^\d+ years of work$/.test(text) || /^team of \d+$/.test(text)) return false;
    const needle = text.replace(/^(gpa|gmat|gre) /, '');
    return needle.length >= 3 && cv.includes(needle.slice(0, 60));
  });
}

// What fills the biggest holes first: what the fit estimate and schools lean on.
const GAP_ORDER = ['testScore', 'academic', 'professional', 'goalClarity', 'narrative', 'achievementsImpact', 'leadership', 'recommenders'];
const gapRank = gap => (gap.dimension ? 0 : 100) + (GAP_ORDER.indexOf(gap.key) + 1 || GAP_ORDER.length + 1);

export function profileView({ profile = {}, scores = null, cvText = '', programs = [] } = {}) {
  const p = profile || {};
  if (!p.category) return { facts: [], gaps: [] };
  const facts = normalizeProfileFacts(p, scores || {});
  const labels = Object.fromEntries((getCandidateKpiSchema(p)?.kpis || []).map(([key, label]) => [key, label]));
  const fitRan = (programs || []).some(program => program?.scoreDetails?.deterministicApplied);
  const rows = FACTS.map(([key, label, read]) => ({ key, label, value: read(facts, p), dimension: labels[key] || null }))
    .filter(row => row.value || row.dimension);
  return {
    facts: rows.filter(row => row.value).map(row => ({
      ...row,
      score: row.dimension ? number(scores?.[row.key]) : null,
      source: inCv(row.value, cvText) ? 'Your CV' : null,
      usedIn: fitRan && row.dimension && USED_BY_FIT.has(row.key) ? 'School fit' : null,
    })),
    gaps: rows.filter(row => !row.value).map(row => ({ key: row.key, label: row.label, dimension: row.dimension, usedIn: fitRan && row.dimension && USED_BY_FIT.has(row.key) ? 'School fit' : null }))
      .sort((a, b) => gapRank(a) - gapRank(b)),
  };
}
