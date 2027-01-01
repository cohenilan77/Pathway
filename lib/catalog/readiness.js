// How strong a student is, next to how hard a college is to enter.
//
// 1. Must-haves come first: grades and tests, and work or research where the
//    degree rests on them. When one is missing, nothing is put in its place.
// 2. The other required parts (activities, leadership, recommenders and so on)
//    keep their agreed weights and move the result a little, never more than
//    REST_MOVES. Not known is neutral; a confirmed "none" counts a little low.
// 3. The result only orders schools. It never sets or changes a level, and it
//    does not say that a given school cares about a given part.
// The numbers are this app's own judgement.
import { normalizeProfileFacts } from '../profile-facts.js';
import { getCandidateKpiWeights } from '../candidate-kpi-schemas.js';
import { degreeKey } from '../degrees.js';
import { scoreCandidateKPIs } from '../kpi-engine.js';
import { studentFigures } from '../level.js';
import { comparableScore } from '../test-scores.js';

export const REST_MOVES = 8;
// The most that closeness adds to, or takes from, a school's place in the list.
const CLOSENESS = 6;
// Colleges this near are all a good match, so a list keeps some range.
const NEAR = 6;
const SPAN = 40;
const NEUTRAL = 60;
// One tapped answer is a claim, not evidence.
const SAID_ONLY = 70;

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
const WORK = [[0, 15], [2, 42], [4, 62], [6, 72], [10, 78]];
// By the share of applicants a college admits.
const DEMAND = [[4, 96], [15, 84], [30, 70], [50, 57], [70, 45], [85, 32], [98, 22]];

function testPoints(tests) {
  const points = [['SAT', SAT], ['ACT', ACT]].filter(([test]) => tests[test]).map(([test, scale]) => between(scale, comparableScore(tests[test])));
  return points.length ? Math.max(...points) : null;
}

// How much an MBA class has, by its average test score. The admit rate comes
// first where it is known. What a program asks for at least is not used: a
// floor does not say how hard it is to get in.
export function demandOf(program = {}) {
  if (program.avgGMAT != null) return between(GMAT, program.avgGMAT);
  return program.avgGRE != null ? between(GRE, program.avgGRE) : null;
}

// An MBA profile: grades, test and years of work first, then the rest.
function mbaReady(figures, scoreDetails, needs) {
  const weights = getCandidateKpiWeights({}, 'MBA');
  const rest = Object.keys(weights).filter(part => !['academic', 'testScore', 'professional'].includes(part));
  const all = rest.reduce((sum, part) => sum + weights[part], 0);
  const scored = rest.filter(part => Number.isFinite(scoreDetails[part]?.score));
  const moved = scored.reduce((sum, part) => {
    const { score, evidence } = scoreDetails[part];
    return sum + weights[part] * Math.max(-1, Math.min(1, ((evidence === 'Student answer' ? Math.min(SAID_ONLY, score) : score) - NEUTRAL) / 30));
  }, 0) / all * REST_MOVES;
  if (needs.length || figures.gpa == null) return { ready: null, rest: moved, known: scored.length };
  const tests = [['GMAT', GMAT], ['GRE', GRE]].filter(([test]) => figures.tests[test]).map(([test, scale]) => between(scale, comparableScore(figures.tests[test])));
  const must = [[between(GRADES, figures.gpa), weights.academic], [between(WORK, figures.workYears), weights.professional], ...(tests.length ? [[Math.max(...tests), weights.testScore]] : [])];
  return { ready: must.reduce((sum, [points, weight]) => sum + points * weight, 0) / must.reduce((sum, [, weight]) => sum + weight, 0) + moved, rest: moved, known: scored.length };
}

// { ready, needs, rest, toAdd } for a person. `ready` is null when a must-have
// is missing or the degree has no admit rates to hold it against.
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
  if (key === 'mba') return { needs, toAdd: [], ...mbaReady(figures, scoreDetails, needs) };
  if (!undergraduate) return { ready: null, needs, rest: 0, toAdd: [] };

  const weights = getCandidateKpiWeights({}, 'Undergraduate');
  const parts = Object.keys(REST).map(part => [part, scoreDetails[part]]);
  const all = parts.reduce((sum, [part]) => sum + weights[part], 0);
  // "Not sure yet" says neither that there is someone nor that there is nobody.
  const unsure = part => part === 'recommenders' && /^\s*(?:not sure|i don['’]?t know)/i.test([profile.recommenders].flat().join(' '));
  const scored = parts.filter(([part, detail]) => Number.isFinite(detail?.score) && !unsure(part));
  const rest = scored.reduce((sum, [part, detail]) => {
    const score = detail.evidence === 'Student answer' ? Math.min(SAID_ONLY, detail.score) : detail.score;
    return sum + weights[part] * Math.max(-1, Math.min(1, (score - NEUTRAL) / 30));
  }, 0) / all * REST_MOVES;
  // Classes that are not offered are not something to add.
  const toAdd = parts.filter(([, detail]) => detail && !Number.isFinite(detail.score) && detail.evidence !== 'Student answer')
    .sort((a, b) => weights[b[0]] - weights[a[0]]).slice(0, 3).map(([part]) => REST[part]);

  const test = testPoints(figures.tests);
  if (needs.length || figures.gpa == null) return { ready: null, needs, rest, known: scored.length, toAdd, unread: figures.gradesWritten };
  const grades = between(GRADES, figures.gpa);
  const must = test == null ? grades : (grades * weights.academicStrength + test * weights.testing) / (weights.academicStrength + weights.testing);
  return { ready: must + rest, needs, rest, known: scored.length, toAdd, tested: test != null };
}

// What a school's place in the list gains or loses. Nothing when either side is
// not known: a rank or a name is not used in its place.
export function closeness(ready, rate, demand = null) {
  const asks = rate == null ? demand : between(DEMAND, rate);
  if (ready == null || asks == null) return 0;
  return CLOSENESS * (1 - 2 * Math.min(1, Math.max(0, Math.abs(ready - asks) - NEAR) / SPAN));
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
    ready != null && tested ? (rated < programs.length ? 'Your grades and test score set the levels for US colleges.' : 'Your grades and test score set the levels.') : '',
    ready != null && known && !toAdd.length ? 'The rest of your profile helped set the order.' : '',
    ready != null && toAdd.length ? `To sort your list better, tell me about: ${listed(toAdd)}. Then ask for a new list.` : '',
  ].filter(Boolean);
}
