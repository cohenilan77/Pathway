import { inLanguage } from '../lib/reply-language.js';
import { allowedPrograms, emptySearches, excludedFrom, honourExclusions } from '../lib/exclusions.js';
import { asksForPlaces, placesKey } from '../lib/school-places.js';
import { rememberSearch, searchedBefore, searchedMessage } from '../lib/places-search.js';
import { statedPlaces } from '../lib/exclusions.js';
import { mbaList } from '../lib/catalog/mba-list.js';
import { FIELD_QUESTION, programList } from '../lib/catalog/program-list.js';
import { lastAsked, changesList, savedLine, statedWishes, withReadBack } from '../lib/stated-wishes.js';
import { essayPlacement } from '../lib/essay-drafts.js';
import { overDailyLimit, requireAiAccess } from '../lib/ai-access.js';
import { isNonAnswer, statedExclusions } from '../lib/intake-reading.js';
import { getUsageSettings } from '../lib/usage.js';
import chatHandler from './chat.js';
import { requestContext, traced } from '../lib/ai-call.js';
import { saveTurnReply } from '../lib/turn-reply.js';
import { withSessionLock } from '../lib/session-lock.js';
import { dropLateWork } from '../lib/clear-session.js';
import { analysisSummary } from '../lib/analysis-summary.js';
import { getAgentArchitecture } from '../lib/agent-architecture.js';
import { getUserData, setUserData } from '../lib/db.js';
import { invokeHandler } from '../lib/handler-invoker.js';
import { makeAdvisorResponse } from '../lib/advisor-contract.js';
import { HybridCoordinator } from '../lib/hybrid-coordinator.js';
import { recordArchitectureEvent } from '../lib/architecture-metrics.js';
import { updateCandidateProfile } from '../lib/agents/tools/update.js';
import { appendMessage } from '../lib/chat.js';
import { recordCandidateActivity } from '../lib/candidate-activity.js';
import { applyDeterministicKpiToResponse, buildDeterministicAdvisorContext, mergeSourcedEvidence } from '../lib/deterministic-kpi-response.js';
import { ANALYSIS_READY_QUESTION, EXPLORE_READY_MESSAGE, isExploring, keptSchoolsReply, withSchoolQuestion } from '../lib/analysis-summary.js';
import { turnLimits } from '../lib/turn-limits.js';
import { createAnthropicClient } from '../lib/anthropic-client.js';
import { checkNotice, NOTICE_SYSTEM } from '../lib/notice.js';
import { goalState } from '../lib/goal.js';
import { correctionReply } from '../lib/story-correction.js';
import { fixedReply } from '../lib/fixed-turns.js';
import { correctionBody } from '../lib/story-card.js';
import { FILE_READ, PROFILE_QUESTIONS } from '../lib/profile-questions.js';
import { GOAL_SAVED, firstWorkQuestion, nextWorkQuestion, noCvStep, onNoCvPath, workField } from '../lib/first-visit.js';
import { DEFERRED } from '../lib/deferred.js';
import { freeAnalysisUsed, freeTrialBlock, hasPlan, journeyOn, noteFreeResult } from '../lib/plans.js';
import { recordUsage } from '../lib/usage.js';
import { buildCandidateFacts, buildComplementaryQuestion, isCvText, isKnown, gapField, isIntakeQuestion, isIntakeDetour, goalCorrection, askAgain, isAskingSomething, timesAsked, isAdvanceRequest, isSchoolListRequest, wantsNewList, asksForNewList, stripStructuredBlocks, workAnswer } from '../lib/candidate-facts.js';
import { mergeCandidateState, shouldRequestProfileUpload } from '../lib/candidate-state.js';
import { LANGUAGES } from '../src/constants.js';
import { responseAttemptsScoring, keepChosenType, keptType } from '../lib/onboarding.js';
import { normalizeProfileFacts } from '../lib/profile-facts.js';
import { scoreCandidateKPIs } from '../lib/kpi-engine.js';
import { isUndergradProfile, recomputeUndergradScores } from '../lib/undergrad/recompute-scores.js';
import { PROGRAM_GENERATION_FAILURE_REPLY, validateProgramList } from '../lib/program-validation.js';
import { publicMessage } from '../lib/user-error.js';

// The specialist (e.g. MatchingAgent) computes the authoritative fresh
// programs/chosenSchools; the AdvisorAgent continuation call that follows is
// only meant to produce user-facing conversational text. Its own statePatch
// (derived from whatever structured blocks its raw reply happens to contain)
// must never silently blank out or downgrade what the specialist already
// computed just because the continuation's reply omitted or under-specified
// those same fields — that gap left the client with no way to receive the
// specialist's fresh state until a page reload re-fetched it from storage.
export function mergeSpecialistWithContinuation(specialistPatch = {}, continuationPatch = {}) {
  const merged = { ...specialistPatch, ...continuationPatch };
  const specialistPrograms = validateProgramList(specialistPatch.programs);
  const continuationPrograms = validateProgramList(continuationPatch.programs);
  if (specialistPrograms.valid && (!continuationPrograms.valid || continuationPrograms.count < specialistPrograms.count)) {
    merged.programs = specialistPrograms.programs;
  }
  const specialistChosen = specialistPatch.chosenSchools;
  const continuationChosen = continuationPatch.chosenSchools;
  const continuationHasChosen = Array.isArray(continuationChosen) && continuationChosen.length > 0;
  if (Array.isArray(specialistChosen) && specialistChosen.length > 0 && !continuationHasChosen) {
    merged.chosenSchools = specialistChosen;
  }
  return merged;
}

function hybridMetadata(metadata = {}, overrides = {}) {
  return {
    routerSource: metadata.routerSource || 'regex_fallback',
    routedAgent: metadata.routedAgent || 'AdvisorAgent',
    executionPlan: metadata.executionPlan || ['AdvisorAgent'],
    primaryAgent: metadata.primaryAgent || 'AdvisorAgent',
    synthesisAgent: metadata.synthesisAgent || null,
    finalAgent: metadata.finalAgent || 'AdvisorAgent',
    fallbackUsed: !!metadata.fallbackUsed,
    latencyMs: Number(metadata.latencyMs || 0),
    ...metadata,
    ...overrides,
  };
}

function safeRoutingDiagnostic({ candidateId, message, metadata }) {
  const rawPreview = String(message || '');
  const messagePreview = /(?:here is|attached|uploaded)[\s\S]{0,50}(?:cv|resume|résumé|transcript)/i.test(rawPreview)
    ? '[candidate document/profile upload]'
    : rawPreview.slice(0, 300);
  const diagnostic = {
    candidateId,
    messagePreview,
    routerSource: metadata.routerSource,
    routedAgent: metadata.routedAgent,
    executionPlan: metadata.executionPlan,
    finalAgent: metadata.finalAgent,
    synthesisAgent: metadata.synthesisAgent,
    latencyMs: metadata.latencyMs,
  };
  console.info('[real-agent-router]', diagnostic);
  return diagnostic;
}

// PRODUCTION HOTFIX (see commit message): the rest of finalizeKpiResponse
// below is a legacy grad/MBA one-shot CV-analysis cascade. It (a) starts
// with applyDeterministicKpiToResponse, which alone deletes statePatch.
// scores/programs whenever evidenceCount/candidateFacts.readyForScoring
// isn't satisfied, and (b) further down gates on undergradBaseline's
// ALL-of-N-fields-known bar (grade + curriculum + gpa + activities +
// pathwayType + geography + testing + ...) before computing scores even
// once, deleting statePatch.scores/programs again on every branch and
// re-injecting a raw `<PROFILE>{...}</PROFILE>` block into the response
// text. The Undergraduate smart agent (lib/agents/UndergradAgent.js) and
// its deterministic school-list hotfix (lib/undergrad/handle-school-list.js)
// already fully own message shaping and already correctly save scores/
// programs/profile facts themselves — this cascade predates both and was
// never scoped away from Undergraduate, so in production it silently
// deleted the school list and progress score this same turn's agent had
// just computed, and leaked exactly the `<PROFILE>` block the 2026-07-09
// hotfix (lib/hybrid-coordinator.js) was meant to eliminate — just at this
// later layer instead. Recompute scores/strengths/weaknesses/tasks live
// from whatever the profile knows right now (profile-temperature.js scores
// partial profiles fine — see weightedScore) and never let this response
// reach any of the legacy machinery below.
function finalizeUndergradKpiResponse(response, candidateState) {
  const mergedProfile = { ...(candidateState?.profile || {}), ...(response?.statePatch?.profile || {}) };
  const kpi = recomputeUndergradScores(mergedProfile, candidateState?.chosenSchools || []);
  return {
    ...response,
    statePatch: {
      ...(response?.statePatch || {}),
      profile: mergedProfile,
      ...kpi,
    },
  };
}

