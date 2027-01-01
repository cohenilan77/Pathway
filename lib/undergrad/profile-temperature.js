// Deterministic Undergraduate scoring engine (Grade 9-12 aware).
//
// Grade 9-10 candidates get a "development" score (Profile Temperature):
// potential, habits, early evidence, interests, direction, activity
// exploration. Missing SAT/ACT, final essays, a locked university list, or a
// locked major must never be treated as weaknesses at this stage.
//
// Grade 11-12 candidates get an admissions-readiness score (Preliminary /
// Application Readiness): academic strength, testing, activities impact,
// leadership, course difficulty, recommenders, service and awards. This is
// still never an admission probability.
//
// Scoring here is 100% deterministic code — no model call decides a score.
import {
  undergradGradeNumber,
  undergradProfileStage,
  undergradInterestCluster,
  undergradBaseline,
  isUndergradExploring,
} from '../undergrad-profile.js';
import { getCandidateKpiWeights } from '../candidate-kpi-schemas.js';
import { readGrades } from '../grades.js';
import { admissionTest, allScores } from '../test-scores.js';

const HELPER_TEXT_DEVELOPMENT = 'This is not an admissions chance. It measures how strong your profile is becoming for your stage.';
const HELPER_TEXT_ADMISSIONS = 'This is coaching guidance, not an admissions guarantee.';

export const DEVELOPMENT_WEIGHTS = {
  academicFoundation: 25,
  curiosityInterests: 18,
  activityExploration: 18,
  initiativeHabits: 14,
  directionFit: 10,
  testingAwareness: 5,
  narrativeSeeds: 5,
  profileCompleteness: 5,
};

// What the profile is worth before any application is written. Essays, the
// school list and the choice of major belong to later steps. The weights are
// this app's own judgement and are kept with the other degrees' weights.
export const ADMISSIONS_WEIGHTS = getCandidateKpiWeights({}, 'Undergraduate');

const GRADE_CONFIG = {
  9: { mode: 'development', label: 'Profile Temperature', stage: 'discovery', universityListMode: 'explore', universityListTitle: 'Schools to Explore' },
  10: { mode: 'development', label: 'Profile Temperature', stage: 'exploratory', universityListMode: 'early-fit', universityListTitle: 'Early Fit List' },
  11: { mode: 'preliminary', label: 'Preliminary Readiness', stage: 'preliminary', universityListMode: 'preliminary', universityListTitle: 'Preliminary Shortlist' },
  12: { mode: 'application', label: 'Application Readiness', stage: 'application', universityListMode: 'application', universityListTitle: 'Application Portfolio' },
};

const UNKNOWN_GRADE_CONFIG = { mode: 'development', label: 'Profile Temperature', stage: 'discovery', universityListMode: 'explore', universityListTitle: 'Schools to Explore' };

function has(value) {
  return Array.isArray(value) ? value.length > 0 : !!value;
}

