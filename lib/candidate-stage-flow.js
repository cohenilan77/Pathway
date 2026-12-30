// Candidate advisor stage flow — deterministic guardrails that keep the
// journey agent-driven while enforcing the required stage order:
//
//   Profile / CV scan → Analysis / Scores → School list →
//   Choose target schools → Narrative & Strategy → CV optimization →
//   Essays → Interviews
//
// Agents own the wording and the questions inside each stage; the stepper shows
// only what the candidate has actually saved, so no message wording can move
// it. It is a pure module (no React, no network) so
// the behaviour can be unit tested directly.

import { degreeSwitch } from './degrees.js';

// --- Graduate degree sub-choice -------------------------------------------
// After the candidate picks the Graduate opening path we still need the exact
// degree before the agent proceeds. These clickable options render as bubbles
// (the trailing "→ a | b | c" is parsed by the chat UI), and the normal input
// stays open so the candidate can type any other degree (MFin, MFA, MDes, MPP,
// Data Science, Finance, and the like).
export const GRADUATE_DEGREE_OPTIONS = ['LLM', 'JD', 'MSc', 'MA', 'MPP', 'MD', 'Executive MBA', 'Other'];

export const GRADUATE_DEGREE_PROMPT =
  `Graduate track it is. Which degree are you targeting? Tap one below, or just type your own (MFin, MFA, MDes, Data Science, Finance, and so on). → ${GRADUATE_DEGREE_OPTIONS.join(' | ')}`;

export const GRADUATE_DEGREE_OTHER_PROMPT = "Type the exact degree or field you’re targeting.";

// Only a degree's name is ever saved: not an app choice, a request or a sentence.
const NOT_A_DEGREE = /^(?:i|i['’]m|my|we|me|it|this|that|the|show|see|open|recommend|help|give|tell|find|list|build|generate|start|add|let['’]?s|can|could|would|should|please|what|which|how|why|when|where|who|is|are|am|do|does|did|yes|no|ok|okay|sure|maybe|continue|next|back|stop|skip|not|none|undergraduate|graduate|other|personal development|career|hi|hello|hey|thanks|thank|try|plan|pick|tap|answer|confirm|correct|search|send|change|update|choose|compare|review|practise|practice|upload|attach|save|edit|a school)\b|\b(?:portfolio|essays?|cv|resume|plans|my|me|you|schools)\b|\bschool list\b/i;

export function degreeName(value) {
  const text = String(value || '').trim().replace(/[.!\s]+$/, '')
    .replace(/^(?:i(?:['’]d| would)? (?:want|like)(?: to (?:do|study|get|apply for))?|i(?:['’]m| am) (?:doing|applying for))\s+/i, '')
    .replace(/^(?:an?)\s+/i, '');
  if (!text || text.length > 50 || /[?→|:;\n]/.test(text) || text.split(/\s+/).length > 6 || NOT_A_DEGREE.test(text)) return null;
  return text;
}

// "Not sure" is asked again with the choices, never saved as a degree.
export const GRADUATE_DEGREE_UNSURE_PROMPT = `No problem. Which is closest? → ${GRADUATE_DEGREE_OPTIONS.join(' | ')}`;
export const isGraduateDegreeQuestion = text => [GRADUATE_DEGREE_PROMPT, GRADUATE_DEGREE_OTHER_PROMPT, GRADUATE_DEGREE_UNSURE_PROMPT].includes(text);
const UNSURE_DEGREE = /^(?:i(?:'|’)?m\s+|i am\s+)?(?:not sure|unsure|no idea|i don(?:'|’)?t know|idk|not yet)\b[^.!?]{0,30}[.!?]*$/i;

// The Graduate opening choice stores a placeholder degree of "Graduate" until a
// specific degree is captured. This is true only while we are still waiting for
// that specific degree.
export function needsGraduateDegree(profile = {}) {
  const category = String(profile?.category || '').trim().toLowerCase();
  if (category !== 'graduate') return false;
  const degree = String(profile?.degree || '').trim();
  // An older session may have saved "not sure", or something that is no degree.
  return !degreeName(degree) || UNSURE_DEGREE.test(degree);
}