const gapQuestions = new Set([...Object.keys(PROFILE_QUESTIONS), 'workYears', 'achievementsImpact']);
const LIST_RETRY_REPLY = `${PROGRAM_GENERATION_FAILURE_REPLY} → Build my school list now`;

// When the candidate asked something, their answer comes before the next step.
export function answerFirst(raw, message, asked = String(message).includes('?')) {
  if (!asked || isCvText(message)) return '';
  // Saved drafts and results travel as data: they are not edited like prose.
  const kept = String(raw || '').match(/<(ESSAY|INTERVIEW_RESULT)>[\s\S]*?<\/\1>/gi) || [];
  const answer = stripStructuredBlocks(raw, ['PROFILE', 'SCORES', 'STRENGTHS', 'WEAKNESSES', 'TASKS', 'PROGRAMS', 'INSIGHTS', 'CHOSEN_SCHOOLS', 'ESSAY', 'INTERVIEW_RESULT'])
    // The next question follows, so drop the one the model asked itself.
    .split('→')[0].replace(/[^.!?\n]*\?/g, '').trim();
  const text = [...kept, answer].filter(Boolean).join('');
  return text ? `${text}\n\n` : '';
}

// `score` asks for the result, or the question still missing for it, without a model reply.
// Something put off is not evidence.
const withoutDeferred = (facts) => Object.fromEntries(Object.entries(facts || {})
  .filter(([, value]) => ![value].flat().every(item => item === DEFERRED)));

