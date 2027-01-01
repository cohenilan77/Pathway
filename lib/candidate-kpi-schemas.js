// What makes a profile, before any application is written. Essays, statements,
// proposals and goals are left out: they are either preferences or part of the
// application itself. The weights are this app's own judgement; no admissions
// office publishes such a formula. Each set adds up to 100. The school
// matcher reads the same weights (lib/catalog/readiness.js).
export const CANDIDATE_KPI_SCHEMAS = {
  Undergraduate: {
    key: 'undergraduate',
    kpis: [
      ['academicStrength', 'Grades', 40], ['testing', 'Tests', 20],
      ['courseDifficulty', 'Course difficulty', 10], ['activitiesImpact', 'Activities', 10],
      ['recommenders', 'Recommenders', 10], ['leadership', 'Leadership', 5], ['serviceAwards', 'Service and awards', 5],
    ],
    requiredFacts: ['grade', 'curriculum', 'academic', 'subjects', 'activities'],
    optionalFacts: ['intendedMajor', 'interestCluster', 'testScore', 'leadershipEvidence', 'community', 'awards', 'narrative', 'targetSchools'],
    extractionFields: ['grade', 'profileStage', 'pathwayType', 'curriculum', 'gpa', 'grades', 'subjects', 'interests', 'interestCluster', 'activities', 'strongestActivity', 'leadershipEvidence', 'awards', 'tests', 'intendedMajor', 'countries', 'universityStyle', 'monthlySnapshots', 'kpiHistory', 'targetSchools'],
    missingQuestionRules: { testScore: 'Ask only when testing is age/grade appropriate.', leadershipEvidence: 'Missing evidence is incomplete, never zero.' },
    scoringRules: { incomplete: 'Exclude unknown dimensions from the weighted denominator.', confirmedAbsent: 'Score low only after explicit confirmation.' },
    evidenceConfidence: { high: 'Transcript or explicit answer', medium: 'CV/activity description', low: 'Inference only' },
  },
  MBA: {
    key: 'mba',
    kpis: [
      ['academic', 'Academic', 25], ['testScore', 'Testing', 25],
      ['professional', 'Professional Experience', 12], ['recommenders', 'Recommenders', 12],
      ['leadership', 'Leadership', 7], ['achievementsImpact', 'Achievements / Impact', 6],
      ['careerProgression', 'Career Progression', 5], ['internationalExposure', 'International Exposure', 4],
      ['community', 'Community / Extracurricular', 4],
    ],
    requiredFacts: ['workYears', 'leadershipEvidence', 'careerProgression', 'achievementsImpact', 'whyMBA', 'postMbaGoal'],
    optionalFacts: ['testScore', 'academic', 'recommenders', 'internationalExposure', 'community', 'targetSchools'],
    extractionFields: ['roles', 'roleStartDate', 'roleEndDate', 'workYears', 'militaryYears', 'civilianWorkYears', 'currentRole', 'currentCompany', 'companies', 'leadershipEvidence', 'careerProgression', 'achievementsImpact', 'gpa', 'gmat', 'gre', 'whyMBA', 'postMbaGoal', 'recommenders', 'internationalExposure', 'community', 'targetSchools'],
    missingQuestionRules: { workYears: 'Ask only when role dates are absent, unclear, or impossible to resolve.', leadershipEvidence: 'Ask once when missing; do not lower the score until absence is confirmed.', targetSchools: 'Before programs, ask whether schools are known or recommendations are wanted.' },
    scoringRules: { incomplete: 'Do not score missing evidence as weak.', confirmedAbsent: 'A confirmed lack of evidence may receive a low score.', schoolFit: 'Never include school fit in the candidate-level KPI score.' },
    evidenceConfidence: { high: 'Dated CV evidence or explicit answer', medium: 'Consistent multi-source evidence', low: 'Single ambiguous inference' },
  },
  Graduate: {
    key: 'graduate',
    kpis: [
      ['academic', 'Academic', 40], ['testScore', 'Testing', 15], ['research', 'Research / Projects', 13],
      ['professional', 'Professional Experience', 12], ['recommenders', 'Recommenders', 12],
      ['achievementsImpact', 'Achievements / Impact', 8],
    ],
    requiredFacts: ['academic', 'degree', 'goalClarity', 'narrative'],
    optionalFacts: ['professional', 'research', 'achievementsImpact', 'testScore', 'recommenders', 'targetSchools'],
    extractionFields: ['degree', 'field', 'gpa', 'coursework', 'projects', 'roles', 'research', 'publications', 'tests', 'goals', 'narrative', 'recommenders', 'targetSchools'],
    missingQuestionRules: { testScore: 'Ask only if required or useful for the target program.', research: 'Treat absent evidence as incomplete until confirmed.' },
    scoringRules: { incomplete: 'Renormalize across evidenced KPIs.', schoolFit: 'Program fit is calculated per school only.' },
    evidenceConfidence: { high: 'Transcript, publication, portfolio, or explicit answer', medium: 'CV evidence', low: 'Inference only' },
  },
  LLM: {
    key: 'llm',
    kpis: [
      // An English test is a condition to meet, so it is shown and asked for but adds nothing.
      ['academic', 'Academic', 45], ['professional', 'Professional Experience', 20], ['recommenders', 'Recommenders', 18],
      ['achievementsImpact', 'Achievements / Impact', 10], ['research', 'Research / Projects', 7], ['englishTest', 'English Test', 0],
    ],
    requiredFacts: ['academic', 'degree', 'goalClarity', 'narrative'],
    optionalFacts: ['professional', 'research', 'achievementsImpact', 'englishTest', 'recommenders', 'targetSchools'],
    extractionFields: ['degree', 'field', 'gpa', 'coursework', 'roles', 'research', 'publications', 'ielts', 'toefl', 'goals', 'narrative', 'recommenders', 'targetSchools'],
    missingQuestionRules: { englishTest: 'Not needed after a law degree taught in English.', research: 'Treat absent evidence as incomplete until confirmed.' },
    scoringRules: { incomplete: 'Renormalize across evidenced KPIs.', schoolFit: 'Program fit is calculated per school only.' },
    evidenceConfidence: { high: 'Transcript or explicit answer', medium: 'CV evidence', low: 'Inference only' },
  },
  'Postgraduate / Doctoral': {
    key: 'phd',
    kpis: [
      ['research', 'Research Experience', 30], ['academic', 'Academic Depth', 30],
      ['recommenders', 'Academic Recommenders', 20], ['publications', 'Publications / Outputs', 10],
      ['testScore', 'Testing', 10],
    ],
    requiredFacts: ['academic', 'research', 'researchDirection', 'recommenders'],
    optionalFacts: ['publications', 'facultyFit', 'potential', 'narrative', 'targetSchools'],
    extractionFields: ['degrees', 'gpa', 'thesis', 'research', 'methods', 'publications', 'researchDirection', 'facultyFit', 'proposal', 'writingSample', 'recommenders', 'targetSchools'],
    missingQuestionRules: { publications: 'No publication found means incomplete, not weak.', facultyFit: 'Ask after research direction is known.' },
    scoringRules: { incomplete: 'Do not invent low research scores from missing documents.', schoolFit: 'Supervisor/program fit is per program, not a top profile KPI.' },
    evidenceConfidence: { high: 'Paper, thesis, proposal, or direct academic evidence', medium: 'CV or explicit answer', low: 'Inference only' },
  },
  'Personal Development': {
    key: 'personal',
    kpis: [
      ['professional', 'Professional Experience', 20], ['leadership', 'Leadership', 15],
      ['achievementsImpact', 'Achievements / Impact', 15], ['goalClarity', 'Goals', 20],
      ['narrative', 'Personal Brand', 15], ['potential', 'Growth Potential', 15],
    ],
    requiredFacts: ['currentRole', 'goalClarity'],
    optionalFacts: ['leadershipEvidence', 'achievementsImpact', 'skills', 'narrative', 'community'],
    extractionFields: ['roles', 'currentRole', 'currentCompany', 'skills', 'leadershipEvidence', 'achievementsImpact', 'goals', 'narrative', 'community'],
    missingQuestionRules: { currentRole: 'Ask only if no current role can be resolved.', leadershipEvidence: 'Missing evidence remains incomplete.' },
    scoringRules: { incomplete: 'Score only evidenced dimensions.', confirmedAbsent: 'Low scores require explicit confirmation.' },
    evidenceConfidence: { high: 'Dated CV evidence or explicit answer', medium: 'Consistent description', low: 'Inference only' },
  },
};