// Resolve a clicked bubble or typed degree into a profile patch.
//   - "Other"            → { other: true }  (ask for the exact degree)
//   - "" / whitespace    → null             (ignore, keep waiting)
//   - "not sure"         → { other: true, unsure: true, prompt }  (ask again)
//   - a degree's name    → { category: 'Graduate', degree: <name> }
//   - anything else      → null             (ask again, save nothing)
export function resolveGraduateDegreeChoice(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (/^other$/i.test(text)) return { other: true };
  if (UNSURE_DEGREE.test(text)) return { other: true, unsure: true, prompt: GRADUATE_DEGREE_UNSURE_PROMPT };
  const change = degreeSwitch(text);
  if (change) return change;
  const degree = degreeName(text);
  return degree ? { category: 'Graduate', degree } : null;
}

// --- Stepper position ------------------------------------------------------

const CV_INTENT = /\b(cv|resume|r[ée]sum[ée])\b/i;

// The opening choice alone ("MBA") is not yet a saved profile.
const OPENING_CHOICE_FIELDS = new Set(['category', 'degree', 'track', 'profileStage', 'interestCluster', 'consultantNotes']);

const filled = (value) => (Array.isArray(value) ? value.length > 0
  : value && typeof value === 'object' ? Object.keys(value).length > 0
    : value !== null && value !== undefined && String(value).trim() !== '');

function hasSavedProfile(profile, cvText) {
  if (!profile?.category || needsGraduateDegree(profile)) return false;
  return filled(cvText) || Object.entries(profile).some(([key, value]) => !OPENING_CHOICE_FIELDS.has(key) && filled(value));
}

// True once the Narrative / Strategy stage has genuinely started. That happens
// when target schools are confirmed (the narrative stage begins) or the
// candidate has committed to a narrative direction. It is NOT enough for a reply
// to merely mention the word "narrative".
export function narrativeHasStarted({ chosenSchools = [], narrative = null } = {}) {
  const hasChosen = Array.isArray(chosenSchools) && chosenSchools.length > 0;
  return hasChosen || !!narrative;
}

// The stepper index, worked out from saved work only. It is the current step:
// every step before it is shown as done. Graduate indexes follow DEFAULT_STEPS
// and undergraduate indexes follow UNDERGRAD_STEPS in src/trackConfig.js.
export function completedStageIndex({
  profile = null,
  scores = null,
  programs = null,
  chosenSchools = null,
  narrative = null,
  narrativeText = null,
  strategy = null,
  cvText = '',
  essays = null,
  interviews = null,
} = {}) {
  const hasProfile = hasSavedProfile(profile, cvText);
  const hasPrograms = filled(programs);
  const hasEssay = Object.values(essays || {}).some((essay) => filled(essay?.text));

  // Undergraduate scores are filled in from any partial profile, so they do not
  // count as a completed step.
  if (profile?.category === 'Undergraduate') {
    if (hasEssay) return 5; // Essays
    if (['tests', 'testScore', 'testScores', 'sat', 'act', 'psat'].some((key) => filled(profile[key]))) return 4; // Testing
    if (hasPrograms) return 3; // Universities
    if (filled(profile.activities)) return 2; // Activities
    return hasProfile ? 1 : 0; // Roadmap, Profile
  }

  const hasChosen = filled(chosenSchools);
  // A list without confirmed schools keeps (or reopens) the choice.
  if (hasPrograms && !hasChosen) return 3; // Programs
  if (filled(interviews)) return 8; // Interview
  if (hasEssay) return 7; // Essay
  const strategyConfirmed = strategy?.status === 'confirmed' && strategy?.confirmationStatus === 'confirmed';
  if (filled(narrativeText) || filled(narrative) || strategyConfirmed) return 6; // CV
  if (hasChosen) return 4; // Narrative
  if (filled(scores)) return 2; // Analysis
  return hasProfile ? 1 : 0; // Recommender, Profile
}