// `thin` ends the questions without a CV: whatever is known now is the result.
async function finalizeKpiResponse(response, candidateState, candidateId, { score, thin } = {}) {
  const isUndergradCandidate = isUndergradProfile(candidateState?.profile) || isUndergradProfile(response?.statePatch?.profile);
  if (isUndergradCandidate) return finalizeUndergradKpiResponse(response, candidateState);

  const modelRaw = response?.raw || '';
  let attemptsScoring = score || responseAttemptsScoring(response);
  let finalized = applyDeterministicKpiToResponse(response, { candidateState });
  const mergedProfile = { ...(candidateState?.profile || {}), ...(finalized?.statePatch?.profile || {}) };
  // Only the candidate's own words set or lift an exclusion, never the model's.
  const priorExcluded = excludedFrom(candidateState?.profile);
  if (priorExcluded) mergedProfile.excludedCountries = priorExcluded;
  else delete mergedProfile.excludedCountries;
  const candidateFacts = buildCandidateFacts({
    cvExtraction: candidateState?.profileSources?.fileText || candidateState?.cvExtraction || mergedProfile?.candidateFacts?.cvExtraction || {},
    extraText: [
      candidateState?.profileSources?.pastedText,
      candidateState?.profileSources?.additionalText,
      candidateState?.extraText,
    ].filter(Boolean).join('\n\n'),
    profileSources: candidateState?.profileSources || mergedProfile?.candidateFacts?.profileSources || {},
    messages: candidateState?.messages || [],
    profile: mergedProfile,
    scores: { ...(candidateState?.scores || {}), ...(finalized?.statePatch?.scores || {}) },
    candidateType: mergedProfile.category || mergedProfile.degree,
    targetSchools: finalized?.statePatch?.chosenSchools || candidateState?.chosenSchools || [],
  });
  if (thin) Object.assign(candidateFacts, { readyForScoring: true, needsMatchingFollowUp: false });
  const nextStatePatch = { ...(finalized?.statePatch || {}) };
  const persistedProfile = {
    ...mergedProfile,
    candidateFacts: {
      ...(mergedProfile.candidateFacts || {}),
      workYears: candidateFacts.workYears,
      militaryYears: candidateFacts.militaryYears,
      civilianWorkYears: candidateFacts.civilianWorkYears,
      currentRole: candidateFacts.currentRole,
      currentCompany: candidateFacts.currentCompany,
      companies: candidateFacts.companies,
      careerProgression: candidateFacts.careerProgression,
      careerProgressionSource: candidateFacts.careerProgressionSource,
      leadershipEvidence: candidateFacts.leadershipEvidence,
      achievementsImpact: candidateFacts.achievementsImpact,
      // Source-extracted academic record: profileSources are only sent on the
      // upload turn, so keep it for later turns the same way as the test score.
      gpa: candidateFacts.gpa ?? mergedProfile?.candidateFacts?.gpa,
      academic: candidateFacts.academic ?? mergedProfile?.candidateFacts?.academic,
      // Objective test score extracted from the resume/chat must survive to
      // later turns (profileSources are only sent on the upload turn). Guarded
      // so a turn without source text can't wipe a previously captured score.
      gmat: candidateFacts.gmat ?? mergedProfile?.candidateFacts?.gmat,
      gre: candidateFacts.gre ?? mergedProfile?.candidateFacts?.gre,
      sat: candidateFacts.sat ?? mergedProfile?.candidateFacts?.sat,
      act: candidateFacts.act ?? mergedProfile?.candidateFacts?.act,
      testScore: candidateFacts.testScore ?? mergedProfile?.candidateFacts?.testScore,
      whyMBA: candidateFacts.whyMBA,
      whyNow: candidateFacts.whyNow,
      postMbaGoal: candidateFacts.postMbaGoal,
      targetCountries: candidateFacts.targetCountries,
      destination: candidateFacts.destination,
      excludedCountries: candidateFacts.excludedCountries,
      schoolChoice: candidateFacts.schoolChoice,
      hasStrongProfileBaseline: candidateFacts.hasStrongProfileBaseline,
      targetSchools: candidateFacts.targetSchools,
      selectedCandidateType: candidateFacts.selectedCandidateType,
      profileSources: candidateState?.profileSources ? {
        hasFileText: !!candidateState.profileSources.fileText,
        hasPastedText: !!candidateState.profileSources.pastedText,
        hasAdditionalText: !!candidateState.profileSources.additionalText,
        targetLanguage: 'English',
        normalizeToEnglish: true,
      } : mergedProfile?.candidateFacts?.profileSources,
      sourceLanguages: candidateFacts.sourceLanguages,
      normalizationLanguage: candidateFacts.normalizationLanguage,
    },
    whyMBA: mergedProfile.whyMBA || candidateFacts.whyMBA,
    whyNow: mergedProfile.whyNow || candidateFacts.whyNow,
    postMbaGoal: mergedProfile.postMbaGoal || candidateFacts.postMbaGoal,
    careerGoal: mergedProfile.careerGoal || candidateFacts.postMbaGoal,
    targetCountries: mergedProfile.targetCountries || candidateFacts.targetCountries,
    destination: mergedProfile.destination || candidateFacts.destination,
    schoolChoice: mergedProfile.schoolChoice || candidateFacts.schoolChoice,
    applicationRound: mergedProfile.applicationRound || candidateFacts.applicationRound,
    profileCompleteness: candidateFacts.profileCompleteness,
  };
  for (const [field, value] of Object.entries(candidateFacts.deferred || {})) persistedProfile[field] ||= value;
  // The answers about what the file left out.
  for (const field of ['grades', 'testType', 'lsat', 'mcat', 'ielts', 'toefl', 'testAnswer', 'testNotNeeded', 'englishAnswer', 'englishNotNeeded', 'recommenders', 'research', 'publications']) {
    if (persistedProfile[field] == null && isKnown(candidateFacts[field])) persistedProfile[field] = candidateFacts[field];
  }
  if (candidateFacts.testType && isKnown(candidateFacts.testScore) && !isKnown(persistedProfile.testScore)) persistedProfile.testScore = candidateFacts.testScore;
  nextStatePatch.profile = persistedProfile;

  const latestUserText = String(candidateState?.message || [...(candidateState?.messages || [])].reverse().find(message => message?.role === 'user')?.text || '');
  const lastSaidText = [...(candidateState?.messages || [])].reverse().find(item => item?.role === 'ai' || item?.role === 'assistant')?.text;
  const gapNext = gapQuestions.has(candidateFacts.nextQuestionFields?.[0]);
  // A new file is read again from the start: what it lacks is asked, then scored.
  const refreshing = (isCvText(latestUserText) && gapNext) || !!gapField(lastSaidText);
  const priorScoresExist = !refreshing && !!(candidateState?.scores && Object.keys(candidateState.scores).length);
  // Someone who asks for something else has not answered yet: reply to that,
  // then ask the same again.
  const lastAiText = [...(candidateState?.messages || [])].reverse().find(item => item?.role === 'ai' || item?.role === 'assistant')?.text;
  const schoolRequest = isSchoolListRequest(latestUserText, lastAiText);
  // A request for schools is acted on, however it is worded.
  const unanswered = !thin && !schoolRequest && (isIntakeDetour(lastAiText, latestUserText)
    || (latestUserText.includes('?') && !isCvText(latestUserText) && isIntakeQuestion(lastAiText)));
  const correction = goalCorrection(lastAiText, latestUserText);
  // Twice is enough: after that the question is left and the next one is asked.
  const askedBack = unanswered && (!!correction || timesAsked(lastAiText, candidateState?.messages) < 2);
  // A reply that answered nothing changes nothing, whatever the model made of it.
  if (unanswered) {
    for (const field of ['postMbaGoal', 'careerGoal', 'goalClarity', 'targetCountries', 'destination']) {
      persistedProfile[field] = candidateState?.profile?.[field];
    }
  }
  const { excludedCountries } = candidateFacts;
  const stated = statedExclusions(latestUserText).length > 0;
  if (excludedCountries && (!unanswered || priorExcluded || stated)) {
    persistedProfile.excludedCountries = excludedCountries;
    if ((priorExcluded || []).join() !== excludedCountries.join()) {
      // The change shows in the readable destination too, and dates the list.
      if ((priorExcluded || stated) && candidateFacts.destination) {
        Object.assign(persistedProfile, { targetCountries: candidateFacts.targetCountries, destination: candidateFacts.destination });
      }
      if (candidateState?.programs?.length) persistedProfile.listOutdated = true;
    }
  }
  if (correction) Object.assign(persistedProfile, { postMbaGoal: correction, careerGoal: correction, goalClarity: correction });
  // A request or a correction repeats the question as it was; an unclear reply
  // gets the choices to tap.
  const repeated = correction || isAskingSomething(latestUserText) ? lastAiText?.split('\n').pop() : null;
  // Where, how long and how much, kept and read back even when something else was asked.
  const wishes = isCvText(latestUserText) ? null : statedWishes(latestUserText, candidateState?.profile, lastAiText);
  if (wishes) {
    if (candidateState?.programs?.length && changesList(wishes, candidateState.profile)) persistedProfile.listOutdated = true;
    Object.assign(persistedProfile, wishes.patch);
  }
  const readBack = [savedLine(wishes), correction && gapField(lastAiText) ? GOAL_SAVED : ''].filter(Boolean).map(line => `${line} `).join('');
  const nextQuestion = askedBack ? repeated || askAgain(lastAiText, latestUserText) : buildComplementaryQuestion(candidateFacts);
  const matchingQuestion = nextQuestion && `${readBack}${isCvText(latestUserText) && gapNext ? `${FILE_READ} ` : ''}${answerFirst(modelRaw, latestUserText, askedBack || latestUserText.includes('?'))}${nextQuestion}`;

  // A source-backed profile gets at most one matching-critical follow-up. Mark
  // those exact fields as asked in the persisted profile so they cannot reopen
  // the gate on a later turn.
  if (!priorScoresExist && (askedBack || candidateFacts.needsMatchingFollowUp) && matchingQuestion) {
    persistedProfile.profileCompleteness = {
      ...persistedProfile.profileCompleteness,
      askedFields: [...new Set([
        ...(persistedProfile.profileCompleteness?.askedFields || []),
        ...(askedBack ? [] : candidateFacts.nextQuestionFields || []),
      ])],
    };
    delete nextStatePatch.scores;
    delete nextStatePatch.programs;
    nextStatePatch.profile = persistedProfile;
    finalized = {
      ...finalized,
      raw: `<PROFILE>${JSON.stringify(persistedProfile)}</PROFILE>${matchingQuestion}`,
      message: matchingQuestion,
      statePatch: nextStatePatch,
      metadata: {
        ...(finalized?.metadata || {}),
        candidateFactsReady: true,
        matchingFollowUpAsked: true,
        profileCompleteness: persistedProfile.profileCompleteness,
      },
    };
    return finalized;
  }

  // If the profile is scoreable, guarantee the five analysis blocks even when
  // the model chose conversational prose. This is the fast value boundary after
  // upload + one direction follow-up; optional unknowns remain tasks.
  if (candidateFacts.readyForScoring && !priorScoresExist) {
    if (!nextStatePatch.scores) {
      const known = mergeSourcedEvidence({ ...(persistedProfile.candidateFacts || {}), ...persistedProfile }, candidateFacts);
      const scoringProfile = thin ? withoutDeferred(known) : known;
      const normalized = normalizeProfileFacts(scoringProfile, {}, { chosenSchools: candidateState?.chosenSchools || [] });
      const kpi = scoreCandidateKPIs(normalized, scoringProfile);
      if (!candidateFacts.targetGeographyKnown) {
        kpi.tasks = [...new Set([...kpi.tasks, 'Confirm target geography to localize the school portfolio.'])].slice(0, 6);
      }
      nextStatePatch.scores = kpi.scores;
      nextStatePatch.strengths = kpi.strengths;
      nextStatePatch.weaknesses = kpi.weaknesses;
      nextStatePatch.tasks = kpi.tasks;
    }
    const blocks = `<PROFILE>${JSON.stringify(persistedProfile)}</PROFILE><SCORES>${JSON.stringify(nextStatePatch.scores)}</SCORES><STRENGTHS>${JSON.stringify(nextStatePatch.strengths || [])}</STRENGTHS><WEAKNESSES>${JSON.stringify(nextStatePatch.weaknesses || [])}</WEAKNESSES><TASKS>${JSON.stringify(nextStatePatch.tasks || [])}</TASKS>`;
    const existingRaw = stripStructuredBlocks(finalized?.raw || '', ['PROFILE', 'SCORES', 'STRENGTHS', 'WEAKNESSES', 'TASKS']);
    const analysisMessage = readBack + answerFirst(modelRaw, latestUserText, latestUserText.includes('?') && !schoolRequest) + (isExploring(persistedProfile) ? EXPLORE_READY_MESSAGE : ANALYSIS_READY_QUESTION);
    if (!schoolRequest) delete nextStatePatch.programs;
    finalized = {
      ...finalized,
      raw: schoolRequest ? `${blocks}${existingRaw}` : `${blocks}${analysisMessage}`,
      message: schoolRequest ? finalized?.message : analysisMessage,
      statePatch: nextStatePatch,
      metadata: {
        ...(finalized?.metadata || {}),
        candidateFactsReady: true,
        bestAvailableScoring: true,
      },
    };
    attemptsScoring = true;
  }

  // Staging's discovery cycle works because completeness checks wait until the
  // advisor actually tries to score or recommend programs. Preserve the warm,
  // one-question-at-a-time onboarding conversation before that boundary.
  if (!attemptsScoring) {
    return {
      ...finalized,
      statePatch: nextStatePatch,
      metadata: {
        ...(finalized?.metadata || {}),
        candidateFactsReady: candidateFacts.readyForScoring,
        programsReady: candidateFacts.readyForPrograms,
        discoveryCycleActive: true,
      },
    };
  }

  if (!thin && shouldRequestProfileUpload({ ...candidateState, profile: persistedProfile })) {
    delete nextStatePatch.scores;
    delete nextStatePatch.programs;
    nextStatePatch.profile = persistedProfile;
    const uploadPrompt = 'Upload or paste your CV/background now. I’ll scan the uploaded file, the first text box, and the additional-text box together, translate every source to English, extract the facts, and then ask only for information genuinely missing.';
    finalized = {
      ...finalized,
      raw: `<PROFILE>${JSON.stringify(persistedProfile)}</PROFILE>${uploadPrompt}`,
      message: uploadPrompt,
      statePatch: nextStatePatch,
      metadata: {
        ...(finalized?.metadata || {}),
        candidateFactsReady: false,
        profileUploadRequested: true,
        profileCompleteness: candidateFacts.profileCompleteness,
      },
    };
  } else if (!candidateFacts.readyForScoring) {
    delete nextStatePatch.scores;
    delete nextStatePatch.programs;
    let raw = stripStructuredBlocks(finalized?.raw || finalized?.message || '', ['SCORES', 'PROGRAMS', 'PROFILE']);
    const question = buildComplementaryQuestion(candidateFacts);
    if (question) {
      persistedProfile.profileCompleteness = {
        ...persistedProfile.profileCompleteness,
        askedFields: [...new Set([
          ...(persistedProfile.profileCompleteness?.askedFields || []),
          ...(candidateFacts.nextQuestionFields || []),
        ])],
      };
      nextStatePatch.profile = persistedProfile;
    }
    // No dead-ends: prefer the deterministic complementary question, else keep
    // the model's own conversational reply, and only fall back to an upload
    // invitation when there is genuinely nothing to show.
    const forwardText = question
      || (raw && raw.trim().length > 24 ? raw.trim() : '')
      || "Upload your CV or paste your background and I'll extract the remaining details automatically — that's the fastest way to finalize your score.";
    raw = `<PROFILE>${JSON.stringify(persistedProfile)}</PROFILE>${forwardText}`;
    finalized = {
      ...finalized,
      raw,
      message: question || finalized?.message,
      statePatch: nextStatePatch,
      metadata: {
        ...(finalized?.metadata || {}),
        candidateFactsReady: false,
        profileCompleteness: candidateFacts.profileCompleteness,
      },
    };
  } else if (!candidateFacts.readyForPrograms) {
    delete nextStatePatch.programs;
    let raw = stripStructuredBlocks(finalized?.raw || finalized?.message || '', ['PROGRAMS']);
    raw = withSchoolQuestion(raw);
    finalized = {
      ...finalized,
      raw,
      statePatch: nextStatePatch,
      metadata: { ...(finalized?.metadata || {}), candidateFactsReady: true, programsReady: false },
    };
  } else {
    finalized = {
      ...finalized,
      statePatch: nextStatePatch,
      metadata: { ...(finalized?.metadata || {}), candidateFactsReady: true, programsReady: true },
    };
  }

  if (finalized?.metadata?.deterministicKpiEngine) {
    const fallback = !!finalized.metadata.deterministicKpiEngineFallback;
    await recordCandidateActivity(candidateId, {
      type: 'scoring',
      label: fallback ? 'Deterministic KPI fallback used' : 'Deterministic KPI scores calculated',
      status: fallback ? 'warning' : 'success',
      agent: 'KpiEngine',
      architecture: 'deterministic',
      detail: fallback ? 'Existing model values were preserved because normalized facts were insufficient.' : `Calculated overall readiness ${finalized.metadata.overall}.`,
      metadata: {
        deterministicKpiEngine: true,
        kpiVersion: finalized.metadata.kpiVersion,
        scoredKeys: finalized.metadata.scoredKeys || [],
        overall: finalized.metadata.overall,
        missingFields: finalized.metadata.missingFields || [],
        confidence: finalized.metadata.confidence,
        reason: finalized.metadata.reason,
        fallback,
      },
    }).catch(() => {});
  }
  return finalized;
}