export function resolveCandidateSchemaKey(profile = {}, candidateType) {
  const category = String(profile?.category || '').toLowerCase();
  const degree = String(profile?.degree || profile?.program || profile?.candidateFacts?.degree || profile?.candidateFacts?.program || '').toLowerCase();
  const requested = String(candidateType || profile?.candidateFacts?.selectedCandidateType || '').toLowerCase();
  const combined = `${requested} ${category} ${degree}`;
  if (/undergrad|bachelor|high school/.test(combined)) return 'Undergraduate';
  if (/\bmba\b/.test(`${requested} ${degree}`) || category === 'mba') return 'MBA';
  if (/phd|doctoral|doctorate|postgraduate/.test(combined)) return 'Postgraduate / Doctoral';
  if (/personal development|career development/.test(combined)) return 'Personal Development';
  if (/\bll\.?\s?m\b|master of laws/.test(`${requested} ${degree} ${String(profile?.programType || '').toLowerCase()}`)) return 'LLM';
  return 'Graduate';
}

export function getCandidateKpiSchema(profile = {}, candidateType) {
  return CANDIDATE_KPI_SCHEMAS[resolveCandidateSchemaKey(profile, candidateType)];
}

export function getCandidateKpiWeights(profile = {}, candidateType) {
  const schema = getCandidateKpiSchema(profile, candidateType);
  return Object.fromEntries((schema?.kpis || []).map(([key, , weight]) => [key, Number(weight) || 0]));
}