// Whether the candidate has already started on their CV, for the jump-ahead
// guardrail below. This does not move the stepper.
export function cvStageOpen({ stepIdx = 0, cvStepIdx = 6, chosenSchools = [], narrative = null, cvText = '', chat = [] } = {}) {
  if (stepIdx >= cvStepIdx) return true;
  if (!narrativeHasStarted({ chosenSchools, narrative })) return false;
  return !!cvText || (chat || []).some((m) => m?.role === 'user' && CV_INTENT.test(m.text || ''));
}

// --- "You are getting ahead" explainer ------------------------------------

function stageSignals(state = {}) {
  const { scores, programs, chosenSchools, narrative, cvUnlocked } = state;
  return {
    hasScores: !!(scores && (scores.overall != null || Object.keys(scores).length)),
    hasPrograms: Array.isArray(programs) && programs.length > 0,
    hasChosen: Array.isArray(chosenSchools) && chosenSchools.length > 0,
    narrativeStarted: narrativeHasStarted({ chosenSchools, narrative }),
    narrativeChosen: !!narrative,
    cvUnlocked: !!cvUnlocked,
  };
}

// PhD/Postgraduate-Doctoral candidates never see the MBA/Graduate Upgrade/
// Pivot Narrative & Strategy stage or an "Essays" stage — they get PHD STEP 5
// (Research Positioning) and PHD STEP 7 (Statement of Purpose / Research
// Statement) instead (see api/chat.js). Callers pass state.category through
// so this guardrail's own wording never contradicts that.
function isPhdCategory(category) {
  return String(category || '').trim() === 'Postgraduate / Doctoral';
}

// The stage the candidate should focus on right now — the recommended next
// step, used to word the guardrail nudge. This is stricter than the hard
// prerequisites in explainIfTooEarly: narrative stays the focus until a
// direction is actually chosen.
export function requiredNextStage(state = {}) {
  const s = stageSignals(state);
  const isPhd = isPhdCategory(state.category);
  if (!s.hasScores) return { stage: 'Analysis', message: "Let’s finish your profile and analysis first so every recommendation is grounded in real scores." };
  if (!s.hasPrograms) return { stage: 'School list', message: "Next we build your school list, then choose targets from it." };
  if (!s.hasChosen) return { stage: 'Choose target schools', message: isPhd ? "First choose your target schools from the list, then we position your research." : "First choose your target schools from the list, then we shape your narrative." };
  if (!s.narrativeChosen) return isPhd ? { stage: 'Research Positioning', message: "Now let’s position your research." } : { stage: 'Narrative & Strategy', message: "Now let’s shape your Narrative & Strategy." };
  if (!s.cvUnlocked) return { stage: 'CV optimization', message: isPhd ? "With your research narrative underway, we can move on to optimizing your CV." : "With your narrative underway, we can move on to optimizing your CV." };
  return isPhd
    ? { stage: 'Statement of Purpose / Research Statement', message: "Your CV stage is unlocked, so your Statement of Purpose and Research Statement are next." }
    : { stage: 'Essays', message: "Your CV stage is unlocked, so essays are the next step." };
}

// Which guardrail stage a free-text request is reaching for, or null when the
// message is not a jump-ahead request.
export function requestedStage(userText = '') {
  const t = String(userText || '').toLowerCase();
  if (/\b(interviews?|mock)\b/.test(t)) return 'Interviews';
  if (/\b(essays?|personal statements?|sop)\b/.test(t)) return 'Essays';
  if (CV_INTENT.test(t)) return 'CV optimization';
  if (/\b(narrative|strategy|story)\b/.test(t)) return 'Narrative & Strategy';
  return null;
}

// If the candidate asks for a stage whose hard prerequisite is not yet met,
// return a short explanation pointing at the current required next step.
// Returns null when the request is in-bounds (the agent handles it normally).
export function explainIfTooEarly(state = {}, userText = '') {
  const wanted = requestedStage(userText);
  if (!wanted) return null;
  const s = stageSignals(state);
  const blocked =
    (wanted === 'Narrative & Strategy' && !s.hasChosen) ||
    (wanted === 'CV optimization' && !s.narrativeStarted) ||
    (wanted === 'Essays' && !s.cvUnlocked) ||
    (wanted === 'Interviews' && !s.cvUnlocked);
  return blocked ? requiredNextStage(state).message : null;
}