async function invokeAdvisor(req, bypassRuntimeConfig, candidateState = {}) {
  const headers = { ...(req.headers || {}) };
  if (bypassRuntimeConfig) headers['x-pathway-legacy-bypass'] = '1';
  const deterministicContext = buildDeterministicAdvisorContext(candidateState);
  const baseBody = {
    ...(req.body || {}),
    profile: candidateState.profile || req.body?.profile,
    scores: candidateState.scores || req.body?.scores,
    programs: candidateState.programs || req.body?.programs,
    chosenSchools: candidateState.chosenSchools || req.body?.chosenSchools,
    candidateFacts: candidateState.candidateFacts || candidateState.profile?.candidateFacts || req.body?.candidateFacts,
    profileSources: candidateState.profileSources || req.body?.profileSources,
    cvExtraction: candidateState.cvExtraction || req.body?.cvExtraction,
    extraText: candidateState.extraText || req.body?.extraText,
    // Narrative Coaching v2 (NARRATIVE_COACHING_V2): once locked via
    // NarrativeCoachAgent, every downstream AdvisorAgent turn must see it.
    narrativeText: candidateState.narrativeText || req.body?.narrativeText,
    strategy: candidateState.strategy || req.body?.strategy,
  };
  const body = deterministicContext
    ? { ...baseBody, systemContext: [req.body?.systemContext, deterministicContext].filter(Boolean).join('\n\n') }
    : baseBody;
  // viaAdvisor: the exclusion is applied once, to the finished reply.
  const result = await invokeHandler(chatHandler, { ...req, body, method: 'POST', headers, viaAdvisor: true });
  if (result.statusCode >= 400) return { error: result.payload, statusCode: result.statusCode };
  const raw = keepChosenType(result.payload?.raw || result.payload?.reply || '', baseBody.profile);
  return { response: makeAdvisorResponse({ architecture: 'legacy', agent: 'LegacyAdvisor', raw }) };
}

// Holds the school list to the countries the candidate ruled out, after every
// other rule, so it is right whichever agent or model produced it.
function settleSchoolList(response, state, message) {
  const excluded = response?.statePatch?.profile?.excludedCountries ?? excludedFrom(state.profile);
  const programs = allowedPrograms(state.programs, excluded);
  const settled = enforceSchoolListResponseContract(response, { ...state, programs }, message);
  // A list already saved is checked too when the exclusion is new.
  const added = excluded?.some(place => !excludedFrom(state.profile)?.includes(place));
  const kept = honourExclusions(settled, { excluded, message, saved: added ? state.programs : programs, history: state.messages || [] });
  const honoured = isCvText(message) || gapField(lastSaid(state.messages)) ? keptSchoolsReply(kept, state) : kept;
  // A list built from nothing is made to the countries as they are now.
  const profile = honoured?.statePatch?.profile;
  if (!state.programs?.length && honoured?.statePatch?.programs?.length && profile?.listOutdated) {
    honoured.statePatch.profile = { ...profile, listOutdated: false };
  }
  return honoured;
}

// A list made before the countries changed, or with no school where the candidate
// wants to study, cannot answer a request for a new one, so the turn is run as if
// there were none. So is one asked for anew in so many words. It stays saved
// until replaced.
const rebuildsList = (state, message) => !!(state?.programs?.length
  && ((state.profile?.listOutdated && wantsNewList(message)) || asksForNewList(message) || asksForPlaces(message, state.programs, state.profile)));
const forTurn = (state, message) => (rebuildsList(state, message) ? { ...state, programs: [] } : state);
const LIMIT_NO_SEARCH = 'You have reached your usage limit for this period, so I cannot search for schools again now. Your list is unchanged.';
const LIMIT_KEEPS_LIST = 'You have reached your usage limit for this period, so I cannot build a new school list now. Your earlier list was made before you changed what you want.';

// `conversationId` is the session the turn belongs to. A turn from a session
// that "New session" has since replaced is answered but not saved.
async function persistStatePatch(candidateId, response, request = {}) {
  if (!candidateId || !response?.statePatch || !Object.keys(response.statePatch).length) return;
  await withSessionLock(candidateId, () => savePatch(candidateId, response, request));
}

async function savePatch(candidateId, response, request) {
  const current = (await getUserData(candidateId)) || {};
  const { conversationId } = request;
  if (conversationId && current.sessionId && conversationId !== current.sessionId) return;
  const message = request.message || [...(request.messages || [])].reverse().find(item => item?.role === 'user')?.text;
  if (response.statePatch.programs?.length && asksForPlaces(message, current.programs, current.profile)) {
    await rememberSearch(candidateId, [current.programs, response.statePatch.programs], current.profile);
    response.statePatch.profile = { ...(response.statePatch.profile || current.profile), placesSearched: placesKey(response.statePatch.programs, statedPlaces(current.profile)) };
  }
  const patch = response.statePatch;
  // Feedback on a draft never overwrites it; the tab offers the new text instead.
  const essays = patch.essays && Object.fromEntries(Object.entries(patch.essays)
    .filter(([school, essay]) => essayPlacement({ school, ...essay }, current, message).kind !== 'suggestion'));
  if (patch.programs) {
    console.info('[program-list]', {
      event: 'persist_programs',
      candidateId,
      count: Array.isArray(patch.programs) ? patch.programs.length : 0,
      valid: validateProgramList(patch.programs).valid,
    });
  }
  await setUserData(candidateId, {
    ...current,
    ...patch,
    essays: essays ? { ...(current.essays || {}), ...essays } : current.essays,
    planner: patch.planner ? { ...(current.planner || {}), ...patch.planner } : current.planner,
    interviews: patch.interviews ? { ...(current.interviews || {}), ...patch.interviews } : current.interviews,
    stateVersion: Number(current.stateVersion || 0) + 1,
    updatedAt: Date.now(),
  });
}

