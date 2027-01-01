// How strong a person is, next to how hard a school is to enter.
//
// 1. Every degree has its own parts and weights, below. Grades and tests come
//    first, then work or research, then recommenders and what is done outside
//    class. A part that is not known is left out, not counted as weak.
// 2. The result leads the order of schools. It never sets or changes a level,
//    and it does not say that a given school cares about a given part.
// 3. A missing must-have is asked for. Until then the order is a first guess.
// The numbers are this app's own judgement.
import { normalizeProfileFacts } from '../profile-facts.js';
import { getCandidateKpiWeights } from '../candidate-kpi-schemas.js';
import { degreeKey } from '../degrees.js';
import { scoreCandidateKPIs } from '../kpi-engine.js';
import { studentFigures } from '../level.js';
import { comparableScore } from '../test-scores.js';

// The most that closeness adds to, or takes from, a school's place in the list.
const CLOSENESS = { mba: 25, undergraduate: 15 };
// Schools this near are all a good match, so a list keeps some range.
const NEAR = 6;
const SPAN = 40;
// One tapped answer is a claim, not evidence.
const SAID_ONLY = 70;

// The weights the dashboard score uses, under the matcher's own names.
const SHARED = { academicStrength: 'grades', academic: 'grades', testing: 'test', testScore: 'test', professional: 'work' };
const weightsOf = track => Object.fromEntries(Object.entries(getCandidateKpiWeights({}, track)).filter(([, weight]) => weight > 0).map(([part, weight]) => [SHARED[part] || part, weight]));
export const STRENGTH = {
  undergraduate: weightsOf('Undergraduate'), mba: weightsOf('MBA'), llm: weightsOf('LLM'), masters: weightsOf('Graduate'), phd: weightsOf('Postgraduate / Doctoral'),
  // Degrees that choose in a way of their own.
  emba: { work: 30, leadership: 20, grades: 15, achievementsImpact: 12, careerProgression: 10, recommenders: 13 },
  mpp: { grades: 40, test: 10, work: 20, recommenders: 15, achievementsImpact: 15 },
  jd: { grades: 40, test: 40, recommenders: 10, work: 10 },
  md: { grades: 40, test: 35, recommenders: 15, research: 10 },
};
const MUST = {
  undergraduate: ['grades', 'test'], mba: ['grades', 'test', 'work'], emba: ['work', 'grades'], llm: ['grades'], masters: ['grades'],
  mpp: ['grades'], jd: ['grades', 'test'], md: ['grades', 'test'], phd: ['grades', 'research'],
};
const NAME = { grades: 'grades', test: 'test score', work: 'years of work', research: 'research' };
const REST = { courseDifficulty: 'course difficulty', activitiesImpact: 'activities', leadership: 'leadership', recommenders: 'recommenders', serviceAwards: 'service and awards' };
export const PART_NAMES = [...Object.values(NAME), ...Object.values(REST)];

const between = (points, value) => {
  if (value <= points[0][0]) return points[0][1];
  for (let at = 1; at < points.length; at += 1) {
    const [x1, y1] = points[at - 1]; const [x2, y2] = points[at];
    if (value <= x2) return y1 + ((value - x1) / (x2 - x1)) * (y2 - y1);
  }
  return points.at(-1)[1];
};
const GRADES = [[1.5, 8], [2, 20], [2.5, 34], [3, 50], [3.5, 68], [3.85, 86], [4, 94]];
const SAT = [[800, 15], [1000, 36], [1150, 50], [1300, 68], [1450, 84], [1550, 95]];
const ACT = [[14, 15], [19, 36], [23, 50], [28, 68], [33, 84], [35, 95]];
// Graduate tests, the GMAT on its older scale.
const GMAT = [[500, 25], [600, 45], [650, 57], [700, 72], [730, 85], [760, 94]];
const GRE = [[290, 20], [305, 42], [315, 57], [325, 75], [332, 90]];
const LSAT = [[145, 20], [155, 45], [162, 60], [168, 75], [173, 90]];
const MCAT = [[495, 25], [505, 50], [511, 65], [517, 80], [522, 92]];
const SCALES = { undergraduate: { SAT, ACT }, jd: { LSAT, GRE }, md: { MCAT } };
const WORK = [[0, 15], [2, 42], [4, 62], [6, 72], [10, 78]];
// By the share of applicants a college admits.
const DEMAND = [[4, 96], [15, 84], [30, 70], [50, 57], [70, 45], [85, 32], [98, 22]];

function testPoints(tests, key) {
  const points = Object.entries(SCALES[key] || { GMAT, GRE }).filter(([test]) => tests[test]).map(([test, scale]) => between(scale, comparableScore(tests[test]) ?? tests[test].testScore));
  return points.length ? Math.max(...points) : null;
}

// How much a class has, by its typical test score. What a program asks for at least is not used: a
// floor does not say how hard it is to get in.
export function demandOf(program = {}) {
  if (program.medianSAT != null) return between(SAT, program.medianSAT);
  if (program.medianACT != null) return between(ACT, program.medianACT);
  if (program.avgGMAT != null) return between(GMAT, program.avgGMAT);
  return program.avgGRE != null ? between(GRE, program.avgGRE) : null;
}

// Someone well known helps only when they have seen the person's work.
const KNOWN_NAME = /\b(?:famous|well[- ]known|renowned|nobel|minister|president|senator|ambassador|ceo|founder)\b/i;

