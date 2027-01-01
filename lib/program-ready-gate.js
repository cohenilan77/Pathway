import { PROGRAM_GENERATION_FAILURE_REPLY, validateProgramList } from './program-validation.js';
import { CATALOG_TAG } from './study-limits.js';

export const PROGRAM_READY_CLAIM = /recommended programs are ready|(?:school|university|program) list (?:is )?ready|choose\s+3\s*[–-]\s*5\s+schools|select them from the list|university list tab|matched\s+\d+|\d+[- ]school\s+portfolio|portfolio\s+spans|realistic\s+reaches|your targets are (?:locked in|set)|school portfolio is complete|recommendations are ready|now let'?s shape your narrative|move to narrative\s*&?\s*strategy|(?:schools?|programs?|portfolio|matches|recommendations?)\s+(?:were|are|have been)\s+(?:matched|generated|saved|displayed|ready)|(?:matched|generated|saved|displayed)\s+(?:your\s+)?(?:schools?|programs?|portfolio|matches)|\b(?:MIT|Stanford|Carnegie Mellon|CMU|Berkeley|Harvard|Yale|Princeton|Cornell|UCLA|Georgia Tech)\b/i;
export const SCHOOL_SELECTION_REQUEST = /choose|select|pick|which\s+3\s*[–-]\s*5/i;
export const PROGRAM_RECOVERY_REPLY = `${PROGRAM_GENERATION_FAILURE_REPLY} → Build my school list now`;

export function hasPrograms(programs) {
  return validateProgramList(programs).count > 0;
}

// State-based readiness check: programs may only be shown once the deterministic
// KPI engine has actually finished scoring this profile — enabled, not in
// fallback, with no outstanding confirmations and at least one real score.
// This is the source of truth the text-claim regex above can never be: the
// agent must not be able to talk its way to the schools UI on an unscored
// profile.
export function scoringComplete(candidateState = {}) {
  const insights = candidateState.insights || {};
  const engine = insights.deterministicKpiEngine || {};
  return engine.enabled === true
    && engine.fallback === false
    && !insights.deterministicKpiEngineFallback
    && !(insights.confirmationsNeeded || []).length
    && Object.keys(candidateState.scores || {}).length > 0;
}

export function gateProgramReadyReply({ text, isUndergrad, parsedPrograms, currentPrograms, candidateState }) {
  const programsExist = hasPrograms(parsedPrograms) || hasPrograms(currentPrograms);
  // Undergraduate flows own their own readiness gating (profile-temperature)
  // and never populate the deterministic KPI engine insights this state check
  // relies on — leave them on the original text-claim behaviour.
  if (isUndergrad) {
    if (programsExist) return text;
    return PROGRAM_READY_CLAIM.test(String(text || '')) ? PROGRAM_RECOVERY_REPLY : text;
  }
  // A list read from checked school data does not rest on the scores.
  if (parsedPrograms?.length && parsedPrograms.every(program => program.sourceTag === CATALOG_TAG)) return text;
  if (programsExist && scoringComplete(candidateState)) return text;
  if (programsExist && !scoringComplete(candidateState)) {
    // Programs somehow generated on an unscored profile — do not show them.
    // A list saved earlier stays, and must not replace an unrelated answer.
    return hasPrograms(parsedPrograms) ? PROGRAM_RECOVERY_REPLY : text;
  }
  return PROGRAM_READY_CLAIM.test(String(text || '')) ? PROGRAM_RECOVERY_REPLY : text;
}

export function needsProgramRecovery(text, programs) {
  return !hasPrograms(programs)
    && PROGRAM_READY_CLAIM.test(String(text || ''))
    && SCHOOL_SELECTION_REQUEST.test(String(text || ''));
}