const NEEDS_FACTS = new Set(['missing_required_facts', 'missing_kpi_facts']);
const NEED_BACKGROUND_REPLY = 'I need a little more about you before I can build your school list. Upload your CV, or tell me about your education and work so far.';

// Finds out before generating a list whether required facts are missing. The
// list would be withheld without them, after a minute or more of waiting.
async function askBeforeSchoolList(state, message, candidateId) {
  if (!isSchoolListRequest(message) || isUndergradProfile(state.profile)) return null;
  if (validateProgramList(state.programs).count) return null;
  const facts = buildCandidateFacts({
    cvExtraction: state.profileSources?.fileText || state.cvExtraction || state.profile?.candidateFacts?.cvExtraction || {},
    profileSources: state.profileSources || state.profile?.candidateFacts?.profileSources || {},
    messages: state.messages || [], profile: state.profile || {}, scores: state.scores || {},
    candidateType: state.profile?.category || state.profile?.degree,
  });
  // A list the checks would drop is not generated: what it needs is asked
  // instead, one question at a time, each of them skippable.
  const needed = !facts.readyForScoring && buildComplementaryQuestion({ ...facts, schoolListRequested: false, advanceRequested: false });
  if (needed) {
    await Promise.allSettled([
      appendMessage(candidateId, { senderId: candidateId, senderRole: 'candidate', channel: 'advisor', text: message }),
      appendMessage(candidateId, { senderId: 'ai', senderRole: 'ai', text: needed }),
    ]);
    const completeness = state.profile?.profileCompleteness || {};
    const askedFields = [...new Set([...(completeness.askedFields || []), ...facts.nextQuestionFields])];
    return makeAdvisorResponse({ architecture: 'hybrid', agent: 'AdvisorAgent', raw: needed, statePatch: { profile: { ...(state.profile || {}), profileCompleteness: { ...completeness, askedFields } } } });
  }
  const check = applyDeterministicKpiToResponse(
    { raw: '', message: '', statePatch: { profile: state.profile || {} }, metadata: {} },
    { candidateState: state },
  );
  if (!NEEDS_FACTS.has(check.metadata?.reason)) return null;
  const question = NEED_BACKGROUND_REPLY;
  await Promise.allSettled([
    appendMessage(candidateId, { senderId: candidateId, senderRole: 'candidate', channel: 'advisor', text: message }),
    appendMessage(candidateId, { senderId: 'ai', senderRole: 'ai', text: question }),
  ]);
  return makeAdvisorResponse({
    architecture: 'hybrid', agent: 'AdvisorAgent', raw: question,
    statePatch: check.statePatch, metadata: check.metadata,
  });
}

// A graduate list comes from the one school file at once, held to what the person
// asked for. Only for places the file does not reach does the AI still build it.
// What the person already said in the chat and the profile does not hold yet, so
// a list never ignores it or asks for it again. `skipped`: asked, not answered.
function knownForList(state) {
  const profile = { ...(state.profile || {}) };
  const facts = buildCandidateFacts({ cvExtraction: state.profileSources?.fileText || state.cvExtraction || {}, profileSources: state.profileSources || {}, messages: state.messages || [], profile, scores: state.scores || {}, candidateType: profile.category || profile.degree });
  for (const field of ['targetCountries', 'destination', 'excludedCountries']) if (!profile[field]?.length && facts[field]?.length) profile[field] = facts[field];
  let skipped = false;
  const messages = state.messages || [];
  messages.forEach((item, at) => {
    if (item?.role === 'user' || !/\b(?:what|which) (?:research )?(?:field|subject)\b/i.test(String(item?.text || '')) || messages[at + 1]?.role !== 'user') return;
    const answer = String(messages[at + 1].text || '').trim();
    if (isNonAnswer(answer) || isSchoolListRequest(answer) || isCvText(answer)) skipped = true;
    else if (!profile.specialism && !profile.researchField && answer.length < 160 && !answer.includes('?')) profile[profile.category === 'Postgraduate / Doctoral' ? 'researchField' : 'specialism'] = answer;
  });
  // What would firm up a list built from less than everything.
  const complete = facts.selectedCandidateType === 'MBA' && (facts.hasStrongProfileBaseline || facts.profileCompleteness?.evidenceCount >= 3);
  return { profile, skipped, missing: complete ? [] : facts.profileCompleteness?.missingFields || [] };
}

async function listFromCatalog(state, message, candidateId, request) {
  // The answer to the one question a list may need first.
  const answer = !state.programs?.length && !isUndergradProfile(state.profile) && lastSaid(state.messages)?.includes(FIELD_QUESTION) && message.length < 120 && !message.includes('?') ? message.trim() : '';
  if (state.programs?.length || (!answer && !isSchoolListRequest(message, lastSaid(state.messages)))) return null;
  const { profile: known, skipped, missing } = knownForList(state);
  const profile = { ...known, ...(answer && !isNonAnswer(answer) ? { specialism: answer } : {}) };
  let list = mbaList(profile) || programList(profile);
  if (list?.ask) {
    // Asked once: after that the advisor takes over.
    if (answer || skipped || (state.messages || []).some(item => item?.role !== 'user' && String(item?.text || '').includes(FIELD_QUESTION))) return null;
    list = { programs: [], message: FIELD_QUESTION };
  }
  if (!list) return null;
  const made = list.programs.length ? { listOutdated: false, listProvisional: missing } : {};
  let response = makeAdvisorResponse({
    architecture: 'hybrid', agent: 'AdvisorAgent', raw: list.message,
    statePatch: { profile: { ...profile, ...made }, ...(list.programs.length ? { programs: list.programs } : {}) },
    metadata: { catalogList: true, finalAgent: 'SchoolCatalog' },
  });
  // Scores are worked out first when there are none yet.
  if (!Object.keys(state.scores || {}).length) {
    const scored = await finalizeKpiResponse(makeAdvisorResponse({ architecture: 'hybrid', agent: 'AdvisorAgent', raw: '', statePatch: { profile } }), state, candidateId);
    const { scores, strengths, weaknesses, tasks, insights } = scored.statePatch || {};
    if (scores) response = { ...response, statePatch: { ...response.statePatch, profile: { ...scored.statePatch.profile, ...made }, scores, strengths, weaknesses, tasks, insights } };
  }
  await persistStatePatch(candidateId, response, request);
  await Promise.allSettled([
    appendMessage(candidateId, { senderId: candidateId, senderRole: 'candidate', channel: 'advisor', text: message }),
    appendMessage(candidateId, { senderId: 'ai', senderRole: 'ai', text: response.message }),
  ]);
  return response;
}

// The questions after a CV need no AI call: the answer is read directly, and the
// next question or the finished analysis comes back at once.
async function continueIntake(state, message, candidateId) {
  if (isUndergradProfile(state.profile)) return null;
  const lastAi = [...(state.messages || [])].reverse().find(item => item?.role === 'ai' || item?.role === 'assistant');
  if (Object.keys(state.scores || {}).length && !gapField(lastAi?.text)) return null;
  if (message.includes('?') || message.length > 300 || isSchoolListRequest(message, lastAi?.text)) return null;
  if (!isIntakeQuestion(lastAi?.text) || isIntakeDetour(lastAi.text, message)) return null;
  const response = await finalizeKpiResponse(makeAdvisorResponse({
    architecture: 'hybrid', agent: 'AdvisorAgent', raw: '', statePatch: { profile: state.profile || {} },
  }), state, candidateId);
  if (!response.message?.includes('?')) return null;
  await Promise.allSettled([
    appendMessage(candidateId, { senderId: candidateId, senderRole: 'candidate', channel: 'advisor', text: message }),
    appendMessage(candidateId, { senderId: 'ai', senderRole: 'ai', text: response.message }),
  ]);
  return response;
}

