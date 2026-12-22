import chatHandler from './chat.js';
import { getAgentArchitecture } from '../lib/agent-architecture.js';
import { getUserIdByToken, getUserData, setUserData } from '../lib/db.js';
import { invokeHandler } from '../lib/handler-invoker.js';
import { makeAdvisorResponse } from '../lib/advisor-contract.js';
import { HybridCoordinator } from '../lib/hybrid-coordinator.js';
import { recordArchitectureEvent } from '../lib/architecture-metrics.js';
import { updateCandidateProfile } from '../lib/agents/tools/update.js';
import { recordCandidateActivity } from '../lib/candidate-activity.js';
import { applyDeterministicKpiToResponse, buildDeterministicAdvisorContext, buildKpiQuestion, mergeSourcedEvidence } from '../lib/deterministic-kpi-response.js';
import { calculateCandidateOverall, getCandidateKpiSchema, resolveCandidateSchemaKey } from '../lib/candidate-kpi-schemas.js';
import { buildMbaFallbackPrograms, mbaFallbackListMessage } from '../lib/mba-reference-programs.js';
import { isCvSubmissionMessage } from '../lib/advisor-fallback-message.js';
import { buildCandidateFacts, buildComplementaryQuestion, isSchoolListRequest, stripStructuredBlocks } from '../lib/candidate-facts.js';
import { mergeCandidateState, shouldRequestProfileUpload } from '../lib/candidate-state.js';
import { responseAttemptsScoring } from '../lib/onboarding.js';
import { normalizeProfileFacts } from '../lib/profile-facts.js';
import { missingPromptFor, scoreCandidateKPIs } from '../lib/kpi-engine.js';
import { isUndergradProfile, recomputeUndergradScores } from '../lib/undergrad/recompute-scores.js';
import { PROGRAM_GENERATION_FAILURE_REPLY, validateProgramList } from '../lib/program-validation.js';

function token(req) {
  return String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || null;
}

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

// Score used for a KPI the candidate could not or chose not to evidence after
// being asked. Matches the engine's own conservative estimate.
const CONSERVATIVE_KPI_SCORE = 55;

// Last line of defence for the Analysis screen: scores are only ever sent
// when every KPI the screen shows has a value. If something is missing, the
// candidate is asked for it once; after that it is scored conservatively.
// Also keeps the <SCORES> block in the reply identical to the saved scores.
function ensureCompleteScores(result, candidateState) {
  const patch = result?.statePatch;
  if (!patch?.scores) return result;
  const profile = { ...(candidateState?.profile || {}), ...(patch.profile || {}) };
  if (isUndergradProfile(profile)) return result;
  const keys = (getCandidateKpiSchema(profile)?.kpis || []).map(([key]) => key);
  const missing = keys.filter(key => !Number.isFinite(patch.scores[key]));
  let scores = patch.scores;
  if (missing.length) {
    const completeness = profile.profileCompleteness || {};
    const askCount = completeness.confirmationAskCount || {};
    const latest = String(candidateState?.message || [...(candidateState?.messages || [])].reverse().find(m => m?.role === 'user')?.text || '');
    const schoolListTurn = isSchoolListRequest(latest) && Array.isArray(patch.programs) && patch.programs.length > 0;
    const toAsk = missing.filter(key => (askCount[key] || 0) < 1);
    if (toAsk.length && !schoolListTurn) {
      const question = buildKpiQuestion(toAsk);
      const nextCount = { ...askCount };
      toAsk.forEach(key => { nextCount[key] = (nextCount[key] || 0) + 1; });
      const nextPatch = {
        ...patch,
        profile: {
          ...profile,
          profileCompleteness: {
            ...completeness,
            askedFields: [...new Set([...(completeness.askedFields || []), ...toAsk])],
            confirmationAskCount: nextCount,
          },
        },
        insights: { ...(patch.insights || {}), confirmationsNeeded: toAsk },
      };
      delete nextPatch.scores;
      delete nextPatch.programs;
      return {
        ...result,
        raw: question,
        message: question,
        statePatch: nextPatch,
        metadata: { ...(result.metadata || {}), reason: 'needs_confirmation', confirmationsNeeded: toAsk, kpiCompletenessGuard: true },
      };
    }
    scores = { ...patch.scores };
    missing.forEach(key => { scores[key] = CONSERVATIVE_KPI_SCORE; });
    scores.overall = calculateCandidateOverall(scores, profile);
  }
  const raw = typeof result.raw === 'string'
    ? result.raw.replace(/<SCORES>[\s\S]*?<\/SCORES>/i, `<SCORES>${JSON.stringify(scores)}</SCORES>`)
    : result.raw;
  return { ...result, raw, statePatch: { ...patch, scores } };
}