export function calculateCandidateOverall(scores = {}, profile = {}, candidateType) {
  // A school student's total is worked out by grade, once, in the scoring engine.
  if (resolveCandidateSchemaKey(profile, candidateType) === 'Undergraduate' && scores?.overall != null && Number.isFinite(Number(scores.overall))) {
    return Math.round(Number(scores.overall));
  }
  const weights = getCandidateKpiWeights(profile, candidateType);
  const entries = Object.entries(weights).filter(([key, weight]) => weight > 0 && Number.isFinite(scores?.[key]));
  const totalWeight = entries.reduce((sum, [, weight]) => sum + weight, 0);
  // Scores of another kind, such as a grade 9 or 10 profile, keep their own total.
  if (!totalWeight) return Number.isFinite(Number(scores?.overall)) ? Math.round(Number(scores.overall)) : 0;
  return Math.round(entries.reduce((sum, [key, weight]) => sum + scores[key] * weight, 0) / totalWeight);
}

export function getCandidateKpiDisplayItems(scores = {}, profile = {}, candidateType, scoreDetails = {}) {
  const mbaSignals = ['careerProgression', 'achievementsImpact', 'internationalExposure', 'community']
    .filter(key => Object.prototype.hasOwnProperty.call(scores || {}, key)).length;
  const inferredType = candidateType || (mbaSignals >= 2 && resolveCandidateSchemaKey(profile) === 'Graduate' ? 'MBA' : undefined);
  const schema = getCandidateKpiSchema(profile, inferredType);
  return (schema?.kpis || []).map(([key, label, weight]) => {
    const value = Number.isFinite(scores?.[key]) ? scores[key] : null;
    const detail = scoreDetails?.[key] || {};
    return {
      key,
      label,
      weight,
      value,
      status: value == null ? 'incomplete' : 'scored',
      // Candidate-facing copy only — never the internal `reason` field
      // (logging/debug), which can contain internal scorer jargon.
      reason: value == null ? (detail.displayReason || `More detail is needed on ${label} — your advisor will follow up.`) : undefined,
      missingPrompt: value == null ? detail.missingPrompt : undefined,
    };
  });
}