// { ready, needs, known, toAdd } for a person. `ready` is null when too little is
// known to put schools in order by it: no grades, or for an MBA fewer than two
// of grades, a test and years of work.
export function readinessOf(profile = {}, figures = studentFigures(profile)) {
  const key = profile.category === 'Undergraduate' ? 'undergraduate' : degreeKey(profile);
  const undergraduate = key === 'undergraduate';
  const facts = normalizeProfileFacts(profile, {}, {});
  const { scoreDetails } = scoreCandidateKPIs(facts, profile);
  const year = Number(String(profile.grade ?? '').replace(/\D/g, ''));
  const known = {
    grades: figures.gpa != null || figures.gradesWritten,
    // Too early for a test, or none is needed.
    test: Object.keys(figures.tests).some(test => !/^(?:IELTS|TOEFL)$/.test(test)) || figures.noTest || (undergraduate && year > 0 && year < 11),
    work: figures.workYears != null,
    research: Number.isFinite(scoreDetails.research?.score),
  };
  const needs = (MUST[key] || []).filter(part => !known[part]).map(part => NAME[part]);
  const weights = STRENGTH[key] || STRENGTH.masters;
  const soft = Object.keys(weights).filter(part => !['grades', 'test', 'work'].includes(part));
  // "Not sure yet" says neither that there is someone nor that there is nobody.
  const named = [profile.recommenders, profile.recommenderStatus].flat().map(item => (typeof item === 'string' ? item : JSON.stringify(item ?? ''))).join(' ');
  const unsure = part => part === 'recommenders' && /^\s*(?:not sure|i don['’]?t know)/i.test(named);
  const points = {
    grades: figures.gpa == null ? null : between(GRADES, figures.gpa),
    test: testPoints(figures.tests, key),
    work: figures.workYears == null ? null : between(WORK, figures.workYears),
  };
  for (const part of soft) {
    const detail = scoreDetails[part];
    if (!Number.isFinite(detail?.score) || unsure(part)) continue;
    points[part] = detail.evidence === 'Student answer' ? Math.min(SAID_ONLY, detail.score) : detail.score;
    if (part === 'recommenders' && points[part] > 70 && KNOWN_NAME.test(named)) points[part] = Math.min(95, points[part] + 7);
  }
  const scored = Object.keys(weights).filter(part => points[part] != null);
  // Classes that are not offered are not something to add.
  const toAdd = !undergraduate ? [] : soft.filter(part => scoreDetails[part] && !Number.isFinite(scoreDetails[part].score) && scoreDetails[part].evidence !== 'Student answer')
    .sort((a, b) => weights[b] - weights[a]).slice(0, 3).map(part => REST[part]);
  const firm = ['grades', 'test', 'work'].filter(part => points[part] != null);
  const enough = key === 'mba' ? firm.length >= 2 : key === 'emba' ? points.work != null : points.grades != null;
  const total = scored.reduce((sum, part) => sum + weights[part], 0);
  return {
    ready: enough ? scored.reduce((sum, part) => sum + points[part] * weights[part], 0) / total : null,
    needs, known: scored.filter(part => soft.includes(part)).length, toAdd, tested: points.test != null, unread: figures.gradesWritten,
  };
}

// How hard a school is to get into, from its admit rate and its class average.
// Null when neither is known.
export function asksOf(rate, demand = null) {
  const parts = [rate == null ? null : between(DEMAND, rate), demand].filter(value => value != null);
  return parts.length ? parts.reduce((sum, value) => sum + value, 0) / parts.length : null;
}

// What a school's place in the list gains or loses. Nothing when either side is
// not known: a rank or a name is not used in its place.
export function closeness(ready, asks, key = 'undergraduate') {
  if (ready == null || asks == null) return 0;
  return CLOSENESS[key] * (1 - 2 * Math.min(1, Math.max(0, Math.abs(ready - asks) - NEAR) / SPAN));
}

export const ASKS_NOTE = 'Where a program says what grades it asks for, I show them. That is the least they want, so meeting it sets no level.';
const listed = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
// What decided a list, and what is still missing, in plain sentences.
export function readinessNotes({ needs, ready, known, toAdd = [], tested, unread }, programs = []) {
  const rated = programs.filter(program => program.admitRate != null).length;
  const typical = programs.some(program => program.avgGMAT != null || program.avgGRE != null || program.avgGPA != null);
  // The least a program wants, shown as it says it.
  if (!rated && !typical && programs.some(program => program.asks)) return [ASKS_NOTE];
  // With nothing to hold a profile against, asking for more would promise a
  // change that does not come.
  if (!rated && !typical) return programs.length ? ['I hold no entry figures for these, so grades, tests and the rest of your profile set no level yet.'] : [];
  if (!rated) {
    return [needs.length ? `To see your level at the schools I hold scores for, add: ${listed(needs)}.` : '', ready != null && known ? 'The rest of your profile helped set the order.' : ''].filter(Boolean);
  }
  return [
    needs.length ? `Add this first, it counts most: ${listed(needs)}.` : '',
    unread ? 'I could not compare your grades, so write them as a GPA if you can.' : '',
    ready != null && tested && !needs.length ? (rated < programs.length ? 'Your grades and test score set the levels for US colleges.' : 'Your grades and test score set the levels.') : '',
    ready != null && known && !needs.length && !toAdd.length ? 'The rest of your profile helped set the order.' : '',
    ready != null && !needs.length && toAdd.length ? `To sort your list better, tell me about: ${listed(toAdd)}. Then ask for a new list.` : '',
  ].filter(Boolean);
}
