import { normalizeProfileFacts } from './profile-facts.js';
import { assessScoringConfidence, missingPromptFor, scoreCandidateKPIs } from './kpi-engine.js';
import { balanceMbaPortfolio, scoreProgramFit } from './matching-engine.js';
import { normalizeProgramList } from './program-normalizer.js';
import { buildCandidateFacts, buildComplementaryQuestion, isAdvanceRequest, isKnown, isSchoolListRequest } from './candidate-facts.js';
import { getCandidateKpiSchema } from './candidate-kpi-schemas.js';

export const KPI_VERSION = 'v2';

// Candidate-facing prompts for REQUIRED facts (schema.requiredFacts). Distinct
// from the KPI-key prompts in kpi-engine.js — required facts use their own
// field names (workYears, whyMBA, …), not KPI keys.
const REQUIRED_FACT_PROMPTS = {
  workYears: 'your total years of work experience, with role dates',
  leadershipEvidence: 'one concrete leadership example — your role, scope, and result',
  careerProgression: 'how your responsibilities or title have grown over time',
  achievementsImpact: 'one measurable achievement or impact (numbers, scale, or outcome)',
  whyMBA: 'why an MBA, and why now',
  postMbaGoal: 'the role and sector you are targeting right after the program',
  academic: 'your GPA or transcript strength',
  degree: 'the specific degree or program you are targeting',
  goalClarity: 'your specific post-degree role or academic goal',
  narrative: 'your motivation and the story connecting your background to your goal',
  research: 'your research, thesis, or analytical project experience',
  researchDirection: 'the research problems or questions you want to work on',
  recommenders: 'who your recommenders are and what each can attest to',
  currentRole: 'your current role',
  grade: 'your current grade',
  curriculum: 'your curriculum',
  subjects: 'your main subjects',
  activities: 'your main activities and their depth',
};

function requiredFactPrompt(field) {
  return REQUIRED_FACT_PROMPTS[field] || String(field || '').replace(/([A-Z])/g, ' $1').toLowerCase().trim();
}