function enforceSchoolListResponseContract(response, effectiveState = {}, message = '') {
  const asked = [...(effectiveState.messages || [])].reverse().find(item => item?.role === 'ai' || item?.role === 'assistant')?.text;
  if (!isSchoolListRequest(message, asked)) return response;
  const existing = validateProgramList(effectiveState.programs);
  const patch = validateProgramList(response?.statePatch?.programs);
  console.info('[program-list]', {
    event: 'school_list_contract',
    route: response?.metadata?.routedAgent || response?.agent,
    existingCount: existing.count,
    patchCount: patch.count,
    patchValid: patch.valid,
    validationFailureReason: patch.valid ? '' : patch.reason,
  });

  if (existing.valid && !patch.valid) {
    return {
      ...response,
      raw: `Here's your school list again — ${existing.count} programs are ready to review.`,
      message: `Here's your school list again — ${existing.count} programs are ready to review.`,
      statePatch: { ...(response.statePatch || {}), programs: existing.programs },
      metadata: { ...(response.metadata || {}), resurfacedExistingPrograms: true, existingProgramCount: existing.count },
    };
  }
  if (patch.valid || (patch.reason === 'too_few_programs' && patch.count > 0)) {
    return {
      ...response,
      statePatch: { ...(response.statePatch || {}), programs: patch.programs },
      metadata: {
        ...(response.metadata || {}),
        validatedProgramCount: patch.count,
        acceptedShortProgramList: !patch.valid,
      },
    };
  }
  // Something required is missing: show that question, not a failure message.
  if (NEEDS_FACTS.has(response?.metadata?.reason) && !response.statePatch?.programs) {
    return { ...response, raw: NEED_BACKGROUND_REPLY, message: NEED_BACKGROUND_REPLY };
  }
  const nextPatch = { ...(response?.statePatch || {}) };
  delete nextPatch.programs;
  delete nextPatch.chosenSchools;
  delete nextPatch.journeyStage;
  delete nextPatch.stepIdx;
  return {
    ...response,
    raw: LIST_RETRY_REPLY,
    message: LIST_RETRY_REPLY,
    statePatch: nextPatch,
    nextAction: { type: 'retry_program_generation' },
    metadata: {
      ...(response?.metadata || {}),
      programValidationFailed: true,
      validationFailureReason: patch.reason,
      validatedProgramCount: patch.count,
    },
  };
}

// A CV is read by code, so its result does not wait for the model's words.
// Whatever happens to the models, the reply goes on: the computed result or the
// next question, and a plain question about work when the file gave nothing.
async function computedCvReply(state, message, candidateId, request) {
  if (turnLimits(message).kind !== 'cv' || isUndergradProfile(state.profile)) return null;
  return computedReply(state, message, candidateId, request);
}

const lastSaid = (messages) => [...(messages || [])].reverse().find(item => item?.role === 'ai' || item?.role === 'assistant')?.text;

// Without a CV the fixed questions decide what is asked, for every plan.
const withoutCv = (data, message, messages) => onNoCvPath(data) && turnLimits(message).kind !== 'cv'
  && !isSchoolListRequest(message, lastSaid(messages));

// A used free account still gets what code can work out alone: its CV scored
// again, and the answers to the questions that follow it. Never a model call.
async function answeredByCode(user, message, messages) {
  if (!journeyOn()) return false;
  const data = (await getUserData(user.id)) || {};
  if (withoutCv(data, message, messages) || fixedReply(message, messages || [], data)) return true;
  if (hasPlan(user, 'ai') || isUndergradProfile(data.profile) || !(await freeAnalysisUsed(user, data))) return false;
  if (turnLimits(message).kind === 'cv' || correctionBody(message)) return true;
  const asked = lastSaid(messages);
  if (message.includes('?') || message.length > 300 || isSchoolListRequest(message, asked)) return false;
  return !!workField(asked) || isIntakeQuestion(asked);
}

async function computedReply(state, message, candidateId, request, options) {
  let response = await finalizeKpiResponse(makeAdvisorResponse({
    architecture: 'hybrid', agent: 'AdvisorAgent', raw: '', statePatch: { profile: state.profile || {} },
  }), state, candidateId, options);
  const scored = response.statePatch?.scores || /<SCORES>/.test(response.raw || '');
  if (!scored && !/[?→]/.test(response.message || '')) {
    // Never the first question again once the last one has been answered.
    const question = workField(lastSaid(state.messages))
      ? 'I could not work out a result from that. Add a fuller CV with the paperclip and I will try again.'
      : `I read your CV, and I need one more thing. ${firstWorkQuestion(state.profile)}`;
    response = { ...response, raw: question, message: question };
  }
  if (isCvText(message) || gapField(lastSaid(state.messages))) response = keptSchoolsReply(response, state);
  await persistStatePatch(candidateId, response, request);
  await Promise.allSettled([
    appendMessage(candidateId, { senderId: candidateId, senderRole: 'candidate', channel: 'advisor', text: message }),
    appendMessage(candidateId, { senderId: 'ai', senderRole: 'ai', text: response.message }),
  ]);
  return { ...response, metadata: { ...response.metadata, computedWithoutModel: true } };
}

// The second request after a CV result: a few personal sentences for the card.
// Silence is a fine answer; the card is complete without them.
async function cvNotice(user, body) {
  const candidateId = user.id;
  try {
    const stored = (await getUserData(candidateId)) || {};
    // A result worked out without a model gets no model-written note either.
    if (stored.profile?.computedOnly && !hasPlan(user, 'ai')) return '';
    const profile = stored.profile || body.profile || {};
    if (profile.notice) return profile.notice;
    const cv = String(body.cvText || stored.cvText || '').slice(0, 20000);
    const answers = (stored.chat || []).filter(item => item?.role === 'user' && !String(item.text).startsWith('Here is my CV')).map(item => item.text).slice(-10);
    if (!cv.trim()) return '';
    const goal = goalState({ ...stored, profile });
    const gap = analysisSummary({ scores: stored.scores, scoreDetails: stored.insights?.scoreDetails, profile, cvText: cv, chat: stored.chat })?.weak[0];
    const response = await createAnthropicClient().messages.create({
      model: 'claude-haiku-4-5-20251001', max_tokens: 300, system: NOTICE_SYSTEM,
      messages: [{ role: 'user', content: `GOAL: ${goal.title}\nNEXT STEP: ${goal.action?.title || ''}\nFIRST GAP: ${gap?.label || ''}\n\nCV:\n${cv}\n\nANSWERS:\n${answers.join('\n')}` }],
    });
    recordUsage({ userId: candidateId, conversationId: body.conversationId || 'legacy_session', feature: 'cv_notice', model: 'claude-haiku-4-5-20251001', inputTokens: response.usage?.input_tokens, outputTokens: response.usage?.output_tokens }).catch(() => {});
    if (response.stop_reason !== 'end_turn') return '';
    return checkNotice(response.content.filter(block => block.type === 'text').map(block => block.text).join(''), [cv, answers, profile, goal.title], gap?.key);
  } catch (error) {
    console.error('cv notice failed:', error.status || error.name);
    return '';
  }
}

