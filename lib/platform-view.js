// Rows for the Schools and Profile screens of the platform shell. Everything
// shown comes from saved data. Where nothing is saved the value is null, and
// the screen says so.
import { normalizeProfileFacts } from './profile-facts.js';
import { getCandidateKpiSchema } from './candidate-kpi-schemas.js';

// Added to any programme without official figures. It says nothing about the
// candidate, so it is shown as a note on the row and not as a weakness.
const UNVERIFIED = 'Official benchmark data needs verification.';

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

// Best fit first; schools the candidate is not eligible for come last.
export function schoolRows({ programs = [], chosen = [], essays = {}, dates = {} } = {}) {
  const chosenSet = new Set(chosen || []);
  const known = (programs || []).filter(program => program?.name);
  const extra = [...chosenSet].filter(name => !known.some(program => program.name === name)).map(name => ({ name }));
  return [...known, ...extra].map(program => {
    const essay = essays?.[program.name];
    const holds = [...list(program.riskFlags), ...list(program.evidenceGaps)];
    const due = dates?.[program.name];
    return {
      name: program.name,
      fit: number(program.fitIndex ?? program.fit),
      tier: program.tier || null,
      tierLabel: program.tierLabel || null,
      locked: program.tier === 'locked',
      chosen: chosenSet.has(program.name),
      helps: [...new Set(list(program.fitDrivers))],
      holds: [...new Set(holds.filter(item => item !== UNVERIFIED))],
      unverified: holds.includes(UNVERIFIED),
      admitRate: number(program.admitRate),
      admitRateSource: program.admitRateSource || null,
      selectivity: program.selectivityLabel || null,
      explanation: program.fitExplanation || program.notes || null,
      due: isDate(due) ? due : null,
      draftWords: words(essay?.text),
    };
  }).sort((a, b) => Number(a.locked) - Number(b.locked) || (b.fit ?? -1) - (a.fit ?? -1) || a.name.localeCompare(b.name));
}

// The school list saved with one date changed; an empty date removes it.
export function withSchoolDate(dates, name, value) {
  const next = { ...(dates || {}) };
  if (isDate(value)) next[name] = value;
  else delete next[name];
  return next;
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
    gaps: rows.filter(row => !row.value).map(row => ({ key: row.key, label: row.label, dimension: row.dimension })),
  };
}