function clamp(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function detail(score, reason, evidence, confidence = 'medium') {
  if (score == null) return { score: null, reason, evidence, confidence: 'low', incomplete: true };
  return { score: clamp(score), reason, evidence, confidence, incomplete: false };
}

export function undergradGradeConfig(profile = {}) {
  const grade = undergradGradeNumber(profile);
  return grade ? (GRADE_CONFIG[grade] || UNKNOWN_GRADE_CONFIG) : UNKNOWN_GRADE_CONFIG;
}

// ── Grade 9-10: development dimensions ──────────────────────────────────────

function academicFoundation(profile, evidence) {
  const gpa = evidence?.academics?.gpa ?? profile.gpa ?? null;
  const transcript = evidence?.academics?.transcriptStrength || profile.transcriptStrength || profile.grades;
  if (gpa != null) {
    const score = gpa >= 3.7 ? 88 : gpa >= 3.4 ? 76 : gpa >= 3.0 ? 62 : 45;
    return detail(score, `Grades show a ${gpa >= 3.7 ? 'strong' : gpa >= 3.0 ? 'developing' : 'early-stage'} academic foundation.`, 'GPA / grades', 'high');
  }
  if (transcript) return detail(60, 'Academic record is recorded but not yet a full transcript.', 'Reported grades', 'medium');
  return detail(null, 'Grades have not been shared yet — add your latest report card or transcript.', 'No grades on file', 'low');
}

function curiosityInterests(profile) {
  const clusters = undergradInterestCluster(profile);
  if (clusters.length >= 3) return detail(85, 'A clear cluster of interests spans several subjects or activities.', 'Interest clusters', 'high');
  if (clusters.length >= 1) return detail(65, 'At least one genuine interest area is emerging.', 'Interest clusters', 'medium');
  return detail(null, 'Interests are still open — share subjects or activities you enjoy.', 'No interests recorded yet', 'low');
}

function activityExploration(profile, evidence) {
  const activities = evidence?.activities?.activities || [];
  const strongest = evidence?.activities?.strongestActivity || profile.strongestActivity;
  if (activities.length >= 3 || (activities.length >= 1 && strongest)) return detail(80, 'Multiple activities show healthy early exploration.', 'Activity list', 'high');
  if (activities.length >= 1 || strongest) return detail(60, 'At least one activity has been tried so far.', 'Activity list', 'medium');
  return detail(null, 'No activities recorded yet — trying a few clubs, sports, or projects builds this dimension.', 'No activities on file', 'low');
}

function initiativeHabits(profile, evidence) {
  const leadershipEvidence = has(evidence?.leadership?.impactEvidence) || evidence?.leadership?.managedPeople || has(evidence?.leadership?.ledProjects) || known(profile.leadership || profile.leadershipEvidence);
  const awards = has(evidence?.activities?.awards) || known(profile.awardsProjects || profile.awards || profile.projects);
  if (leadershipEvidence && awards) return detail(85, 'Ownership and initiative are backed by projects or recognition.', 'Leadership and projects/awards', 'high');
  if (leadershipEvidence || awards) return detail(65, 'Early initiative is showing through leadership or a project/award.', 'Leadership or projects/awards', 'medium');
  return detail(null, 'No initiative evidence yet — a small project, award, or leadership moment will build this.', 'No initiative evidence yet', 'low');
}

function directionFit(profile) {
  const clusters = undergradInterestCluster(profile);
  const exploring = isUndergradExploring(profile);
  if (!exploring && clusters.length) return detail(75, 'A possible direction is forming and lines up with recorded interests.', 'Pathway direction', 'medium');
  if (clusters.length) return detail(55, 'Direction is still open, but interests give useful early signal.', 'Interest clusters', 'medium');
  return detail(null, 'Direction has not been explored yet — comparing a few possible paths helps here.', 'No direction signal yet', 'low');
}

function testingAwareness(profile, evidence) {
  const known_ = has(evidence?.testing?.testScore != null ? [1] : []) || known(profile.tests || profile.testingPlan || profile.testScore);
  // Missing SAT/ACT at this stage is never a weakness — awareness of the
  // future testing path is all that is measured, so the floor stays neutral.
  if (known_) return detail(75, 'There is early awareness of a future testing plan.', 'Testing plan', 'medium');
  return detail(55, 'No testing plan yet — this is expected at this stage and is not a weakness.', 'No testing plan yet', 'low');
}

function narrativeSeeds(profile, evidence) {
  const seeds = known(profile.narrativeSeeds || profile.storyStrength) || has(evidence?.narrative?.storyStrength ? [1] : []) || known(profile.careerGoal || profile.goals);
  if (seeds) return detail(70, 'Early story material — moments, values, or projects — is being collected.', 'Narrative seeds', 'medium');
  return detail(null, 'No narrative seeds yet — start noting moments and interests that matter to you.', 'No narrative seeds yet', 'low');
}

function profileCompletenessScore(profile) {
  const baseline = undergradBaseline(profile);
  const checks = Object.values(baseline.checks);
  const known_ = checks.filter(Boolean).length;
  const pct = checks.length ? known_ / checks.length : 0;
  if (pct >= 0.8) return detail(85, 'Most baseline profile fields are complete.', 'Profile baseline', 'high');
  if (pct >= 0.4) return detail(60, 'A good share of baseline profile fields are complete.', 'Profile baseline', 'medium');
  return detail(null, 'Baseline profile fields are still mostly missing.', 'Profile baseline incomplete', 'low');
}

function known(value) {
  if (value === 0 || value === false) return true;
  if (Array.isArray(value)) return value.some(known);
  if (value && typeof value === 'object') return Object.values(value).some(known);
  return value != null && !/^\s*(?:|unknown|n\/a|not sure|tbd)\s*$/i.test(String(value));
}

// ── Grade 11-12: admissions-readiness dimensions ────────────────────────────

const NONE = /^\s*(?:none|no|not yet|nothing(?: yet)?|nobody(?: yet)?)[\s.!]*$/i;
const saysNone = value => value === false || (typeof value === 'string' && NONE.test(value)) || (Array.isArray(value) && value.length > 0 && value.every(saysNone));
const has_ = value => known(value) && !saysNone(value) && !/^\s*skip\s*$/i.test(String(value));

function academicStrength(profile, evidence) {
  const read = evidence?.academics?.gpa != null ? evidence.academics
    : readGrades(profile.gpa, null, true) || readGrades(profile.usualGrades === 'Skip' ? '' : profile.usualGrades, null, true) || {};
  const { gpa } = read;
  if (gpa != null) {
    const score = gpa >= 3.85 ? 90 : gpa >= 3.65 ? 80 : gpa >= 3.35 ? 68 : gpa >= 3 ? 55 : 35;
    return detail(score, read.gpaEstimated ? `Your grades are ${read.gpaWritten}.` : `GPA ${gpa} falls in the deterministic academic band.`, 'GPA', 'high');
  }
  const transcript = evidence?.academics?.transcriptStrength || profile.transcriptStrength;
  if (transcript) return detail(55, 'Transcript strength is recorded without a numeric GPA.', 'Transcript strength', 'medium');
  return detail(null, 'Grades or transcript strength have not been confirmed.', 'No academic evidence', 'low');
}

function courseDifficulty(profile) {
  const said = String(profile.courseDifficulty || '').trim();
  if (/^my school has none/i.test(said)) return detail(null, 'Harder classes are not offered at this school.', 'Student answer', 'high');
  if (/hardest|most demanding|very (?:hard|rigorous)/i.test(said)) return detail(90, 'You take the hardest classes your school has.', 'Student answer', 'high');
  if (/\bsome\b|\ba few\b/i.test(said)) return detail(70, 'You take some of the harder classes.', 'Student answer', 'high');
  if (/regular|standard|normal|\bnone\b/i.test(said)) return detail(45, 'You take regular classes so far.', 'Student answer', 'high');
  const text = [said, profile.curriculum, profile.subjects].flat().filter(Boolean).join(', ');
  const harder = (text.match(/\bAP\b|\bhonou?rs\b|\bIB\b|\bHL\b|\bA[- ]?levels?\b|\badvanced\b|\b5 units?\b/gi) || []).length;
  if (/\b(?:IB|international baccalaureate)\b.{0,12}\b(?:diploma|DP)\b|\bA[- ]?levels?\b/i.test(text) || harder >= 4) return detail(85, 'You take several of the harder classes.', 'Subjects', 'medium');
  if (harder) return detail(70, 'You take some of the harder classes.', 'Subjects', 'medium');
  return detail(null, 'We do not know yet how hard your classes are.', 'No course information', 'low');
}

function testingScore(profile, evidence) {
  const found = admissionTest(allScores(profile), ['SAT', 'ACT', 'GMAT', 'GRE']) || {};
  const testType = found.testType || evidence?.testing?.testType || profile.testType;
  const score = found.testScore ?? evidence?.testing?.testScore ?? null;
  if (score == null) return detail(null, 'A testing score has not been confirmed yet.', 'No test score', 'low');
  const bands = { SAT: [1450, 1300, 1100], ACT: [33, 29, 24] }[String(testType || '').toUpperCase()];
  if (!bands) return detail(60, `${testType || 'Test'} ${score} is recorded but has no v1 benchmark.`, 'Test score', 'medium');
  const value = score >= bands[0] ? 88 : score >= bands[1] ? 75 : score >= bands[2] ? 60 : 42;
  return detail(value, `${testType} ${score} falls in the deterministic testing band.`, 'Test score', 'high');
}

function activitiesImpact(profile, evidence) {
  const activities = evidence?.activities?.activities || [];
  const strongest = evidence?.activities?.strongestActivity || profile.strongestActivity;
  const years = evidence?.activities?.depthYears ?? Number(String(strongest || activities[0] || '').match(/\b(\d{1,2})\s*(?:years?|yrs?)\b/i)?.[1] || NaN);
  if (years >= 2 || (activities.length >= 2 && strongest)) return detail(85, 'Activities show sustained depth and measurable involvement.', 'Activity depth', 'high');
  if (activities.length >= 1 || strongest) return detail(60, 'Activities are present but sustained depth is not established.', 'Activity list', 'medium');
  if (evidence?.activities?.activitiesExplicitlyNone || saysNone(profile.activities)) return detail(35, 'You have no activity yet. One you enjoy is enough to start.', 'Student answer', 'high');
  return detail(null, 'Activity evidence with depth has not been provided.', 'No activity depth evidence', 'low');
}

function leadershipReadiness(profile, evidence) {
  const lead = evidence?.leadership || {};
  if (lead.managedPeople || lead.teamSize > 0 || has(lead.impactEvidence) || has(lead.ledProjects)) {
    return detail(has(lead.impactEvidence) ? 85 : 68, 'Leadership ownership is recorded.', 'Leadership evidence', 'medium');
  }
  const said = profile.leadership || profile.leadershipEvidence;
  if (has_(said)) {
    return /\b(?:captain|president|founder|founded|started|head|editor|organi[sz]ed|led|leader|chair)\b/i.test(JSON.stringify(said))
      ? detail(68, 'Leadership ownership is recorded.', 'Leadership evidence', 'medium')
      : detail(55, 'Some leadership signal exists but scope is unclear.', 'Leadership signal', 'medium');
  }
  if (lead.explicitlyNone || saysNone(said)) return detail(35, 'You have not led anything yet. Start with one small thing.', 'Student answer', 'high');
  return detail(null, 'Leadership evidence has not been provided.', 'No leadership evidence', 'low');
}

function recommenderReadiness(profile, evidence) {
  const r = evidence?.recommenders || {};
  if (r.directEvaluatorConfirmed && /specific|strong|concrete/i.test(String(r.evidenceSpecificity || ''))) return detail(88, 'An adult who knows your work well can recommend you.', 'Student answer', 'high');
  if (r.directEvaluatorConfirmed) return detail(70, 'A teacher can recommend you. Help them get to know your work.', 'Student answer', 'medium');
  if (has(r.strongestRecommenders) || has_(profile.recommenders)) return detail(55, 'Someone can recommend you, but does not know your work well yet.', 'Student answer', 'medium');
  if (r.explicitlyNone || saysNone(profile.recommenders)) return detail(35, 'Nobody can recommend you yet. Get to know one teacher well.', 'Student answer', 'high');
  return detail(null, 'We do not know yet who could recommend you.', 'No recommender', 'low');
}

function serviceAwards(profile, evidence) {
  const awards = evidence?.activities?.awards || [];
  const said = [profile.serviceAwards, profile.volunteering, profile.community].filter(has_);
  const years = evidence?.activities?.volunteeringYears ?? Number(JSON.stringify(said).match(/\b(\d{1,2})\s*(?:years?|yrs?)\b/i)?.[1] || NaN);
  if (years >= 2 || /\b(?:national|international)\b/i.test(JSON.stringify([awards, said]))) return detail(88, 'Your service or awards stand out.', 'Service and awards', 'high');
  if (said.length || awards.length) return detail(65, 'You have some service or an award.', 'Service and awards', 'medium');
  if (evidence?.activities?.serviceExplicitlyNone || saysNone(profile.serviceAwards)) return detail(35, 'No service or award yet. One regular thing is enough.', 'Student answer', 'high');
  return detail(null, 'We do not know yet about service or awards.', 'No service or awards', 'low');
}

// ── Shared scoring machinery ─────────────────────────────────────────────────

function weightedScore(scoreDetails, weights) {
  let weightSum = 0;
  let total = 0;
  for (const [key, weight] of Object.entries(weights)) {
    const value = scoreDetails[key];
    if (value && Number.isFinite(value.score)) {
      total += value.score * weight;
      weightSum += weight;
    }
  }
  return weightSum ? clamp(total / weightSum) : null;
}

function rankedStrengthsWeaknesses(scoreDetails, weights) {
  const ranked = Object.keys(weights)
    .map(key => [key, scoreDetails[key]])
    .filter(([, value]) => value && Number.isFinite(value.score))
    .sort((a, b) => b[1].score - a[1].score);
  const strengths = ranked.filter(([, v]) => v.score >= 65).slice(0, 5).map(([, v]) => v.reason);
  const weaknesses = ranked.slice().reverse().filter(([, v]) => v.score <= 60).slice(0, 5).map(([, v]) => v.reason);
  return { strengths, weaknesses };
}

const TASK_RULES = {
  academicFoundation: 'Add latest grades or transcript.',
  academicStrength: 'Add latest grades or transcript.',
  activityExploration: 'Choose one activity to deepen this semester.',
  directionFit: 'Compare 2–3 possible major directions.',
  testingAwareness: 'Create a testing plan.',
  testing: 'Create a testing plan.',
  courseDifficulty: 'Ask your school which harder classes you can take.',
  activitiesImpact: 'Choose one activity to deepen this semester.',
  leadership: 'Lead one small thing.',
  recommenders: 'Get to know one teacher who could recommend you.',
  serviceAwards: 'Pick one way to help others and keep it up.',
};

function tasksFromGaps(scoreDetails, weights) {
  const tasks = [];
  for (const key of Object.keys(weights)) {
    const value = scoreDetails[key];
    if (value && (value.incomplete || value.score <= 55) && TASK_RULES[key]) tasks.push(TASK_RULES[key]);
  }
  return [...new Set(tasks)].slice(0, 6);
}

function missingFieldsFrom(scoreDetails) {
  return Object.entries(scoreDetails).filter(([, v]) => v.incomplete).map(([key]) => key);
}

export function scoreDevelopmentProfile(profile = {}, evidence = {}) {
  const scoreDetails = {
    academicFoundation: academicFoundation(profile, evidence),
    curiosityInterests: curiosityInterests(profile),
    activityExploration: activityExploration(profile, evidence),
    initiativeHabits: initiativeHabits(profile, evidence),
    directionFit: directionFit(profile),
    testingAwareness: testingAwareness(profile, evidence),
    narrativeSeeds: narrativeSeeds(profile, evidence),
    profileCompleteness: profileCompletenessScore(profile),
  };
  const overall = weightedScore(scoreDetails, DEVELOPMENT_WEIGHTS);
  const { strengths, weaknesses } = rankedStrengthsWeaknesses(scoreDetails, DEVELOPMENT_WEIGHTS);
  return {
    overall,
    scoreDetails,
    strengths: strengths.length ? strengths : ['A baseline profile is available for deterministic review.'],
    weaknesses: weaknesses.length ? weaknesses : ['More evidence will sharpen this over time — no urgent gaps at this stage.'],
    tasks: tasksFromGaps(scoreDetails, DEVELOPMENT_WEIGHTS),
    missingFields: missingFieldsFrom(scoreDetails),
    helperText: HELPER_TEXT_DEVELOPMENT,
  };
}

export function scoreAdmissionsProfile(profile = {}, evidence = {}) {
  const scoreDetails = {
    academicStrength: academicStrength(profile, evidence),
    courseDifficulty: courseDifficulty(profile),
    activitiesImpact: activitiesImpact(profile, evidence),
    testing: testingScore(profile, evidence),
    leadership: leadershipReadiness(profile, evidence),
    recommenders: recommenderReadiness(profile, evidence),
    serviceAwards: serviceAwards(profile, evidence),
  };
  const overall = weightedScore(scoreDetails, ADMISSIONS_WEIGHTS);
  const { strengths, weaknesses } = rankedStrengthsWeaknesses(scoreDetails, ADMISSIONS_WEIGHTS);
  return {
    overall,
    scoreDetails,
    strengths: strengths.length ? strengths : ['A baseline profile is available for deterministic review.'],
    weaknesses: weaknesses.length ? weaknesses : ['More verified evidence is needed to sharpen the assessment.'],
    tasks: tasksFromGaps(scoreDetails, ADMISSIONS_WEIGHTS),
    missingFields: missingFieldsFrom(scoreDetails),
    helperText: HELPER_TEXT_ADMISSIONS,
  };
}

export function undergradScoreLabel(profile = {}) {
  return undergradGradeConfig(profile).label;
}

export function undergradUniversityListMode(profile = {}, scoreResult) {
  const config = undergradGradeConfig(profile);
  return scoreResult?.universityListMode || config.universityListMode;
}

export function shouldRunUniversityMatching(profile = {}, scoreResult = {}) {
  const grade = undergradGradeNumber(profile);
  const config = undergradGradeConfig(profile);
  const overall = scoreResult?.overall ?? scoreResult?.scores?.overall;
  const baseline = undergradBaseline(profile);

  if (grade === 9) {
    return { run: true, mode: 'explore', title: 'Schools to Explore', reason: 'Grade 9 always sees an inspiration-only exploration list.' };
  }
  if (grade === 10) {
    return { run: true, mode: 'early-fit', title: 'Early Fit List', reason: 'Grade 10 always sees soft exploratory school examples.' };
  }
  if (grade === 11) {
    const run = (overall != null && overall >= 50) || (baseline.checks.academic && (baseline.checks.pathwayType || baseline.checks.interests));
    return { run, mode: 'preliminary', title: 'Preliminary Shortlist', reason: run ? 'Grade 11 profile has enough academics and direction for a preliminary shortlist.' : 'Grade 11 profile needs more academic or direction evidence before a shortlist.' };
  }
  if (grade === 12) {
    const criticallyIncomplete = !baseline.checks.academic && !baseline.checks.activities && !baseline.checks.interests;
    return { run: !criticallyIncomplete, mode: 'application', title: 'Application Portfolio', reason: criticallyIncomplete ? 'Grade 12 profile is critically incomplete for an application portfolio.' : 'Grade 12 profile supports an application portfolio.' };
  }
  return { run: true, mode: config.universityListMode, title: config.universityListTitle, reason: 'Grade is unknown; defaulting to an exploration-only list.' };
}

export function scoreUndergradProfile(profile = {}, evidence = {}) {
  const grade = undergradGradeNumber(profile);
  const config = undergradGradeConfig(profile);
  const stage = undergradProfileStage(profile);
  const isDevelopment = config.mode === 'development';
  const result = isDevelopment ? scoreDevelopmentProfile(profile, evidence) : scoreAdmissionsProfile(profile, evidence);
  const confidence = grade == null ? 'low' : (result.overall == null ? 'low' : result.missingFields.length <= 2 ? 'high' : 'medium');
  const missingFields = grade == null ? [...new Set([...result.missingFields, 'grade'])] : result.missingFields;

  const scores = { overall: result.overall };
  for (const [key, value] of Object.entries(result.scoreDetails)) scores[key] = value.score;

  return {
    track: 'Undergraduate',
    mode: config.mode,
    label: config.label,
    stage: config.stage || stage,
    universityListMode: config.universityListMode,
    universityListTitle: config.universityListTitle,
    overall: result.overall,
    scores,
    scoreDetails: result.scoreDetails,
    strengths: result.strengths,
    weaknesses: result.weaknesses,
    tasks: result.tasks,
    missingFields,
    confidence,
    helperText: result.helperText,
  };
}