async function handler(req, res) {
  const startedAt = Date.now();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const latestMessage = req.body?.message || [...(req.body?.messages || [])].reverse().find(message => message.role === 'user')?.text || '';
  // The note on the result card belongs to the free analysis, so the end of the
  // free chat does not block it. It has its own small limit instead.
  const note = req.body?.action === 'cv_notice';
  const aiUser = await requireAiAccess(req, res, {
    ...(note ? { name: 'cv-notice', limit: 5 } : {
      name: 'chat', chat: String(latestMessage), placesSearch: true,
      withoutModel: (user) => answeredByCode(user, String(latestMessage), req.body?.messages),
    }),
    reply: (raw, refused) => makeAdvisorResponse({ architecture: 'gate', agent: 'AccessGate', raw, ...(refused ? { metadata: { refused } } : {}) }),
  });
  if (!aiUser) return;
  const candidateId = aiUser.id;
  req.turnUser = candidateId;
  if (req.body?.action === 'cv_notice') return res.status(200).json({ notice: await cvNotice(aiUser, req.body) });
  const current = (await getUserData(candidateId).catch(() => null)) || {};
  // Fixed questions and their answers, the same on every plan. A correction
  // without a model is taken just below.
  {
    const state = mergeCandidateState({ body: req.body, frontendState: req.body?.candidateState, storedState: current });
    const fixed = fixedReply(latestMessage, req.body?.messages || [], state, { corrections: !req.withoutModel });
    if (fixed) {
      const response = makeAdvisorResponse({ architecture: 'hybrid', agent: 'AdvisorAgent', raw: fixed.reply, statePatch: fixed.statePatch });
      await persistStatePatch(candidateId, response, req.body);
      await Promise.allSettled([
        appendMessage(candidateId, { senderId: candidateId, senderRole: 'candidate', channel: 'advisor', text: String(latestMessage) }),
        appendMessage(candidateId, { senderId: 'ai', senderRole: 'ai', text: fixed.reply }),
      ]);
      return res.status(200).json(response);
    }
  }
  if (req.withoutModel) {
    const merged = mergeCandidateState({ body: req.body, frontendState: req.body?.candidateState, storedState: current });
    // A correction is saved and confirmed, on every plan.
    if (correctionBody(latestMessage)) {
      const fixed = correctionReply(latestMessage, req.body.messages, merged)
        || { reply: 'I could not change your story with that. Tell me the old words and the new words.', statePatch: {} };
      const response = makeAdvisorResponse({ architecture: 'hybrid', agent: 'AdvisorAgent', raw: fixed.reply, statePatch: fixed.statePatch });
      await persistStatePatch(candidateId, response, req.body);
      return res.status(200).json(response);
    }
    // Scored afresh from what is known now. A list already made stays as it is.
    const state = { ...merged, message: latestMessage, scores: {}, profile: { ...merged.profile, computedOnly: true, ...(turnLimits(latestMessage).kind === 'cv' ? { notice: null } : {}) } };
    if (journeyOn() && withoutCv({ ...merged, profile: { ...current.profile, ...req.body.profile }, scores: current.scores, cvText: current.cvText }, latestMessage, req.body.messages)) {
      // The messages before this reply end with what it answers.
      const before = req.body.messages || [];
      const step = noCvStep(latestMessage, before.at(-1)?.role === 'user' ? before.slice(0, -1) : before);
      const profile = { ...state.profile, ...step.patch };
      if (step.done) return res.status(200).json(await computedReply({ ...state, profile }, latestMessage, candidateId, req.body, { score: true, thin: true }));
      const response = makeAdvisorResponse({ architecture: 'hybrid', agent: 'AdvisorAgent', raw: step.reply, statePatch: { profile } });
      await persistStatePatch(candidateId, response, req.body);
      return res.status(200).json(response);
    }
    // The three work questions are asked one at a time, as on the first visit.
    const asked = lastSaid(req.body.messages);
    const answer = workAnswer(asked, latestMessage);
    const next = answer && !(req.body.messages || []).some(item => isCvText(item?.text)) && nextWorkQuestion(asked);
    if (next) {
      const response = makeAdvisorResponse({ architecture: 'hybrid', agent: 'AdvisorAgent', raw: next, statePatch: { profile: { ...state.profile, ...answer } } });
      await persistStatePatch(candidateId, response, req.body);
      return res.status(200).json(response);
    }
    const computed = await computedReply(state, latestMessage, candidateId, req.body, { score: turnLimits(latestMessage).kind !== 'cv' });
    return res.status(200).json(computed);
  }
  if (latestMessage === 'Recommend my portfolio' && emptySearches(req.body?.messages, current.profile) > 1) {
    return res.status(200).json(makeAdvisorResponse({ architecture: 'gate', agent: 'AccessGate', raw: 'I have searched twice and found no school outside the countries you ruled out. Tell me a country you want, or name schools of your own. → I have schools in mind' }));
  }
  if (await searchedBefore(candidateId, latestMessage, current.programs, current.profile)) {
    return res.status(200).json(makeAdvisorResponse({ architecture: 'gate', agent: 'AccessGate', raw: searchedMessage(current.profile) }));
  }
  req.rebuildingList = rebuildsList(mergeCandidateState({ body: req.body, frontendState: req.body?.candidateState, storedState: current }), latestMessage);
  if (req.rebuildingList && await overDailyLimit(candidateId, await getUsageSettings().catch(() => null)).catch(() => false)) {
    const kept = current.profile?.listOutdated ? LIMIT_KEEPS_LIST : LIMIT_NO_SEARCH;
    return res.status(200).json(makeAdvisorResponse({ architecture: 'gate', agent: 'AccessGate', raw: kept }));
  }
  await recordCandidateActivity(candidateId, {
    type: 'request',
    label: 'Advisor request received',
    detail: String(latestMessage).startsWith('Here is my CV') ? 'Candidate submitted a CV/background document for analysis.' : String(latestMessage).slice(0, 240),
    metadata: { action: req.body?.action || 'candidate_message' },
  }).catch(() => {});
  const architecture = await getAgentArchitecture();
  if (architecture.mode !== 'hybrid') {
    const storedState = candidateId ? (await getUserData(candidateId).catch(() => ({}))) : {};
    const effectiveState = forTurn(mergeCandidateState({ body: req.body, frontendState: req.body?.candidateState, storedState }), latestMessage);
    const output = await invokeAdvisor(req, true, effectiveState);
    if (output.error) {
      const computed = await computedCvReply(effectiveState, latestMessage, candidateId, req.body);
      return computed ? res.status(200).json(computed) : res.status(output.statusCode).json(output.error);
    }
    let response = await finalizeKpiResponse(output.response, effectiveState, candidateId);
    response = settleSchoolList(response, effectiveState, latestMessage);
    await persistStatePatch(candidateId, response, req.body);
    await recordArchitectureEvent({ architecture: 'legacy', agent: response.agent, latencyMs: Date.now() - startedAt, fallbackUsed: false });
    return res.status(200).json(response);
  }

  const body = req.body || {};
  const message = body.message || [...(body.messages || [])].reverse().find(m => m.role === 'user')?.text || '';
  let routingResult = null;
  try {
    const coordinator = new HybridCoordinator();
    const storedState = candidateId ? (await getUserData(candidateId).catch(() => null)) : null;
    const effectiveState = forTurn(mergeCandidateState({ body, frontendState: body.candidateState, storedState }), message);
    if (candidateId && effectiveState.profile) {
      await updateCandidateProfile(candidateId, effectiveState.profile).catch(() => {});
    }
    // The search button on the Scholarships page is not an answer in the chat.
    const question = body.payload?.searchScholarships !== true && (await askBeforeSchoolList(effectiveState, message, candidateId)
      || await continueIntake(effectiveState, message, candidateId));
    if (question) {
      await persistStatePatch(candidateId, question, req.body);
      return res.status(200).json(question);
    }
    const listed = body.payload?.searchScholarships !== true && await listFromCatalog(effectiveState, message, candidateId, req.body);
    if (listed) return res.status(200).json(listed);
    const result = await coordinator.execute({
      candidateId: candidateId || 'anonymous', message, action: body.action, payload: body.payload,
      conversationHistory: body.messages || [], candidateState: effectiveState,
      language: LANGUAGES.includes(body.language) ? body.language : undefined,
    });
    routingResult = result;
    const routedMetadata = hybridMetadata(result.metadata, {
      latencyMs: Number(result.metadata?.latencyMs || 0),
    });
    const diagnostic = safeRoutingDiagnostic({ candidateId, message, metadata: routedMetadata });
    await recordCandidateActivity(candidateId, {
      type: 'routing',
      label: result.metadata?.executionPlan?.length > 1
        ? `Execution plan: ${result.metadata.executionPlan.join(' → ')}${result.continueWithAdvisor ? ' → AdvisorAgent' : ''}`
        : result.delegateToAdvisor ? 'Routed to AdvisorAgent' : `Routed to ${result.metadata?.finalAgent || result.agent || 'AdvisorAgent'}`,
      agent: result.agent || 'AdvisorAgent',
      architecture: 'hybrid',
      latencyMs: result.metadata?.latencyMs,
      detail: result.continueWithAdvisor
        ? `${result.metadata?.executionPlan?.join(' → ') || result.agent} completed; control returned to AdvisorAgent for synthesis.`
        : result.delegateToAdvisor ? 'Coordinator selected the main advisor.' : 'Coordinator selected a specialist agent.',
      metadata: {
        candidateId,
        messagePreview: diagnostic.messagePreview,
        routerSource: routedMetadata.routerSource,
        routedAgent: routedMetadata.routedAgent,
        executionPlan: routedMetadata.executionPlan,
        finalAgent: routedMetadata.finalAgent,
        synthesisAgent: routedMetadata.synthesisAgent,
        continueWithAdvisor: !!result.continueWithAdvisor,
        fallback: !!result.disabledAgent,
        plan: result.metadata?.plan,
        steps: result.metadata?.steps,
      },
    }).catch(() => {});
    if (!result.delegateToAdvisor && !result.continueWithAdvisor) {
      let response = makeAdvisorResponse({
        architecture: 'hybrid', agent: result.agent, raw: keepChosenType(result.message, effectiveState.profile),
        statePatch: result.statePatch?.profile ? { ...result.statePatch, profile: keptType(result.statePatch.profile, effectiveState.profile) } : result.statePatch,
        metadata: hybridMetadata(result.metadata, {
          finalAgent: result.metadata?.finalAgent || result.agent,
          fallbackUsed: !!result.metadata?.fallbackUsed,
          latencyMs: Date.now() - startedAt,
        }),
      });
      response = await finalizeKpiResponse(response, effectiveState, candidateId);
      response = settleSchoolList(response, effectiveState, message);
      await persistStatePatch(candidateId, response, req.body);
      await recordArchitectureEvent({ architecture: 'hybrid', agent: response.agent, latencyMs: Date.now() - startedAt, fallbackUsed: false, configVersion: response.metadata?.configVersion });
      return res.status(200).json(response);
    }

    // A CV/profile upload is a two-agent turn: ProfileAgent extracts and saves
    // structured facts, then AdvisorAgent produces the user-facing continuation.
    // Never expose the specialist's tool-completion prose as the final reply.
    if (result.continueWithAdvisor) {
      const specialistResponse = makeAdvisorResponse({
        architecture: 'hybrid', agent: result.agent, raw: '',
        statePatch: result.statePatch, metadata: result.metadata,
      });
      await persistStatePatch(candidateId, specialistResponse, req.body);

      const continuedState = mergeCandidateState({ storedState: effectiveState, frontendState: result.statePatch || {} });
      // The facts are saved; a CV needs no second model to reach its result.
      const computed = await computedCvReply(continuedState, message, candidateId, req.body);
      if (computed) return res.status(200).json(computed);
      const continued = await invokeAdvisor(req, false, continuedState);
      if (continued.error) throw new Error(continued.error?.details || continued.error?.error || 'Advisor continuation failed.');
      let response = {
        ...continued.response,
        architecture: 'hybrid',
        coordinator: 'AdvisorCoordinator',
        agent: 'AdvisorAgent',
        statePatch: mergeSpecialistWithContinuation(result.statePatch, continued.response.statePatch),
        metadata: {
          ...continued.response.metadata,
          ...result.metadata,
          delegatedAgent: result.agent,
          specialistConfigVersion: result.metadata?.configVersion,
          specialistLatencyMs: result.metadata?.latencyMs,
          routerSource: result.metadata?.routerSource || 'regex_fallback',
          routedAgent: result.metadata?.routedAgent || result.agent,
          executionPlan: result.metadata?.executionPlan || [],
          primaryAgent: result.metadata?.primaryAgent || result.agent,
          synthesisAgent: 'AdvisorAgent',
          finalAgent: 'AdvisorAgent',
          fallbackUsed: false,
          latencyMs: Date.now() - startedAt,
        },
      };
      response = await finalizeKpiResponse(response, continuedState, candidateId);
      response = settleSchoolList(response, continuedState, message);
      await persistStatePatch(candidateId, response, req.body);
      await recordArchitectureEvent({ architecture: 'hybrid', agent: response.agent, latencyMs: Date.now() - startedAt, fallbackUsed: false, configVersion: result.metadata?.configVersion });
      return res.status(200).json(response);
    }

    const fallback = await invokeAdvisor(req, false, effectiveState);
    if (fallback.error) throw new Error(fallback.error?.details || fallback.error?.error || 'Hybrid AdvisorAgent failed.');
    let response = {
      ...fallback.response,
      architecture: 'hybrid', coordinator: 'AdvisorCoordinator', agent: 'AdvisorAgent',
      metadata: hybridMetadata(result.metadata, {
        ...fallback.response.metadata,
        delegatedAgent: result.disabledAgent || 'advisor',
        synthesisAgent: null,
        finalAgent: 'AdvisorAgent',
        fallbackUsed: !!result.disabledAgent || !!result.metadata?.fallbackUsed,
        latencyMs: Date.now() - startedAt,
      }),
    };
    response = await finalizeKpiResponse(response, effectiveState, candidateId);
    response = settleSchoolList(response, effectiveState, message);
    await persistStatePatch(candidateId, response, req.body);
    await recordArchitectureEvent({ architecture: 'hybrid', agent: response.agent, latencyMs: Date.now() - startedAt, fallbackUsed: false });
    return res.status(200).json(response);
  } catch (error) {
    // A CV is not sent to a second model when the first one failed or was late.
    const stored = candidateId ? (await getUserData(candidateId).catch(() => null)) : null;
    const computed = await computedCvReply(forTurn(mergeCandidateState({ body, frontendState: body.candidateState, storedState: stored }), message), message, candidateId, req.body)
      .catch((failure) => { console.error('computed CV reply failed:', failure.message); return null; });
    if (computed) return res.status(200).json(computed);
    await recordCandidateActivity(candidateId, {
      type: 'fallback',
      label: 'Specialist pipeline failed; legacy fallback started',
      status: 'error',
      architecture: 'hybrid',
      latencyMs: Date.now() - startedAt,
      detail: error.message || 'Unknown specialist failure.',
    }).catch(() => {});
    if (!architecture.fallbackToLegacy) return res.status(500).json({ error: publicMessage(error, 'Hybrid advisor failed.') });
    const fallbackState = candidateId ? (await getUserData(candidateId).catch(() => ({}))) : {};
    const effectiveFallbackState = forTurn(mergeCandidateState({ body: req.body, frontendState: req.body?.candidateState, storedState: fallbackState }), latestMessage);
    const fallback = await invokeAdvisor(req, true, effectiveFallbackState);
    if (fallback.error) return res.status(fallback.statusCode).json(fallback.error);
    let response = {
      ...fallback.response,
      architecture: 'hybrid', coordinator: 'AdvisorCoordinator',
      metadata: hybridMetadata(routingResult?.metadata, {
        ...fallback.response.metadata,
        finalAgent: 'LegacyAdvisor',
        synthesisAgent: null,
        fallbackUsed: true,
        latencyMs: Date.now() - startedAt,
      }),
    };
    response = await finalizeKpiResponse(response, effectiveFallbackState, candidateId);
    response = settleSchoolList(response, effectiveFallbackState, latestMessage);
    await persistStatePatch(candidateId, response, req.body);
    await recordArchitectureEvent({ architecture: 'hybrid', agent: response.agent, latencyMs: Date.now() - startedAt, fallbackUsed: true, error: error.message });
    return res.status(200).json(response);
  }
}