function joinNaturally(items) {
  const list = items.filter(Boolean);
  if (list.length <= 1) return list.join('');
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(', ')}, and ${list[list.length - 1]}`;
}

// Does this KPI confirmation key now carry real evidence in the given facts?
// Keys are KPI keys from kpiResult.confirmationsNeeded (academic, testScore,
// professional, …); the mapping follows the field names buildCandidateFacts /
// normalizeProfileFacts already use.
function factHasEvidence(key, facts = {}) {
  switch (key) {
    case 'academic':
      return facts.gpa != null || isKnown(facts.academic) || isKnown(facts.transcriptStrength) || isKnown(facts.education) || isKnown(facts.grades);
    case 'testScore':
      return facts.testScore != null || facts.gmat != null || facts.gre != null
        || facts.sat != null || facts.act != null || facts.testOptional === true || isKnown(facts.tests);
    case 'professional':
      return facts.workYears != null || isKnown(facts.currentRole) || isKnown(facts.currentCompany) || isKnown(facts.roles);
    case 'leadership':
      return isKnown(facts.leadershipEvidence) || facts.managedPeople != null || isKnown(facts.leadership);
    case 'careerProgression':
      return isKnown(facts.careerProgression);
    case 'achievementsImpact':
      return isKnown(facts.achievementsImpact) || isKnown(facts.achievements);
    case 'internationalExposure':
      return isKnown(facts.internationalExposure);
    case 'community':
      return isKnown(facts.community) || isKnown(facts.volunteering);
    case 'research':
      return isKnown(facts.research) || isKnown(facts.researchExperience) || isKnown(facts.thesis) || isKnown(facts.methods);
    case 'publications':
      return isKnown(facts.publications);
    case 'facultyFit':
      return isKnown(facts.facultyFit) || isKnown(facts.researchDirection);
    case 'recommenders':
      return isKnown(facts.recommenders);
    case 'activities':
      return isKnown(facts.activities) || isKnown(facts.strongestActivity);
    case 'volunteering':
      return isKnown(facts.volunteering) || isKnown(facts.community);
    case 'awards':
      return isKnown(facts.awards);
    case 'narrative':
      return isKnown(facts.narrative) || isKnown(facts.whyMBA) || isKnown(facts.whyNow);
    case 'goalClarity':
      return isKnown(facts.goalClarity) || isKnown(facts.postMbaGoal) || isKnown(facts.goals) || isKnown(facts.careerGoal);
    default:
      return isKnown(facts[key]);
  }
}

function fieldGainedEvidence(key, next, prev) {
  return factHasEvidence(key, next) && !factHasEvidence(key, prev);
}

// Resolve which of the previously-asked confirmations the incoming turn has
// actually ANSWERED. A field counts as answered when either (a) the new turn's
// extraction now carries evidence the previous facts lacked, or (b) the
// candidate explicitly confirmed or denied it in text (an explicit denial is
// also an answer — schemas: confirmedAbsent may score low). A bare
// "ok"/"continue"/"next"/empty reply resolves NOTHING.
const ANSWER_KEYWORDS = {
  recommenders: /recommend|referee|reference letter/i,
  testScore: /\b(gmat|gre|lsat|toefl|ielts|test[- ]optional)\b/i,
  community: /volunteer|community|club|charity|non-?profit|mentor/i,
  narrative: /why (?:an? |the |this )?(?:mba|degree|program|masters?)|why now/i,
  goalClarity: /\bgoal\b|after (?:the|my|an?) (?:mba|degree|program|masters?)|post-?(?:mba|degree)/i,
  internationalExposure: /international|abroad|overseas|cross-border|languages?/i,
  careerProgression: /promot|progression|responsibilit/i,
  achievementsImpact: /achiev|impact|measurabl/i,
  leadership: /\bled\b|leadership|managed|team of/i,
  academic: /\bgpa\b|transcript|grades?\b/i,
};

// Free-text answers the structured extractor does not cover. Stored on the
// profile so the scorer credits them instead of treating the KPI as empty.
export function captureConfirmationAnswers(profile = {}, pending = [], message = '') {
  const text = String(message || '').trim();
  if (!text || !pending.length) return profile;
  const sentences = text.split(/(?<=[.!?\n])\s+/).map(s => s.trim()).filter(Boolean);
  const next = { ...profile };
  if (pending.includes('recommenders') && !isKnown(next.recommenders)) {
    const hit = sentences.filter(s => ANSWER_KEYWORDS.recommenders.test(s));
    if (hit.length && !/\b(no|without|do not have|don't have)\b.{0,35}recommend/i.test(text)) next.recommenders = [hit.join(' ').slice(0, 400)];
  }
  return next;
}

export function resolveAnsweredConfirmations({ pendingConfirmations, latestMessage, candidateFacts, previousFacts }) {
  if (!pendingConfirmations?.length) return [];
  const msg = String(latestMessage || '').trim();
  const explicitYes = /\b(yes|correct|that's right|thats right|confirmed|exactly|right)\b/i.test(msg);
  const explicitNo = /\b(no|never|i (?:don't|do not|didn't|did not) have|not really|none|skip|nothing else|n\/a)\b/i.test(msg);
  // The candidate plainly addressed the topic, even if the extractor could
  // not turn the sentence into structured evidence: do not ask it again.
  const addressed = key => ANSWER_KEYWORDS[key]?.test(msg) && msg.length > 12;
  return pendingConfirmations.filter(key =>
    fieldGainedEvidence(key, candidateFacts, previousFacts) || explicitYes || explicitNo || addressed(key));
}

function computeScoredCoverage(scores, profile, candidateType) {
  const schema = getCandidateKpiSchema(profile, candidateType);
  const kpiKeys = (schema?.kpis || []).map(([key]) => key);
  const scored = kpiKeys.filter(key => Number.isFinite(scores?.[key])).length;
  return { scored, total: kpiKeys.length };
}

// One message listing the open KPI questions. Used for every follow-up so
// the candidate always gets a question they can answer, never a status line.
export function buildKpiQuestion(keys = [], { secondRound = false, scoreDetails = {} } = {}) {
  const lineFor = key => {
    const detail = scoreDetails[key];
    // A value that was scored but looks wrong or weak keeps its specific
    // explanation; anything simply missing gets a direct question.
    const specific = detail && detail.needsConfirmation
      && detail.displayReason && !/No evidence recorded|More detail is needed here/i.test(detail.displayReason);
    return specific ? detail.displayReason : missingPromptFor(key);
  };
  const list = keys.map((key, index) => `${index + 1}. ${lineFor(key)}`).join('\n');
  const intro = secondRound
    ? 'I still need these to complete your analysis:'
    : 'Your CV covers most of what I need. To complete your analysis, please answer these:';
  return `${intro}\n${list}\nAnswer what you can. Say "skip" for anything you do not have and I will score it conservatively.`;
}

export function deterministicKpiEnabled(env = process.env) {
  // Staging uses the schema-backed engine by default. It can still be disabled
  // explicitly for diagnostics, but missing configuration must never fall back
  // to the model's legacy seven-KPI payload.
  return String(env.DETERMINISTIC_KPI_ENGINE ?? 'true').toLowerCase() !== 'false';
}

function replaceTag(raw, tag, value) {
  const source = String(raw || '');
  const pattern = new RegExp(`<${tag}>[\\s\\S]*?<\\/${tag}>`, 'i');
  if (!pattern.test(source)) return source;
  return source.replace(pattern, `<${tag}>${JSON.stringify(value)}</${tag}>`);
}

function removeTag(raw, tag) {
  return String(raw || '').replace(new RegExp(`<${tag}>[\\s\\S]*?<\\/${tag}>`, 'gi'), '').trim();
}

function evidenceCount(facts) {
  return [
    facts.academics.gpa != null || !!facts.academics.transcriptStrength,
    facts.testing.testScore != null || facts.testing.testOptional,
    facts.experience.workYears != null,
    facts.experience.achievements.length > 0 || facts.experience.quantifiedImpact.length > 0,
    facts.leadership.managedPeople || facts.leadership.ledProjects.length > 0 || !!facts.leadership.leadershipScope,
    facts.activities.activities.length > 0 || !!facts.activities.strongestActivity,
    facts.research.researchExperience.length > 0 || facts.research.publications.length > 0 || !!facts.research.thesis,
    !!facts.narrative.careerGoal || !!facts.narrative.whyDegree || !!facts.narrative.whyNow,
  ].filter(Boolean).length;
}

export function buildDeterministicAdvisorContext(candidateState = {}) {
  if (!deterministicKpiEnabled()) return '';
  const baseProfile = { ...(candidateState.profile?.candidateFacts || {}), ...(candidateState.profile || {}) };
  const candidateFacts = buildCandidateFacts({
    cvExtraction: candidateState.profileSources?.fileText || candidateState.cvExtraction || {},
    extraText: [candidateState.profileSources?.pastedText, candidateState.profileSources?.additionalText, candidateState.extraText].filter(Boolean).join('\n\n'),
    profileSources: candidateState.profileSources || {},
    messages: candidateState.messages || [],
    profile: baseProfile,
    scores: candidateState.scores || {},
    candidateType: baseProfile.category || baseProfile.degree,
    targetSchools: candidateState.chosenSchools || [],
  });
  const profile = mergeSourcedEvidence(baseProfile, candidateFacts);
  const facts = normalizeProfileFacts(profile, candidateState.scores || {}, { chosenSchools: candidateState.chosenSchools });
  if (evidenceCount(facts) < 2) return '';
  const confidence = assessScoringConfidence(facts);
  if (candidateFacts.needsMatchingFollowUp) {
    return `FAST PROFILE CYCLE — ONE FOLLOW-UP REMAINS. Ask only these matching-critical fields in one compact message: ${JSON.stringify(candidateFacts.nextQuestionFields)}. Do not ask about tests, GPA, recommenders, exceptions, languages, or international history. After this one turn, score with best available evidence.`;
  }
  // readyForScoring alone gates scoring — a high evidence-confidence score
  // must never bypass a candidateFacts-level readiness gap (the previous
  // `confidence !== 'high' && !readyForScoring` check let exactly that slip
  // through).
  if (!candidateFacts.readyForScoring) {
    return `DETERMINISTIC KPI ENGINE (${KPI_VERSION}) — SCORING PENDING.\nKnown facts: ${JSON.stringify({ gpa: facts.academics.gpa, testType: facts.testing.testType, testScore: facts.testing.testScore, workYears: facts.experience.workYears })}\nMissing KPI facts: ${JSON.stringify(confidence.missingFields)}\nDo not finalize or invent a deterministic overall score. Do not ask a generic follow-up here; the authoritative candidateFacts completeness layer supplies the exact missing checklist.`;
  }
  const result = scoreCandidateKPIs(facts, profile);
  return `DETERMINISTIC KPI ENGINE (${KPI_VERSION}) — AUTHORITATIVE CODE-CALCULATED RESULT (${confidence.confidence === 'high' ? 'high confidence' : 'best available evidence'}):\nScores: ${JSON.stringify(result.scores)}\nScore details: ${JSON.stringify(result.scoreDetails)}\nStrengths: ${JSON.stringify(result.strengths)}\nWeaknesses: ${JSON.stringify(result.weaknesses)}\nTasks: ${JSON.stringify(result.tasks)}\nMissing fields: ${JSON.stringify(result.missingFields)}\nMissing KPI questions: ${JSON.stringify(result.missingQuestions)}\nExplain these results when relevant. Do not recalculate, replace, or contradict these scores. If any KPI is missing or awaiting confirmation, ask the candidate for it before treating any score as final. Never present a partial score as a final score. Fit is a readiness index, never an admission probability.`;
}

function withInsightsRaw(raw, insights) {
  return replaceTag(raw, 'INSIGHTS', insights);
}

// A candidate's standardized test score is an objective, source-backed fact.
// If the profile already carries any test signal, keep it; otherwise fill it
// from the deterministic resume/chat extraction so an omitted <PROFILE> echo
// never costs the candidate a score they actually reported. Never bridges soft
// evidence — only the single strongest reported test.
export function mergeSourcedTestScore(profile = {}, candidateFacts = {}) {
  const hasTestSignal = profile.gmat != null || profile.gre != null || profile.sat != null
    || profile.act != null || profile.testScore != null || !!profile.testType
    || profile.tests?.gmat != null || profile.tests?.gre != null
    || profile.standardizedTest?.score != null || profile.testOptional === true;
  if (hasTestSignal) return profile;
  const sourced = {};
  if (candidateFacts.gmat != null) sourced.gmat = candidateFacts.gmat;
  else if (candidateFacts.gre != null) sourced.gre = candidateFacts.gre;
  else if (candidateFacts.sat != null) sourced.sat = candidateFacts.sat;
  else if (candidateFacts.act != null) sourced.act = candidateFacts.act;
  return Object.keys(sourced).length ? { ...profile, ...sourced } : profile;
}

// Evidence the deterministic extraction (buildCandidateFacts) found in the
// candidate's own resume, pasted text, or chat. Anything already in the file
// must be scored from the file: a KPI may only be left "incomplete" (and asked
// about in chat) when neither the profile nor the sources carry it. Each field
// is filled only when the profile has no known value of its own, so a value
// the model or the candidate set explicitly always wins.
const SOURCED_EVIDENCE_FIELDS = [
  'gpa', 'academic', 'education',
  'workYears', 'militaryYears', 'civilianWorkYears', 'currentRole', 'currentCompany', 'companies',
  'careerProgression', 'careerProgressionSource', 'leadershipEvidence', 'achievementsImpact',
  'internationalExposure', 'community',
  'whyMBA', 'whyNow', 'postMbaGoal',
];

export function mergeSourcedEvidence(profile = {}, candidateFacts = {}) {
  const bridged = mergeSourcedTestScore(profile, candidateFacts);
  const sourced = {};
  for (const field of SOURCED_EVIDENCE_FIELDS) {
    if (isKnown(bridged[field])) continue;
    if (isKnown(candidateFacts[field])) sourced[field] = candidateFacts[field];
  }
  return Object.keys(sourced).length ? { ...bridged, ...sourced } : bridged;
}

export function applyDeterministicKpiToResponse(response, { candidateState = {} } = {}) {
  if (!deterministicKpiEnabled() || !response) return response;
  const originalPatch = response.statePatch || {};
  const latestMessage = String(candidateState.message || '').trim();
  const explicitScoringTurn = /refresh analysis|here is my (?:cv|resume)|uploaded (?:cv|resume)|submitted (?:a )?(?:cv|resume)/i.test(latestMessage);
  const relevantTurn = !!(originalPatch.profile || originalPatch.scores || originalPatch.programs || explicitScoringTurn);
  if (!relevantTurn) return response;

  const mergedProfile = { ...(candidateState.profile || {}), ...(originalPatch.profile || {}) };
  const baseProfile = captureConfirmationAnswers(
    { ...(mergedProfile.candidateFacts || {}), ...mergedProfile },
    candidateState.insights?.confirmationsNeeded || [],
    latestMessage,
  );
  const existingScores = { ...(candidateState.scores || {}), ...(originalPatch.scores || {}) };
  const candidateFacts = buildCandidateFacts({
    cvExtraction: candidateState.profileSources?.fileText || candidateState.cvExtraction || {},
    extraText: [candidateState.profileSources?.pastedText, candidateState.profileSources?.additionalText, candidateState.extraText].filter(Boolean).join('\n\n'),
    profileSources: candidateState.profileSources || {},
    messages: candidateState.messages || [],
    profile: baseProfile,
    scores: existingScores,
    candidateType: baseProfile.category || baseProfile.degree,
    targetSchools: originalPatch.chosenSchools || candidateState.chosenSchools || [],
  });
  // Bridge source-extracted evidence onto the profile so scoring credits what
  // the candidate actually put in their resume or chat (test score, GPA, role
  // dates, progression, leadership, achievements) even when the model failed
  // to echo it into its <PROFILE> patch. Only fills fields the profile does not
  // already carry. Evidence found in neither place stays incomplete and is
  // asked about in chat below; it is never scored as zero.
  const profile = mergeSourcedEvidence(baseProfile, candidateFacts);
  const facts = normalizeProfileFacts(profile, existingScores, { chosenSchools: originalPatch.chosenSchools || candidateState.chosenSchools });
  const currentInsights = { ...(candidateState.insights || {}), ...(originalPatch.insights || {}) };
  const confidence = assessScoringConfidence(facts);
  const completeness = profile.profileCompleteness || {};
  const askedFields = new Set(completeness.askedFields || []);
  const profileChecklistExhausted = (completeness.missingFields || []).length > 0
    && completeness.missingFields.every(field => askedFields.has(field));

  // FIX 1b — detect ANSWERED confirmations on this incoming turn. If the
  // previous turn asked confirmations (carried in insights.confirmationsNeeded)
  // and the candidate has since supplied evidence or an explicit yes/no, those
  // fields resolve; a bare "ok"/"continue" resolves nothing. `answeredFields`
  // accumulates across turns and is what actually clears a confirmation — being
  // in `askedFields` no longer does.
  const answeredFields = new Set(completeness.answeredFields || []);
  const confirmationAskCount = { ...(completeness.confirmationAskCount || {}) };
  const priorPending = candidateState.insights?.confirmationsNeeded
    || (originalPatch.insights?.confirmationsNeeded)
    || [];
  const priorMessages = Array.isArray(candidateState.messages) ? candidateState.messages.slice(0, -1) : [];
  const priorProfileBase = { ...(candidateState.profile?.candidateFacts || {}), ...(candidateState.profile || {}) };
  const previousFacts = buildCandidateFacts({
    cvExtraction: candidateState.profileSources?.fileText || candidateState.cvExtraction || {},
    extraText: [candidateState.profileSources?.pastedText, candidateState.profileSources?.additionalText, candidateState.extraText].filter(Boolean).join('\n\n'),
    profileSources: candidateState.profileSources || {},
    messages: priorMessages,
    profile: priorProfileBase,
    scores: candidateState.scores || {},
    candidateType: priorProfileBase.category || priorProfileBase.degree,
    targetSchools: candidateState.chosenSchools || [],
  });
  resolveAnsweredConfirmations({ pendingConfirmations: priorPending, latestMessage, candidateFacts, previousFacts })
    .forEach(key => answeredFields.add(key));
  const answeredFieldsArr = [...answeredFields];

  // FIX 2 — an advance request ("continue"/"next"/"show me schools") must never
  // fast-track past REQUIRED facts. Optional facts can still be skipped; a
  // required-fact gap names exactly what is still needed and stops here — no
  // scores, no programs. The authoritative missing-required list is the freshly
  // computed candidateFacts checklist, not the raw input profile's stale one.
  const missingRequired = candidateFacts.profileCompleteness?.missingFields || [];
  const cfAsked = new Set(candidateFacts.profileCompleteness?.askedFields || []);
  // Once every missing required fact has been asked, candidateFacts.readyForScoring
  // itself opens the gate to best-available — so the guard must stand down to
  // avoid looping. Until then, an advance request is held back.
  const requiredChecklistExhausted = missingRequired.length > 0 && missingRequired.every(field => cfAsked.has(field));
  const advanceRequested = isAdvanceRequest(latestMessage);
  if (advanceRequested && missingRequired.length > 0 && !requiredChecklistExhausted) {
    const need = missingRequired.map(requiredFactPrompt);
    const question = `Before I can score your profile or recommend schools, I still need ${joinNaturally(need)}. Share ${need.length > 1 ? 'those' : 'that'} and I'll continue right away.`;
    const insights = {
      ...currentInsights,
      deterministicKpiEngineFallback: true,
      missingFields: missingRequired,
      deterministicKpiEngine: { enabled: true, version: KPI_VERSION, confidence: confidence.confidence, fallback: true, reason: 'missing_required_facts' },
    };
    const updatedProfile = {
      ...profile,
      profileCompleteness: {
        ...completeness,
        askedFields: [...new Set([...(completeness.askedFields || []), ...missingRequired])],
        answeredFields: answeredFieldsArr,
        confirmationAskCount,
      },
    };
    const statePatch = { ...originalPatch, profile: updatedProfile, insights };
    delete statePatch.scores;
    delete statePatch.programs;
    let raw = removeTag(response.raw, 'SCORES');
    raw = removeTag(raw, 'PROGRAMS');
    raw = withInsightsRaw(raw, insights);
    return {
      ...response,
      raw: question,
      message: question,
      statePatch,
      metadata: {
        ...(response.metadata || {}), deterministicKpiEngine: true, kpiVersion: KPI_VERSION,
        confidence: confidence.confidence, deterministicKpiEngineFallback: true, fallbackUsed: true,
        reason: 'missing_required_facts', missingFields: missingRequired,
      },
    };
  }

  // Advance requests only reach best-available once required facts are present.
  const bestAvailableRequested = (advanceRequested && missingRequired.length === 0)
    || profileChecklistExhausted
    || candidateFacts.readyForScoring;

  // readyForScoring is now a hard blocker on its own: a high evidence-density
  // score (confidence 'high') must never finalize while candidateFacts still
  // has a genuine readiness gap — that was the loophole that let weak/missing
  // KPIs slip through as final results instead of prompting a follow-up.
  if (evidenceCount(facts) < 2 || !candidateFacts.readyForScoring || (confidence.confidence !== 'high' && !bestAvailableRequested)) {
    const missingFields = [...new Set([...facts.evidence.missingFields, ...confidence.missingFields])];
    const pendingKpiResult = scoreCandidateKPIs(facts);
    const previousStrengths = candidateState.strengths?.length ? candidateState.strengths : originalPatch.strengths;
    const previousWeaknesses = candidateState.weaknesses?.length ? candidateState.weaknesses : originalPatch.weaknesses;
    const previousTasks = candidateState.tasks?.length ? candidateState.tasks : originalPatch.tasks;
    const insights = {
      ...currentInsights,
      deterministicKpiEngineFallback: true,
      scoreDetails: pendingKpiResult.scoreDetails,
      missingFields,
      missingQuestions: pendingKpiResult.missingQuestions,
      deterministicKpiEngine: { enabled: true, version: KPI_VERSION, confidence: confidence.confidence, fallback: true, reason: 'missing_kpi_facts' },
    };
    // Do not preserve or emit scores/programs while evidence is incomplete.
    // Persist answeredFields so a confirmation resolved this turn is not lost.
    const gateProfile = {
      ...profile,
      profileCompleteness: { ...completeness, answeredFields: answeredFieldsArr, confirmationAskCount },
    };
    const statePatch = {
      ...originalPatch,
      profile: gateProfile,
      ...(previousStrengths ? { strengths: previousStrengths } : {}),
      ...(previousWeaknesses ? { weaknesses: previousWeaknesses } : {}),
      ...(previousTasks ? { tasks: previousTasks } : {}),
      insights,
    };
    delete statePatch.scores;
    delete statePatch.programs;
    let raw = removeTag(response.raw, 'SCORES');
    raw = removeTag(raw, 'PROGRAMS');
    raw = withInsightsRaw(raw, insights);
    // Ask the one consolidated missing-fields question (never one field at a
    // time) so this function is self-sufficient even for callers that don't
    // also run api/advisor's own candidateFacts gate.
    const question = buildComplementaryQuestion(candidateFacts);
    return {
      ...response,
      raw: question || raw,
      message: question || response.message,
      statePatch,
      metadata: {
        ...(response.metadata || {}), deterministicKpiEngine: true, kpiVersion: KPI_VERSION,
        confidence: confidence.confidence, deterministicKpiEngineFallback: true, fallbackUsed: true,
        reason: 'missing_kpi_facts', missingFields, missingQuestions: pendingKpiResult.missingQuestions,
      },
    };
  }

  const kpiResult = scoreCandidateKPIs(facts, profile);

  // Some KPIs may still come back missing or low-and-weak (LOW_SCORE_THRESHOLD
  // in kpi-engine.js). FIX 1 — a confirmation is only cleared once it lands in
  // `answeredFields`; being asked no longer clears it. We union the freshly
  // computed confirmations with the set still pending from the prior turn (the
  // kpi-engine safety net can score a once-asked KPI, which would otherwise
  // silently drop it from confirmationsNeeded after a single ask), then keep
  // asking — capped at TWO genuine opportunities per field.
  const unresolvedConfirmations = [...new Set([...(kpiResult.confirmationsNeeded || []), ...priorPending])]
    .filter(key => !answeredFields.has(key) && (confirmationAskCount[key] || 0) < 2);

  // First pass (never asked): bundle is fine. Second pass (asked once, still
  // unanswered): ask ONE more time, individually, one field per turn, using the
  // schema's missingPrompt. Fields asked twice fall through to best-available.
  const firstPass = unresolvedConfirmations.filter(key => (confirmationAskCount[key] || 0) === 0);
  const secondPass = unresolvedConfirmations.filter(key => (confirmationAskCount[key] || 0) === 1);
  // Both rounds ask real questions, all at once. Round one covers every
  // open item; round two repeats only what is still unanswered. After two
  // rounds the engine scores what is left conservatively, so no KPI is ever
  // left empty and the candidate is never asked a third time.
  const askKeys = firstPass.length > 0 ? firstPass : secondPass;
  const secondRound = firstPass.length === 0 && secondPass.length > 0;

  // A school-list request that already carries a list is never held back for
  // follow-up questions: the candidate asked to see schools, so show them.
  const schoolListTurn = isSchoolListRequest(latestMessage)
    && Array.isArray(originalPatch.programs) && originalPatch.programs.length > 0;

  if (askKeys.length > 0 && !schoolListTurn) {
    const question = buildKpiQuestion(askKeys, { secondRound, scoreDetails: kpiResult.scoreDetails });
    const nextAskCount = { ...confirmationAskCount };
    askKeys.forEach(key => { nextAskCount[key] = (nextAskCount[key] || 0) + 1; });
    const previousStrengths = candidateState.strengths?.length ? candidateState.strengths : originalPatch.strengths;
    const previousWeaknesses = candidateState.weaknesses?.length ? candidateState.weaknesses : originalPatch.weaknesses;
    const previousTasks = candidateState.tasks?.length ? candidateState.tasks : originalPatch.tasks;
    const insights = {
      ...currentInsights,
      deterministicKpiEngineFallback: true,
      confirmationsNeeded: unresolvedConfirmations,
      deterministicKpiEngine: { enabled: true, version: KPI_VERSION, confidence: confidence.confidence, fallback: true, reason: 'needs_confirmation' },
    };
    const updatedProfile = {
      ...profile,
      profileCompleteness: {
        ...completeness,
        askedFields: [...new Set([...(completeness.askedFields || []), ...askKeys])],
        answeredFields: answeredFieldsArr,
        confirmationAskCount: nextAskCount,
      },
    };
    const statePatch = {
      ...originalPatch,
      profile: updatedProfile,
      ...(previousStrengths ? { strengths: previousStrengths } : {}),
      ...(previousWeaknesses ? { weaknesses: previousWeaknesses } : {}),
      ...(previousTasks ? { tasks: previousTasks } : {}),
      insights,
    };
    delete statePatch.scores;
    delete statePatch.programs;
    let raw = removeTag(response.raw, 'SCORES');
    raw = removeTag(raw, 'PROGRAMS');
    raw = withInsightsRaw(raw, insights);
    return {
      ...response,
      raw: question || raw,
      message: question || response.message,
      statePatch,
      metadata: {
        ...(response.metadata || {}), deterministicKpiEngine: true, kpiVersion: KPI_VERSION,
        confidence: confidence.confidence, deterministicKpiEngineFallback: true, fallbackUsed: true,
        reason: 'needs_confirmation', confirmationsNeeded: unresolvedConfirmations,
      },
    };
  }

  let programs = originalPatch.programs;
  if (Array.isArray(programs)) {
    const calibration = { kpiResult, scores: kpiResult.scores, overallScore: kpiResult.overall };
    programs = normalizeProgramList(programs.map(program => scoreProgramFit({ facts, kpiResult, program })), calibration) || programs;
    if (facts.track === 'MBA') programs = normalizeProgramList(balanceMbaPortfolio(programs), calibration) || programs;
  }
  // FIX 5 — surface how much of the profile was actually scored so a partial
  // score (e.g. 2 of 8 dimensions) never reads as a complete one.
  const scoredCoverage = computeScoredCoverage(kpiResult.scores, profile, baseProfile.category || baseProfile.degree);
  const insights = {
    ...currentInsights,
    scoreDetails: kpiResult.scoreDetails,
    missingFields: kpiResult.missingFields,
    missingQuestions: kpiResult.missingQuestions,
    scoredCoverage,
    deterministicKpiEngineFallback: false,
    confirmationsNeeded: [],
    deterministicKpiEngine: {
      enabled: true,
      version: KPI_VERSION,
      track: kpiResult.track,
      scoredKeys: Object.keys(kpiResult.scores),
      overall: kpiResult.overall,
      scoredCoverage,
      missingQuestions: kpiResult.missingQuestions,
      fallback: false,
      confidence: confidence.confidence === 'high' ? 'high' : 'best_available',
      reason: confidence.confidence === 'high' ? 'high_confidence_scored' : 'candidate_requested_continuation',
    },
  };
  const scoredProfile = {
    ...profile,
    profileCompleteness: { ...completeness, answeredFields: answeredFieldsArr, confirmationAskCount },
  };
  const statePatch = {
    ...originalPatch,
    profile: scoredProfile,
    scores: kpiResult.scores,
    strengths: kpiResult.strengths,
    weaknesses: kpiResult.weaknesses,
    tasks: kpiResult.tasks,
    insights,
    ...(Array.isArray(programs) ? { programs } : {}),
  };
  let raw = response.raw;
  raw = replaceTag(raw, 'SCORES', statePatch.scores);
  raw = replaceTag(raw, 'STRENGTHS', statePatch.strengths);
  raw = replaceTag(raw, 'WEAKNESSES', statePatch.weaknesses);
  raw = replaceTag(raw, 'TASKS', statePatch.tasks);
  raw = replaceTag(raw, 'INSIGHTS', insights);
  if (Array.isArray(programs)) raw = replaceTag(raw, 'PROGRAMS', programs);
  return {
    ...response,
    raw,
    statePatch,
    metadata: {
      ...(response.metadata || {}),
      deterministicKpiEngine: true,
      kpiVersion: KPI_VERSION,
      confidence: confidence.confidence === 'high' ? 'high' : 'best_available',
      scoredKeys: Object.keys(kpiResult.scores),
      overall: kpiResult.overall,
      scoredCoverage,
      missingFields: kpiResult.missingFields,
      missingQuestions: kpiResult.missingQuestions,
      deterministicKpiEngineFallback: false,
      reason: confidence.confidence === 'high' ? 'high_confidence_scored' : 'candidate_requested_continuation',
    },
  };
}