export async function finalizeKpiResponse(response, candidateState, candidateId) {
  const result = await finalizeKpiResponseCore(response, candidateState, candidateId);
  return ensureCompleteScores(result, candidateState);
}

async function finalizeKpiResponseCore(response, candidateState, candidateId) {
  const isUndergradCandidate = isUndergradProfile(candidateState?.profile) || isUndergradProfile(response?.statePatch?.profile);
  if (isUndergradCandidate) return finalizeUndergradKpiResponse(response, candidateState);

  let attemptsScoring = responseAttemptsScoring(response);
  let finalized = applyDeterministicKpiToResponse(response, { candidateState });
  // The scoring step may have decided to ask the candidate KPI questions.
  // Nothing below may replace that question with a partial analysis.
  const kpiQuestionPending = finalized?.metadata?.reason === 'needs_confirmation';
  const kpiKeysJustAsked = kpiQuestionPending ? (finalized?.metadata?.confirmationsNeeded || []) : [];
  const priorCompleteness = candidateState?.profile?.profileCompleteness || {};
  const mergedProfile = { ...(candidateState?.profile || {}), ...(finalized?.statePatch?.profile || {}) };
  const candidateFacts = buildCandidateFacts({
    cvExtraction: candidateState?.profileSources?.fileText || candidateState?.cvExtraction || mergedProfile?.candidateFacts?.cvExtraction || {},
    extraText: [
      candidateState?.profileSources?.pastedText,
      candidateState?.profileSources?.additionalText,
      candidateState?.extraText,
      candidateState?.systemContext,
    ].filter(Boolean).join('\n\n'),
    profileSources: candidateState?.profileSources || mergedProfile?.candidateFacts?.profileSources || {},
    messages: candidateState?.messages || [],
    profile: mergedProfile,
    scores: { ...(candidateState?.scores || {}), ...(finalized?.statePatch?.scores || {}) },
    candidateType: mergedProfile.category || mergedProfile.degree,
    targetSchools: finalized?.statePatch?.chosenSchools || candidateState?.chosenSchools || [],
  });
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
    // Keep the follow-up bookkeeping (which KPI questions were asked and
    // answered). Rebuilding it from scratch every turn made the same
    // questions come back and let unanswered KPIs slip through empty.
    profileCompleteness: {
      ...(finalized?.statePatch?.profile?.profileCompleteness || {}),
      ...candidateFacts.profileCompleteness,
      askedFields: [...new Set([
        ...(candidateFacts.profileCompleteness?.askedFields || []),
        ...(finalized?.statePatch?.profile?.profileCompleteness?.askedFields || []),
      ])],
      answeredFields: finalized?.statePatch?.profile?.profileCompleteness?.answeredFields
        || priorCompleteness.answeredFields || [],
      confirmationAskCount: finalized?.statePatch?.profile?.profileCompleteness?.confirmationAskCount
        || priorCompleteness.confirmationAskCount || {},
    },
  };
  nextStatePatch.profile = persistedProfile;

  const latestUserText = String(candidateState?.message || [...(candidateState?.messages || [])].reverse().find(message => message?.role === 'user')?.text || '');
  const priorScoresExist = !!(candidateState?.scores && Object.keys(candidateState.scores).length);
  const schoolRequest = isSchoolListRequest(latestUserText);
  const matchingQuestion = buildComplementaryQuestion(candidateFacts);

  // A source-backed profile gets at most one matching-critical follow-up. Mark
  // those exact fields as asked in the persisted profile so they cannot reopen
  // the gate on a later turn.
  if (!priorScoresExist && candidateFacts.needsMatchingFollowUp && matchingQuestion) {
    // This question replaces any KPI question from the scoring step, so those
    // KPI questions were never shown: do not record them as asked.
    const notShown = new Set(kpiKeysJustAsked.filter(key => !(priorCompleteness.askedFields || []).includes(key)));
    persistedProfile.profileCompleteness = {
      ...persistedProfile.profileCompleteness,
      askedFields: [...new Set([
        ...(persistedProfile.profileCompleteness?.askedFields || []).filter(key => !notShown.has(key)),
        ...(candidateFacts.nextQuestionFields || []),
      ])],
      confirmationAskCount: priorCompleteness.confirmationAskCount || {},
    };
    if (nextStatePatch.insights) nextStatePatch.insights = { ...nextStatePatch.insights, confirmationsNeeded: [] };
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
  // KPI questions are waiting for an answer: ask them now and score next turn,
  // instead of showing an analysis with gaps.
  if (kpiQuestionPending) {
    delete nextStatePatch.scores;
    delete nextStatePatch.programs;
    return { ...finalized, statePatch: nextStatePatch };
  }

  if (candidateFacts.readyForScoring && !priorScoresExist) {
    if (!nextStatePatch.scores) {
      const scoringProfile = mergeSourcedEvidence({ ...(persistedProfile.candidateFacts || {}), ...persistedProfile }, candidateFacts);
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
    const analysisMessage = 'Your analysis is ready. Do you want me to recommend a school portfolio, or do you already have specific schools? → Recommend my portfolio | I have schools in mind';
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

  if (shouldRequestProfileUpload({ ...candidateState, profile: persistedProfile })) {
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
    const schoolChoiceQuestion = 'Do you already have specific schools, or do you want recommendations?';
    if (!/specific schools|want recommendations/i.test(raw)) raw = `${raw}\n\n${schoolChoiceQuestion}`.trim();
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
  const result = await invokeHandler(chatHandler, { ...req, body, method: 'POST', headers });
  if (result.statusCode >= 400) return { error: result.payload, statusCode: result.statusCode };
  const raw = result.payload?.raw || result.payload?.reply || '';
  return { response: makeAdvisorResponse({ architecture: 'legacy', agent: 'LegacyAdvisor', raw }) };
}

async function persistStatePatch(candidateId, response) {
  if (!candidateId || !response?.statePatch || !Object.keys(response.statePatch).length) return;
  const current = (await getUserData(candidateId)) || {};
  const patch = response.statePatch;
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
    essays: patch.essays ? { ...(current.essays || {}), ...patch.essays } : current.essays,
    interviews: patch.interviews ? { ...(current.interviews || {}), ...patch.interviews } : current.interviews,
    stateVersion: Number(current.stateVersion || 0) + 1,
    updatedAt: Date.now(),
  });
}

const hasScores = scores => !!scores && Object.keys(scores).some(key => Number.isFinite(scores[key]));

function enforceSchoolListResponseContract(response, effectiveState = {}, message = '') {
  if (!isSchoolListRequest(message)) return response;
  // "continue" counts as a school-list request, but while the analysis is still
  // being completed the reply is a question or the analysis itself. That reply
  // must reach the candidate; it used to be replaced by "the school list needs
  // one more generation pass", which looked like a dead end.
  const analysisStep = ['needs_confirmation', 'missing_required_facts', 'missing_kpi_facts'].includes(response?.metadata?.reason)
    || response?.metadata?.matchingFollowUpAsked
    || response?.metadata?.profileUploadRequested;
  const scoredYet = hasScores(effectiveState.scores) || hasScores(response?.statePatch?.scores);
  const patchHasPrograms = Array.isArray(response?.statePatch?.programs) && response.statePatch.programs.length > 0;
  if (!patchHasPrograms && (analysisStep || !scoredYet)) return response;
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
  // The AI did not return a usable list. An MBA candidate still gets one, built
  // from the reference set, so "show me schools" never ends without schools.
  const listProfile = { ...(effectiveState.profile || {}), ...(response?.statePatch?.profile || {}) };
  if (resolveCandidateSchemaKey(listProfile) === 'MBA') {
    const fallbackPrograms = buildMbaFallbackPrograms({
      profile: listProfile,
      scores: { ...(effectiveState.scores || {}), ...(response?.statePatch?.scores || {}) },
      messages: effectiveState.messages || [],
    });
    if (fallbackPrograms.length) {
      const text = mbaFallbackListMessage(fallbackPrograms.length);
      return {
        ...response,
        raw: text,
        message: text,
        statePatch: { ...(response?.statePatch || {}), programs: fallbackPrograms },
        metadata: { ...(response?.metadata || {}), programFallbackUsed: true, validatedProgramCount: fallbackPrograms.length, validationFailureReason: patch.reason },
      };
    }
  }
  const nextPatch = { ...(response?.statePatch || {}) };
  delete nextPatch.programs;
  delete nextPatch.chosenSchools;
  delete nextPatch.journeyStage;
  delete nextPatch.stepIdx;
  return {
    ...response,
    raw: PROGRAM_GENERATION_FAILURE_REPLY,
    message: PROGRAM_GENERATION_FAILURE_REPLY,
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

const ANALYSIS_STUB = '<SCORES>{}</SCORES>';

// Analysis without waiting for the AI. Until a candidate has scores, the CV
// upload and the answers that follow are handled by the scoring engine alone:
// it reads the CV text, asks for what is missing, and produces the analysis.
// This takes a moment instead of minutes, so the browser no longer gives up
// mid-analysis. Returns null when the engine has too little to work with (the
// AI pipeline then runs as before) or when the candidate asked a question.
async function deterministicAnalysisTurn(effectiveState, message, candidateId) {
  const profile = effectiveState?.profile || {};
  const category = String(profile.category || '');
  if (!category || category === 'Undergraduate') return null;
  if (hasScores(effectiveState.scores)) return null;
  const isCv = isCvSubmissionMessage(message);
  const sources = effectiveState.profileSources || {};
  const hasSource = [sources.fileText, sources.pastedText, sources.additionalText].some(v => typeof v === 'string' ? v.trim() : v && Object.keys(v).length)
    || (effectiveState.messages || []).some(m => m?.role === 'user' && isCvSubmissionMessage(m.text))
    || !!profile.candidateFacts?.profileSources?.hasFileText;
  if (!hasSource) return null;
  if (!isCv && /\?\s*$/.test(String(message || '').trim())) return null;
  const engineMeta = { routerSource: 'deterministic_analysis', routedAgent: 'AnalysisEngine', finalAgent: 'AnalysisEngine', executionPlan: ['AnalysisEngine'] };
  const state = { ...effectiveState, message };
  const run = stubProfile => finalizeKpiResponse(
    makeAdvisorResponse({ architecture: 'hybrid', agent: 'AnalysisEngine', raw: ANALYSIS_STUB, statePatch: { profile: stubProfile }, metadata: engineMeta }),
    { ...state, profile: stubProfile }, candidateId,
  );
  const first = await run(profile);
  // The engine takes the analysis only when the CV gave it enough to work
  // with. That decision is made on the upload turn and then kept (the CV text
  // itself is only sent once), so the follow-up answers stay with the engine.
  const strongBaseline = profile.analysisEngine === true
    || !!first?.statePatch?.profile?.candidateFacts?.hasStrongProfileBaseline;
  if (!strongBaseline) return null;

  const READY = 'Your analysis is ready. Do you want me to recommend a school portfolio, or do you already have specific schools? → Recommend my portfolio | I have schools in mind';
  const done = result => {
    if (result?.statePatch?.profile) result.statePatch.profile.analysisEngine = true;
    // "continue" also reads as a school-list request, which left the finished
    // analysis without any visible sentence. Always say what happened and
    // offer the next step.
    const visible = String(result?.message || '').trim();
    if (hasScores(result?.statePatch?.scores) && (!visible || visible === 'Your workspace has been updated.')) {
      return { ...result, message: READY, raw: `${String(result.raw || '')}${READY}` };
    }
    return result;
  };
  if (hasScores(first?.statePatch?.scores)) return done(first);

  // ONE round of questions, everything in a single short message. Whatever the
  // candidate does not answer is scored conservatively on the next turn; they
  // are never asked a second time.
  const working = first?.statePatch?.profile || profile;
  if (!profile.analysisEngineAsked) {
    const facts = buildCandidateFacts({
      cvExtraction: sources.fileText || effectiveState.cvExtraction || {},
      extraText: [sources.pastedText, sources.additionalText, effectiveState.extraText].filter(Boolean).join('\n\n'),
      profileSources: sources, messages: effectiveState.messages || [], profile: working, scores: {},
      candidateType: working.category || working.degree, targetSchools: effectiveState.chosenSchools || [],
    });
    const scoring = mergeSourcedEvidence({ ...(working.candidateFacts || {}), ...working }, facts);
    const kpi = scoreCandidateKPIs(normalizeProfileFacts(scoring, {}, { chosenSchools: effectiveState.chosenSchools || [] }), scoring);
    const kpiKeys = (kpi.confirmationsNeeded || []).filter(key => !Number.isFinite(kpi.scoreDetails?.[key]?.score) || kpi.scoreDetails[key].needsConfirmation);
    const questions = [];
    if (!facts.targetGeographyKnown) questions.push('Where do you want to study? (USA, UK, Europe, or anywhere)');
    const storyKeys = kpiKeys.filter(key => key === 'narrative' || key === 'goalClarity');
    if (storyKeys.length) questions.push('What do you want to do right after this degree, and why this degree now?');
    for (const key of kpiKeys) {
      if (storyKeys.includes(key)) continue;
      const detail = kpi.scoreDetails?.[key];
      const specific = detail?.needsConfirmation && Number.isFinite(detail?.score) === false && /unusually|confirm your actual/i.test(detail?.displayReason || '');
      questions.push(specific ? detail.displayReason : missingPromptFor(key));
    }
    if (questions.length) {
      const asked = [...new Set([
        ...(working.profileCompleteness?.askedFields || []),
        ...(facts.profileCompleteness?.missingFields || []),
        ...(facts.nextQuestionFields || []),
        'targetGeography', 'careerGoal', 'schoolChoice',
        ...kpiKeys,
      ])];
      const askCount = { ...(working.profileCompleteness?.confirmationAskCount || {}) };
      kpiKeys.forEach(key => { askCount[key] = 2; });
      const text = `I've read your CV. To finish your analysis I need ${questions.length === 1 ? 'one quick answer' : `${questions.length} quick answers`}:\n${questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}\nReply in one message. Skip anything you don't have and I'll continue.`;
      const nextProfile = {
        ...working,
        analysisEngine: true,
        analysisEngineAsked: true,
        profileCompleteness: { ...(working.profileCompleteness || {}), askedFields: asked, confirmationAskCount: askCount },
      };
      return {
        ...first,
        raw: text,
        message: text,
        statePatch: { profile: nextProfile, insights: { ...(effectiveState.insights || {}), confirmationsNeeded: kpiKeys } },
        metadata: { ...(first.metadata || {}), ...engineMeta, reason: 'needs_confirmation', confirmationsNeeded: kpiKeys, singleQuestionRound: true },
      };
    }
  }

  const text = String(first?.message || '').trim();
  const decided = text && text !== 'Your workspace has been updated.' && !String(first?.raw || '').startsWith(ANALYSIS_STUB);
  return decided ? done(first) : null;
}

export default async function handler(req, res) {
  const startedAt = Date.now();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const candidateId = await getUserIdByToken(token(req));
  const latestMessage = req.body?.message || [...(req.body?.messages || [])].reverse().find(message => message.role === 'user')?.text || '';
  await recordCandidateActivity(candidateId, {
    type: 'request',
    label: 'Advisor request received',
    detail: String(latestMessage).startsWith('Here is my CV') ? 'Candidate submitted a CV/background document for analysis.' : String(latestMessage).slice(0, 240),
    metadata: { action: req.body?.action || 'candidate_message' },
  }).catch(() => {});
  const architecture = await getAgentArchitecture();
  if (architecture.mode !== 'hybrid') {
    const storedState = candidateId ? (await getUserData(candidateId).catch(() => ({}))) : {};
    const effectiveState = mergeCandidateState({ body: req.body, frontendState: req.body?.candidateState, storedState });
    const output = await invokeAdvisor(req, true, effectiveState);
    if (output.error) return res.status(output.statusCode).json(output.error);
    let response = await finalizeKpiResponse(output.response, effectiveState, candidateId);
    response = enforceSchoolListResponseContract(response, effectiveState, latestMessage);
    await persistStatePatch(candidateId, response);
    await recordArchitectureEvent({ architecture: 'legacy', agent: response.agent, latencyMs: Date.now() - startedAt, fallbackUsed: false });
    return res.status(200).json(response);
  }

  const body = req.body || {};
  const message = body.message || [...(body.messages || [])].reverse().find(m => m.role === 'user')?.text || '';
  let routingResult = null;
  try {
    const coordinator = new HybridCoordinator();
    const storedState = candidateId ? (await getUserData(candidateId).catch(() => null)) : null;
    const effectiveState = mergeCandidateState({ body, frontendState: body.candidateState, storedState });
    if (candidateId && effectiveState.profile) {
      await updateCandidateProfile(candidateId, effectiveState.profile).catch(() => {});
    }
    if ((body.action || 'candidate_message') === 'candidate_message') {
      const analysis = await deterministicAnalysisTurn(effectiveState, message, candidateId).catch((error) => { console.error('[analysis-engine]', error?.message || error); return null; });
      if (analysis) {
        // The engine never builds a school list; its reply (the one question
        // round, or the finished analysis) goes to the candidate as is.
        const response = analysis;
        await persistStatePatch(candidateId, response);
        await recordArchitectureEvent({ architecture: 'hybrid', agent: 'AnalysisEngine', latencyMs: Date.now() - startedAt, fallbackUsed: false });
        return res.status(200).json(response);
      }
    }
    const result = await coordinator.execute({
      candidateId: candidateId || 'anonymous', message, action: body.action, payload: body.payload,
      conversationHistory: body.messages || [], candidateState: effectiveState,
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
        architecture: 'hybrid', agent: result.agent, raw: result.message,
        statePatch: result.statePatch,
        metadata: hybridMetadata(result.metadata, {
          finalAgent: result.metadata?.finalAgent || result.agent,
          fallbackUsed: !!result.metadata?.fallbackUsed,
          latencyMs: Date.now() - startedAt,
        }),
      });
      response = await finalizeKpiResponse(response, effectiveState, candidateId);
      response = enforceSchoolListResponseContract(response, effectiveState, message);
      await persistStatePatch(candidateId, response);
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
      await persistStatePatch(candidateId, specialistResponse);

      const continuedState = mergeCandidateState({ storedState: effectiveState, frontendState: result.statePatch || {} });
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
      response = enforceSchoolListResponseContract(response, continuedState, message);
      await persistStatePatch(candidateId, response);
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
    response = enforceSchoolListResponseContract(response, effectiveState, message);
    await persistStatePatch(candidateId, response);
    await recordArchitectureEvent({ architecture: 'hybrid', agent: response.agent, latencyMs: Date.now() - startedAt, fallbackUsed: false });
    return res.status(200).json(response);
  } catch (error) {
    await recordCandidateActivity(candidateId, {
      type: 'fallback',
      label: 'Specialist pipeline failed; legacy fallback started',
      status: 'error',
      architecture: 'hybrid',
      latencyMs: Date.now() - startedAt,
      detail: error.message || 'Unknown specialist failure.',
    }).catch(() => {});
    if (!architecture.fallbackToLegacy) return res.status(500).json({ error: 'Hybrid advisor failed.', detail: error.message });
    const fallbackState = candidateId ? (await getUserData(candidateId).catch(() => ({}))) : {};
    const effectiveFallbackState = mergeCandidateState({ body: req.body, frontendState: req.body?.candidateState, storedState: fallbackState });
    const fallback = await invokeAdvisor(req, true, effectiveFallbackState);
    if (fallback.error) {
      // The AI is unavailable. A school-list request from a scored MBA
      // candidate still gets the reference list instead of an error.
      const rescue = enforceSchoolListResponseContract(
        makeAdvisorResponse({ architecture: 'hybrid', agent: 'AnalysisEngine', raw: '', statePatch: {}, metadata: { fallbackUsed: true, hybridError: error.message } }),
        effectiveFallbackState, latestMessage,
      );
      if (rescue?.metadata?.programFallbackUsed) {
        await persistStatePatch(candidateId, rescue);
        return res.status(200).json(rescue);
      }
      return res.status(fallback.statusCode).json(fallback.error);
    }
    let response = {
      ...fallback.response,
      architecture: 'hybrid', coordinator: 'AdvisorCoordinator',
      metadata: hybridMetadata(routingResult?.metadata, {
        ...fallback.response.metadata,
        finalAgent: 'LegacyAdvisor',
        synthesisAgent: null,
        fallbackUsed: true,
        hybridError: error.message,
        latencyMs: Date.now() - startedAt,
      }),
    };
    response = await finalizeKpiResponse(response, effectiveFallbackState, candidateId);
    response = enforceSchoolListResponseContract(response, effectiveFallbackState, latestMessage);
    await persistStatePatch(candidateId, response);
    await recordArchitectureEvent({ architecture: 'hybrid', agent: response.agent, latencyMs: Date.now() - startedAt, fallbackUsed: true, error: error.message });
    return res.status(200).json(response);
  }
}