// A reply the model could not finish is marked, so the screen can offer the rest.
// The reply is also stored before it is sent, so a page that was closed finds it.
const marked = async (req, res) => {
  const send = res.json.bind(res);
  let answer;
  res.json = (body) => { answer = body; return res; };
  const result = await inLanguage(req.body?.language, () => handler(req, res));
  await dropLateWork(req.turnUser, req.body?.conversationId).catch((error) => console.error('[advisor] late work was not cleared:', error.message));
  if (answer === undefined) return result;
  if (requestContext()?.cutOff && answer?.metadata) answer = { ...answer, metadata: { ...answer.metadata, cutOff: true } };
  if ((res.statusCode || 200) < 300) {
    await noteFreeResult(req.aiUser, req.body, answer).catch((error) => console.error('[advisor] free use was not noted:', error.message));
  }
  // Whoever wrote the reply, what was understood is read back so it can be corrected.
  if ((res.statusCode || 200) < 300 && req.body?.action === 'candidate_message') {
    const turns = req.body.messages || [];
    const at = turns.map((item) => item?.role).lastIndexOf('user');
    const said = req.body.message || turns[at]?.text || '';
    const wishes = isCvText(said) ? null : statedWishes(said, req.body.candidateState?.profile, lastAsked(turns.slice(0, Math.max(at, 0))));
    if (wishes && answer?.message) answer = { ...answer, message: withReadBack(answer.message, wishes), ...(answer.raw ? { raw: withReadBack(answer.raw, wishes) } : {}) };
  }
  const requestId = req.headers?.['x-request-id'];
  if (req.turnUser && requestId && (res.statusCode || 200) < 300 && req.body?.action === 'candidate_message') {
    const sent = [...(req.body.messages || [])].reverse().find((item) => item?.role === 'user');
    await saveTurnReply({ userId: req.turnUser, conversationId: req.body.conversationId, requestId, sent, reply: answer.raw || answer.message })
      .catch((error) => console.error('[advisor] the reply was not kept:', error.message));
  }
  return send(answer);
};

export default traced('advisor', marked, (req) => (req.body?.action === 'cv_notice' ? { kind: 'notice', callMs: 20_000 } : turnLimits(req.body?.message
  || [...(req.body?.messages || [])].reverse().find((item) => item.role === 'user')?.text || '')));
