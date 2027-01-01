import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import Login from './components/Login.jsx';
import PasswordReset from './components/PasswordReset.jsx';
import Register from './components/Register.jsx';
import Landing from './components/Landing.jsx';
import LegalPage from './components/LegalPage.jsx';
import CandidatePortal from './components/candidate/CandidatePortal.jsx';
import AdminPortal from './components/admin/AdminPortal.jsx';
import ContactModal from './components/ContactModal.jsx';
import { LANGUAGES } from './constants.js';
import { sayIn } from './i18n/translate.js';
import { normalizeProgramList } from '../lib/program-normalizer.js';
import { storyAsk } from '../lib/story.js';
import { buildProfileSourceBundle, withoutSourceMarkers } from '../lib/profile-source-bundle.js';
import { calculateCandidateOverall } from '../lib/candidate-kpi-schemas.js';
import { resolveOpeningPathChoice } from '../lib/onboarding.js';
import { afterFreeReply } from '../lib/platform-hints.js';
import { createSessionSaver } from './lib/sessionSaver.js';
import { onLoginEnded, watchLogin } from './lib/loginWatch.js';
import { mergeUndergrad } from '../lib/undergrad-merge.js';
import { correctionText } from '../lib/story-card.js';
import { unsavedStore, withUnsaved } from './lib/unsavedDrafts.js';
import { chatT } from './lib/chatI18n.js';
import ErrorPanel from './components/shared/ErrorPanel.jsx';
import ErrorBoundary from './components/shared/ErrorBoundary.jsx';
import { getPlan, PLAN_UPGRADE_MESSAGE } from '../lib/plan-catalog.js';
import { undergradFreeExhausted, PLAN_UPGRADE_MESSAGE_UNDERGRAD } from '../lib/undergrad-free-tier.js';
import {
  needsGraduateDegree,
  resolveGraduateDegreeChoice,
  GRADUATE_DEGREE_PROMPT,
  isGraduateDegreeQuestion,
  completedStageIndex,
  explainIfTooEarly,
  cvStageOpen,
} from '../lib/candidate-stage-flow.js';
import { fixedReply } from '../lib/fixed-turns.js';
import { linkedInSearch, startsWork } from '../lib/career-path.js';
import { processUndergradInput, runScheduledNagger } from '../lib/undergrad/engine.js';
import { normalizeUndergradAdvisorOutput } from '../lib/undergrad/advisor-output.js';
import { normalizeReminders } from '../lib/reminders.js';
import { ensureUndergradState, completeTask } from '../lib/undergrad/store.js';
import { syncRoadmap } from '../lib/undergrad/agents/roadmap-agent.js';
import { isIntakeQuestion, isRequestText, isSchoolListRequest, asksForNewList, wantsNewList } from '../lib/candidate-facts.js';
import { excludedFrom, exclusionChange, exclusionReply, keepReply, removalQuestion } from '../lib/exclusions.js';
import { asksForPlaces } from '../lib/school-places.js';
import { statedExclusions } from '../lib/intake-reading.js';
import { LIMIT_FIELDS, changesList, savedLine, statedWishes } from '../lib/stated-wishes.js';
import { isSent, reminderForDate, schoolDates, withPlanner } from '../lib/planner.js';
import { filesPlaceFor, guidesGraduates, JOURNEY_V2, PLATFORM_SHELL, usesBubbles, usesNewJourney, usesPlatformShell } from './lib/platformShell.js';
import { goalContext, goalState } from '../lib/goal.js';
import { keepChosen, savedListTab } from '../lib/platform-view.js';
import { followChoice } from '../lib/planner.js';
import { CV_OPTION, CV_QUESTION, firstWorkQuestion, isCvQuestion, isOpeningQuestion, nextWorkQuestion, noCvStep, onNoCvPath, openingChoice, openingQuestion, saysNoCv, workField } from '../lib/first-visit.js';
import { workAnswer } from '../lib/candidate-facts.js';
import { refusalOf } from './lib/refusal.js';
import { forgetSaid } from './i18n/chat-language.js';
import { freeIsUsed, keepUnfinished, NEW_SESSION, readUnfinished } from './lib/new-session.js';
import NewSessionDialog from './components/NewSessionDialog.jsx';
import { ANALYSIS_READY_QUESTION } from '../lib/analysis-summary.js';
import { firstPaidMessage, justSwitchedOn, nextStep, planRank, storyOpening, waitingRequest } from '../lib/next-step.js';
import { useDialog } from './lib/useDialog.js';
import { essayPlacement } from '../lib/essay-drafts.js';
import { degreeInfo } from '../lib/degrees.js';
import { gateProgramReadyReply } from '../lib/program-ready-gate.js';
import { PROGRAM_GENERATION_FAILURE_REPLY, hasValidProgramList, validateProgramList } from '../lib/program-validation.js';
import { buildAdvisorFallbackMessage, isCvSubmissionMessage } from '../lib/advisor-fallback-message.js';
import { savedView } from '../lib/saved-shapes.js';
import { buildReturningCandidateMessage, hasPendingQuestion } from '../lib/returning-candidate.js';
import { undergradGradeNumber, normalizeUndergradProfile, normalizeUndergradPrograms } from '../lib/undergrad-profile.js';
import { upcomingTestDatesPromptLine } from './lib/testDates.js';
import { DEFAULT_STEPS as STEPS, UNDERGRAD_STEPS, TRACK_CONFIG, getTrackConfig, resolveTrack } from './trackConfig.js';
export { STEPS, UNDERGRAD_STEPS, TRACK_CONFIG };

const SAVE_PROBLEM = {
  failed: 'Your latest changes are not saved yet. Keep this page open while we retry.',
  'signed-out': 'Your login ended. Sign in again.',
  'too-large': 'Your latest changes are not saved because there is too much text. Try removing an old document.',
};
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
if (typeof window !== 'undefined') watchLogin(window);
const LIST_YES = /^(?:(?:yes|yeah|yep|sure|ok(?:ay)?|please(?: do)?|go ahead|go for it|do it|(?:please )?try again|retry)(?:[\s,.!]+|$))+$/i;
const LIST_WAITING_PROMPT = 'Your free school list is ready to build. Should I start it now? → Recommend my portfolio | I have schools in mind | See plans';
const NAME_SCHOOLS_PROMPT = 'Which schools do you have in mind? → Recommend my portfolio';
const OUTDATED_FREE_LIST_REPLY = 'Your free plan includes one school list, and the one you have was made before you changed what you want. A new list needs a paid plan. → See plans';
const PROGRAM_LIST_RECOVERY = /\b(?:show(?: me)? (?:the )?(?:programs?|schools?|school list|university list|list)|show\s+now|sho\s+wnow|list\s+(?:of\s+)?s?hc?ools?|where (?:is|are) (?:the )?(?:programs?|school list|university list|list)|i (?:do not|don't|cannot|can't) see (?:the )?(?:programs?|schools?|list|matches)|stop asking.*show)\b/i;

const WELCOME_MESSAGE = {
  English: "Welcome — I’m glad you’re here. We’ll take this one clear step at a time.",
  Spanish: "Me alegra que estés aquí. Avanzaremos paso a paso, con claridad.",
  Hebrew: "ברוכים הבאים — שמח שאתם כאן. נתקדם יחד, צעד ברור בכל פעם.",
  Arabic: "مرحبًا — يسعدني أنك هنا. سنتقدم معًا بخطوة واضحة في كل مرة.",
  Chinese: "欢迎你——很高兴你来到这里。我们会一步一步，清晰地向前推进。",
  French: "Bienvenue — je suis ravi de vous accueillir. Nous avancerons clairement, une étape à la fois.",
  Portuguese: "Bem-vindo — fico feliz que esteja aqui. Vamos avançar com clareza, um passo de cada vez.",
};

function buildInitialChat(language, name, profile) {
  // The platform shell asks what they are applying for in the chat itself.
  if (usesNewJourney(getTrackConfig(profile || {}).key)) {
    const hello = language && language !== 'English' && WELCOME_MESSAGE[language] ? `${WELCOME_MESSAGE[language]}\n` : '';
    return [{ role: 'ai', channel: 'web', text: `${hello}${openingQuestion(name)}` }];
  }
  // The track question is now asked by the first-run OnboardingModal, not in
  // chat. The opening path answer still flows through send()/resolveOpeningPathChoice.
  return [
    { role: 'ai', channel: 'web', text: WELCOME_MESSAGE[language] || WELCOME_MESSAGE.English },
  ];
}

const INITIAL_CHAT = buildInitialChat('English');
const DATA_BLOCK_TAGS = 'PROFILE|SCORES|STRENGTHS|WEAKNESSES|PROGRAMS|CHOSEN_SCHOOLS|INSIGHTS|ESSAY|INTERVIEW_RESULT|TASKS';

// Candidates created through the current opening flow always carry one of these
// categories. Anything else (or a missing category) is a legacy/unknown profile
// for which the modern stage-order guardrails do not apply.
const MODERN_CANDIDATE_CATEGORIES = new Set(['Undergraduate', 'Graduate', 'Postgraduate / Doctoral', 'Personal Development']);
function isLegacyCandidateCategory(profile) {
  return !MODERN_CANDIDATE_CATEGORIES.has(String(profile?.category || '').trim());
}

// Stage context for AI engagement
function buildStageContext(stepIdx, profile, scores, programs, essays, tasks, strengths, lastChatTime, weaknesses) {
  const category = profile?.category;
  const isUndergrad = category === 'Undergraduate';
  const steps = isUndergrad ? UNDERGRAD_STEPS : STEPS;
  const currentStep = steps[Math.min(stepIdx, steps.length - 1)] || 'Profile';

  const daysInStage = lastChatTime ? Math.floor((Date.now() - lastChatTime) / (1000 * 60 * 60 * 24)) : 0;

  // Find the weakest scoring dimension for adaptive guidance
  const scoreWeights = getTrackConfig(profile).scoreWeights || {};
  const lowestScoreKey = scores
    ? Object.entries(scoreWeights)
        .map(([k]) => ({ key: k, val: scores[k] ?? 100 }))
        .filter(({ val }) => typeof val === 'number')
        .sort((a, b) => a.val - b.val)[0]?.key || null
    : null;

  return {
    stepIdx,
    stageName: currentStep,
    totalSteps: steps.length,
    isUndergrad,
    grade: profile?.grade,
    intendedMajor: profile?.intendedMajor || profile?.major || profile?.subjects || '',
    destination: profile?.destination || profile?.countries || '',
    daysInStage,

    // Completion tracking
    hasProfile: !!profile?.category,
    hasScores: !!scores?.overall,
    hasActivities: Array.isArray(strengths) && strengths.length > 0,
    hasUniversities: Array.isArray(programs) && programs.length > 0,
    hasTestingScore: !!scores?.testScore && scores.testScore > 0,
    hasEssays: Object.keys(essays || {}).length > 0,
    hasTasks: Array.isArray(tasks) && tasks.length > 0,

    // Actual content for adaptive questioning
    topTask: Array.isArray(tasks) && tasks.length > 0 ? tasks[0] : null,
    topWeakness: Array.isArray(weaknesses) && weaknesses.length > 0 ? weaknesses[0] : null,
    lowestScoreKey,
    scoreWeights,
    scores: scores || null,
    kpis: getTrackConfig(profile).kpis || [],
    overallScore: scores?.overall ?? null,
    pathwayType: profile?.pathwayType || null,

    // Stage-specific insights
    nextStageName: stepIdx + 1 < steps.length ? steps[stepIdx + 1] : 'Complete',
    shouldNudgeToNextStage: daysInStage > 60 || stepIdx === 3,
  };
}

// The stepper position comes from lib/candidate-stage-flow.js
// (completedStageIndex), which reads only what the candidate has saved.

// Build AI system context based on student stage for better guidance
function buildAISystemContext(stage) {
  const { isUndergrad, daysInStage, shouldNudgeToNextStage } = stage;

  let systemContext = `You are an admissions advisor guiding a student through their journey.

CURRENT STAGE: "${stage.stageName}" (Step ${stage.stepIdx + 1} of ${stage.totalSteps})
TRACK: ${isUndergrad ? 'Undergraduate' : 'Graduate/Professional'}
DATA: Profile ${stage.hasProfile ? '✓' : '✗'} · Scores ${stage.hasScores ? '✓' : '✗'} · Activities ${stage.hasActivities ? '✓' : '✗'} · Universities ${stage.hasUniversities ? '✓' : '✗'} · Testing ${stage.hasTestingScore ? '✓' : '✗'} · Essays ${stage.hasEssays ? '✓' : '✗'}`;

  if (isUndergrad) {
    systemContext += `

MANDATORY RESPONSE RULES (no exceptions):
1. Max 1-2 sentences. No paragraphs.
2. No hyphens or dashes anywhere.
3. Every message ends with → Option1 | Option2 | Option3 | Other
4. Never echo or confirm what the student said. Move forward.`;

    const gradeStr = stage.grade ? `Grade ${stage.grade}` : 'this student';
    const majorStr = stage.intendedMajor ? `(interested in ${stage.intendedMajor})` : '';
    const pathwayType = stage.pathwayType;
    const pathwayLabel = pathwayType === 'focused' ? 'focused' : pathwayType === 'exploring' ? 'still exploring' : pathwayType === 'partial' ? 'partially decided' : null;

    if (stage.grade) {
      systemContext += `

STUDENT: ${gradeStr}${pathwayLabel ? ` · Pathway: ${pathwayLabel}` : ''}${stage.intendedMajor ? ` · Interested in: ${stage.intendedMajor}` : ''}${stage.destination ? ` · Destination: ${stage.destination}` : ''}`;
    }

    if (stage.hasProfile && stage.hasScores && stage.hasUniversities) {
      // Post-snapshot: derive next question from pathway type + top task / lowest score
      if (pathwayType === 'exploring' || pathwayType === null) {
        if (!stage.hasTestingScore) {
          systemContext += `

NEXT FOCUS: Student is still exploring their direction. Ask about a subject or activity they enjoyed most recently to help uncover their interests. Keep it discovery-focused, not pressure-filled. Options should be specific subjects, clubs, or experiences, not generic.`;
        } else if (stage.topWeakness) {
          systemContext += `

NEXT FOCUS: Student is exploring. Address this gap: "${stage.topWeakness}". Ask ONE question to help them discover something new or deepen an interest. Options must be concrete activities or experiences.`;
        } else if (stage.topTask) {
          systemContext += `

NEXT FOCUS: Help exploring student with this task: "${stage.topTask}". Frame as an opportunity to discover, not a deadline. Options must be specific to that task.`;
        }
      } else if (pathwayType === 'focused') {
        if (!stage.hasTestingScore) {
          systemContext += `

NEXT FOCUS: Student is focused on ${stage.intendedMajor || 'their intended field'}. They have no SAT/ACT score yet. Ask about their testing plan. ${upcomingTestDatesPromptLine()} Use only these future dates as chip options — never a date that has already passed.`;
        } else if (stage.topWeakness) {
          systemContext += `

NEXT FOCUS: Focused student. Address this specific weakness: "${stage.topWeakness}". Ask ONE concrete question to close this gap. Options must be actionable steps in their intended field, not generic.`;
        } else if (stage.topTask) {
          systemContext += `

NEXT FOCUS: Help focused student with: "${stage.topTask}". Ask ONE specific question. Options must be field-specific actions tied to ${stage.intendedMajor || 'their focus area'}.`;
        } else if (shouldNudgeToNextStage) {
          systemContext += `

NEXT FOCUS: Student has been here ${daysInStage} days. Ask about their next concrete step in ${stage.intendedMajor || 'their field'} with specific competition, project, or activity options.`;
        }
      } else if (pathwayType === 'partial') {
        if (stage.topTask) {
          systemContext += `

NEXT FOCUS: Student is partially decided ${majorStr}. Help them commit by asking about one of their top interests: "${stage.topTask}". Options should help them choose between their two or three possible directions.`;
        } else if (!stage.hasTestingScore) {
          systemContext += `

NEXT FOCUS: Partially-decided student. Ask about testing plans. ${upcomingTestDatesPromptLine()} Offer upcoming dates from both tests — use only future dates, never past ones.`;
        }
      }
    } else if (stage.hasProfile && !stage.hasScores) {
      systemContext += `

NEXT FOCUS: Still collecting profile. Continue onboarding questions. Ask about the next missing piece: ${!stage.hasActivities ? 'activities and extracurriculars' : !stage.hasTestingScore ? `testing plans — ${upcomingTestDatesPromptLine()} Use only these future dates, never past ones` : 'goals and university preferences'}.`;
    }
  } else if (stage.hasProfile && stage.hasScores) {
    // Graduate, MBA, Postgraduate/Doctoral, Personal Development: probe every
    // KPI dimension that is missing or sitting at a low, unconfirmed score.
    // Each track has its own kpis list (trackConfig.js), so the labels and
    // descriptions below always match the dimensions actually in play —
    // never a hardcoded MBA-specific name.
    const kpiLookup = new Map((stage.kpis || []).map(([key, label, description]) => [key, { label, description }]));
    const missingGaps = [];
    const lowGaps = [];
    for (const key of Object.keys(stage.scoreWeights || {})) {
      const info = kpiLookup.get(key);
      if (!info) continue;
      const value = stage.scores ? stage.scores[key] : undefined;
      if (value === undefined || value === null) {
        missingGaps.push({ key, ...info });
      } else if (typeof value === 'number' && value <= 50) {
        lowGaps.push({ key, ...info, value });
      }
    }
    if (missingGaps.length || lowGaps.length) {
      // Missing data blocks scoring outright, so it always wins the turn's
      // focus over a low-but-present score. lowestScoreKey (already computed
      // in buildStageContext) breaks ties within whichever tier has entries.
      const isMissing = missingGaps.length > 0;
      const pool = isMissing ? missingGaps : lowGaps;
      const focusGap = pool.find(g => g.key === stage.lowestScoreKey) || pool[0];
      const remaining = [...missingGaps, ...lowGaps].filter(g => g.key !== focusGap.key).map(g => g.label);

      systemContext += isMissing
        ? `

NEXT FOCUS: The "${focusGap.label}" dimension (${focusGap.description}) has no score yet. Ask ONE direct, specific question to fill this gap before moving on.`
        : `

NEXT FOCUS: The "${focusGap.label}" dimension (${focusGap.description}) is currently scored at ${focusGap.value}/100. Explicitly confirm this with the candidate — surface the current value and ask them to confirm or correct it — rather than accepting it silently.`;

      if (remaining.length) {
        systemContext += ` Other dimensions still needing a missing-data question or score confirmation (address these on later turns, one at a time): ${remaining.join(', ')}.`;
      }
    }
  }

  return systemContext;
}

function sanitizeVisibleText(text) {
  return String(text || '')
    .replace(new RegExp(`<(${DATA_BLOCK_TAGS})>[\\s\\S]*?<\\/\\1>`, 'gi'), '')
    .replace(/<(thinking|analysis|reasoning|scratchpad|internal|hidden)>[\s\S]*?<\/\1>/gi, '')
    .replace(/<function_calls>[\s\S]*?<\/function_calls>/gi, '')
    .replace(/<invoke[\s\S]*?<\/invoke>/gi, '')
    .replace(/```(?:json)?[\s\S]*?```/gi, '')
    .replace(/<\/?(thinking|analysis|reasoning|scratchpad|internal|hidden)[^>]*>/gi, '')
    .replace(/<\/?(?:tool_use|tool_code|function_calls|invoke)[^>]*>/gi, '')
    .replace(/^\s*(?:\{[\s\S]*\}|\[[\s\S]*\])\s*$/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseBlocks(raw) {
  const extract = (tag) => {
    const m = raw.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`));
    if (!m) return null;
    let body = m[1].trim();
    // Strip markdown code fences the model sometimes wraps blocks in (```json ... ```)
    body = body.replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '').trim();
    try { return JSON.parse(body); } catch { /* fall through */ }
    // Last resort: grab the outermost {...} or [...] in case of stray leading/trailing text
    const arrMatch = body.match(/\[[\s\S]*\]/);
    const objMatch = body.match(/\{[\s\S]*\}/);
    const candidate = arrMatch?.[0] || objMatch?.[0];
    if (candidate) {
      try { return JSON.parse(candidate); } catch { return null; }
    }
    return null;
  };
  const clean = sanitizeVisibleText(raw);
  return {
    clean,
    profile: extract('PROFILE'),
    scores: extract('SCORES'),
    strengths: extract('STRENGTHS'),
    weaknesses: extract('WEAKNESSES'),
    programs: normalizeProgramList(extract('PROGRAMS')),
    chosenSchools: extract('CHOSEN_SCHOOLS'),
    insights: extract('INSIGHTS'),
    essay: extract('ESSAY'),
    interviewResult: extract('INTERVIEW_RESULT'),
    tasks: extract('TASKS'),
  };
}

function safeVisibleReply(raw, parsed, currentProfile) {
  const clean = sanitizeVisibleText(parsed.clean || '');
  const category = parsed.profile?.category || currentProfile?.category;
  const isUndergrad = category === 'Undergraduate';
  if (parsed.profile && parsed.scores && parsed.programs) {
    if (isUndergrad) {
      return clean || 'Your university matches are ready — check the University List tab to see your Reach, Target, and Likely schools.';
    }
    // Prefer the AI's actual text (which should now include a follow-up question)
    return clean || 'Your analysis is live in the Analysis tab — head there to see your scores and school matches.';
  }
  if (clean) return clean;
  if (parsed.programs) {
    return isUndergrad
      ? 'Your university matches are live in the University List tab.'
      : 'Your portfolio is live in the Analysis tab.';
  }
  // Never leave the candidate at a dead end after picking schools: if the model
  // sent no visible question with the CHOSEN_SCHOOLS block, hand them the next move.
  if (parsed.chosenSchools) return 'Your target schools are locked in. Type "next" and we\'ll start shaping your narrative.';
  if (parsed.essay) {
    return parsed.essayKept
      ? 'Your draft is unchanged. The suggested text is beside it in the essay editor.'
      : `Your essay draft is saved in ${filesPlaceFor(getTrackConfig({ ...currentProfile, ...parsed.profile }).key)}.`;
  }
  if (parsed.interviewResult) return 'Your interview results are saved.';
  if (parsed.scores || parsed.profile) {
    return isUndergrad
      ? 'Your profile is updated in the Advisor.'
      : 'Your profile analysis is live in the Analysis tab.';
  }
  return sanitizeVisibleText(raw) || 'Done — I updated your workspace.';
}

function loadAuth() {
  try {
    const s = localStorage.getItem('pathway_auth');
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

function loadAiConfig() {
  try {
    const s = localStorage.getItem('pathway_ai_config');
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}

const PLAN_CHOSEN = {
  free: 'You are on the Free plan.',
  ai: 'AI is your plan. Your story, essays and Community are open.',
  ai_strategy: 'AI + Strategy is your plan. Everything is open, including Live Chat.',
};
// Grades 9 and 10 have no story or essays yet.
const planChosen = (plan, profile) => (plan === 'ai' && profile?.category === 'Undergraduate' && undergradGradeNumber(profile) !== null && undergradGradeNumber(profile) <= 10
  ? 'AI is your plan. Your practice tests and Community are open.' : PLAN_CHOSEN[plan]);

function loadPlan() {
  try {
    const s = localStorage.getItem('pathway_plan');
    if (s === 'aiStrategist') return 'ai_strategy';
    if (s === 'pathwayAI') return 'ai';
    return getPlan(s).key;
  } catch { return 'free'; }
}

function loadLanguage() {
  try {
    const s = localStorage.getItem('pathway_language');
    return s && LANGUAGES.includes(s) ? s : 'English';
  } catch { return 'English'; }
}

function createSessionId() {
  const randomPart = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  return `session_${randomPart}`;
}

function weightedOverallScore(scores, profile) {
  return calculateCandidateOverall(scores, profile);
}

function safeDocBaseName(value, fallback) {
  const raw = String(value || '').trim() || fallback;
  return raw
    .replace(/^\s*#+\s*/, '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90) || fallback;
}

function titleFromText(text, fallback) {
  const firstLine = withoutSourceMarkers(text).split('\n').map(line => line.trim()).find(Boolean);
  if (!firstLine) return fallback;
  return safeDocBaseName(firstLine.replace(/[:\-–—]\s*$/, ''), fallback);
}

function uniqueDocumentName(existingDocs, desiredName, currentId = null) {
  const names = new Set((existingDocs || []).filter(doc => doc.id !== currentId).map(doc => doc.name));
  if (!names.has(desiredName)) return desiredName;
  let index = 1;
  let next = `${desiredName} (${index})`;
  while (names.has(next)) {
    index += 1;
    next = `${desiredName} (${index})`;
  }
  return next;
}

// The longest a review is waited for. The server's own limit is shorter.
const ESSAY_LIMIT_MS = 130_000;

export default function App() {
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('reset_token'));
  useEffect(() => {
    if (resetToken) window.history.replaceState({}, '', window.location.pathname + window.location.search);
  }, [resetToken]);
  const [auth, setAuthState] = useState(loadAuth); // {token, user} | null
  useEffect(() => { sessionStorage.removeItem('pathway_signed_out'); }, []);

  const [screen, setScreen] = useState(() => {
    if (new URLSearchParams(window.location.hash.slice(1)).has('reset_token')) return 'password-reset';
    const saved = loadAuth();
    if (!saved) return sessionStorage.getItem('pathway_signed_out') ? 'login' : 'landing';
    return ['admin', 'consultant'].includes(saved.user?.role) ? 'admin' : 'candidate';
  });
  const [role, setRole] = useState('candidate');
  const [showPw, setShowPw] = useState(false);
  // A reload stays on the tab that was open.
  const [candTab, setCandTab] = useState(() => {
    const open = window.history.state;
    return open?.pjTab && open.pjUser === loadAuth()?.user?.id ? open.pjTab : 'advisor';
  });
  // True once the candidate session has finished hydrating from the server, so
  // the first-run onboarding modal only appears after we actually know whether
  // the candidate has a track/category (avoids a flash for returning users).
  const [sessionHydrated, setSessionHydrated] = useState(false);
  // The login whose saved session is what's on screen. Nothing is saved until
  // this matches the current login, so one account's data can never be written
  // to another.
  const [hydratedToken, setHydratedToken] = useState(null);
  const [saveStatus, setSaveStatus] = useState('saved');
  // Two copies of a draft that were both changed, waiting for the student.
  const [draftConflicts, setDraftConflicts] = useState({});
  // The signed-in account's own record of what the server has not confirmed.
  const unsavedRef = useRef(null);
  // The saved session could not be loaded; the login itself is still good.
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [docTab, setDocTab] = useState('editor');
  const [adminTab, setAdminTab] = useState('feed');
  const [sel, setSel] = useState(0);
  const [narrative, setNarrative] = useState(null);
  const [narrativeText, setNarrativeText] = useState(null);
  const [narrativeTextUpdatedAt, setNarrativeTextUpdatedAt] = useState(null);
  const [narrativeCoaching, setNarrativeCoaching] = useState(null);
  const [strategy, setStrategy] = useState(null);
  const [toast, setToast] = useState('');
  const [chat, setChat] = useState(INITIAL_CHAT);
  const [sessionId, setSessionId] = useState(createSessionId);
  // A reply typed in a tab that had to reload comes back in the box.
  const [input, setInput] = useState(() => sessionStorage.getItem('pathway_unsent') || '');
  useEffect(() => { sessionStorage.removeItem('pathway_unsent'); }, []);
  const typedRef = useRef('');
  typedRef.current = input;
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState(null);
  const [scores, setScores] = useState(null);
  const [strengths, setStrengths] = useState(null);
  const [weaknesses, setWeaknesses] = useState(null);
  const [tasks, setTasks] = useState(null);
  const [completedTasks, setCompletedTasks] = useState({});
  const [programs, setPrograms] = useState(null);
  const [chosenSchools, setChosenSchools] = useState(null);
  const [cvText, setCvText] = useState('');
  const [cvFile, setCvFile] = useState(null);
  const [essayText, setEssayText] = useState('');
  // The last rewrite: the draft it replaced, or a suggestion not applied.
  const [rewriteNote, setRewriteNote] = useState(null);
  // What the candidate has written right now, for replies that arrive later.
  const essayStateRef = useRef({ essays: {}, essayText: '', essaySchool: '' });
  const schoolsRef = useRef({ programs: null, chosen: null });
  // Strategist replies not yet opened in Live Chat.
  const [strategistUnread, setStrategistUnread] = useState({ count: 0, latestAt: 0 });
  const [essaySchool, setEssaySchool] = useState('');
  const [essayQuestion, setEssayQuestion] = useState('');
  const [essays, setEssays] = useState({});
  essayStateRef.current = { essays, essayText, essaySchool };
  schoolsRef.current = { programs, chosen: chosenSchools };
  const [documents, setDocuments] = useState([]);
  const [scholarships, setScholarships] = useState([]);
  const [interviews, setInterviews] = useState({});
  const [insights, setInsights] = useState(null);
  // A school list is on its way.
  const [buildingList, setBuildingList] = useState(false);
  // The last feedback on a draft, shown in AI Insights.
  // One review per school. `essayReview` is the one for the open draft, or the
  // latest, which is what the old layout shows.
  const [essayReviews, setEssayReviews] = useState({});
  const [reviewError, setReviewError] = useState(null);
  // Deadlines and plan changes typed in the platform shell.
  const [planner, setPlanner] = useState({});
  schoolsRef.current.planner = planner;
  // Undergrad Candidate-Building Engine state (roadmap/tasks/calendar/reminders/
  // alerts/progress/notes/log). Undergraduate candidates only.
  const [undergrad, setUndergrad] = useState(null);
  const undergradRef = useRef(null);
  undergradRef.current = undergrad;
  const [reminders, setReminders] = useState([]);
  // The turn that got no reply, so the candidate can send it again in one tap.
  const [failedTurn, setFailedTurn] = useState(null);
  const [retryTurn, setRetryTurn] = useState(null);
  const [work, setWork] = useState(null); // What is being waited for, or what went wrong with it.
  const sessionEpoch = useRef(0); // Moves on "New session"; late answers to the old one are dropped.
  const abortRef = useRef(null);
  const stoppedRef = useRef(false);
  // Set when a returning candidate lands on a question they had not answered.
  const [resumedQuestion, setResumedQuestion] = useState(false);
  const [override, setOverride] = useState(0);
  const [showCvModal, setShowCvModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  // The candidate's own open plan request, and their strategist's name.
  const [openRequest, setPlanRequest] = useState(null);
  // Where choosing a plan switches it on, there is nothing to ask for or wait for.
  const [instantPlans, setInstantPlans] = useState(false);
  const planRequest = instantPlans ? null : openRequest;
  const [strategist, setStrategist] = useState('');
  const [cvDraft, setCvDraft] = useState('');
  const [cvFileTextDraft, setCvFileTextDraft] = useState('');
  const [cvFileDraft, setCvFileDraft] = useState(null);
  const [cvExtra, setCvExtra] = useState('');
  const cvDialog = useDialog(() => { setShowCvModal(false); setCvDraft(''); setCvFileTextDraft(''); setCvFileDraft(null); setCvExtra(''); });
  const [aiConfig, setAiConfigState] = useState(loadAiConfig);
  const [plan, setPlanState] = useState(loadPlan);
  const [language, setLanguageState] = useState(loadLanguage);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [adminSecret, setAdminSecret] = useState(() => sessionStorage.getItem('pathway_admin_secret') || '');
  const toastTimerRef = useRef(null);
  const sessionSaverRef = useRef(null);
  const snapshotRef = useRef(null);
  const [staffEdits, setStaffEdits] = useState(null);
  // A consultant changed something while this tab was open: show their version.
  const applyStaffUpdatesRef = useRef(null);
  applyStaffUpdatesRef.current = (body, token) => {
    const updates = body?.staffUpdates;
    if (!updates || token !== auth?.token) return;
    const setters = { override: (v) => setOverride(v ?? 0), scores: setScores, narrativeText: setNarrativeText, narrativeTextUpdatedAt: setNarrativeTextUpdatedAt };
    for (const [field, value] of Object.entries(updates)) {
      if (field === 'consultantNotes') setProfile(prev => ({ ...(prev || {}), consultantNotes: value }));
      else setters[field]?.(value);
    }
    setStaffEdits(body.staffEdits || null);
  };
  // The server holds something this tab does not, such as a reply that arrived
  // after the tab gave up on it, or work done in another tab.
  const failedTurnRef = useRef(null);
  failedTurnRef.current = failedTurn;
  const busyRef = useRef(false);
  busyRef.current = busy;
  const retryingRef = useRef(false);
  const applyLatestRef = useRef(null);
  applyLatestRef.current = (latest, token, sent) => {
    if (token !== auth?.token) return;
    const local = snapshotRef.current || {};
    const updates = sessionSaver.absorb(latest, local, sent);
    const setters = { chat: setChat, profile: setProfile, scores: setScores, strengths: setStrengths, weaknesses: setWeaknesses, tasks: setTasks, programs: setPrograms, chosenSchools: setChosenSchools, essays: setEssays, documents: setDocuments, interviews: setInterviews, insights: setInsights, essayReviews: setEssayReviews, reminders: value => setReminders(normalizeReminders(value)), planner: setPlanner, narrative: setNarrative, narrativeText: setNarrativeText, narrativeTextUpdatedAt: setNarrativeTextUpdatedAt, narrativeCoaching: setNarrativeCoaching, strategy: setStrategy };
    for (const [field, value] of Object.entries(updates)) setters[field]?.(value);
    if (updates.editor) {
      setEssayText(updates.editor.text);
      setEssayQuestion(updates.editor.question);
    }
    if (latest.draftConflicts) setDraftConflicts(latest.draftConflicts);
    // The new journey keeps both copies on the server and asks in the sheet.
    if (updates.otherDraft && !usesNewJourney(getTrackConfig(local.profile || {}).key)) {
      // Typing here stays in the editor; the version saved elsewhere is kept too.
      const { school, text } = updates.otherDraft;
      saveDocument({ name: `Other version - Essay - ${school}`, type: 'essay', source: 'Another tab', status: 'Ready', text, linkedSchool: school, linkedWorkflow: 'essay_editor' });
      showToast('This essay also changed elsewhere. That version is in Documents.');
    }
    if (updates.scores?.overall !== undefined) setOverride(latest.override || updates.scores.overall);
    const failed = failedTurnRef.current;
    if (!local.scores && updates.scores && failed && !busyRef.current) {
      failedTurnRef.current = null;
      setFailedTurn(null);
      setChat(prev => [...prev.filter(m => !(m.role === 'ai' && m.text === failed.message)), { role: 'ai', channel: 'web', text: ANALYSIS_READY_QUESTION }]);
    }
  };
  if (!sessionSaverRef.current) {
    sessionSaverRef.current = createSessionSaver({
      store: { read: () => unsavedRef.current?.read() ?? null, write: record => unsavedRef.current?.write(record) },
      unfinished: note => keepUnfinished(loadAuth()?.user?.id, note),
      onStatus: setSaveStatus,
      onSaved: (body, token, sent) => {
        applyStaffUpdatesRef.current?.(body, token);
        if (body?.latest) applyLatestRef.current?.(body.latest, token, sent);
      },
      onStale: ({ unsent }) => {
        const keep = [unsent, typedRef.current].filter(Boolean).join('\n');
        if (keep) sessionStorage.setItem('pathway_unsent', keep);
        window.location.reload();
      },
    });
  }
  const sessionSaver = sessionSaverRef.current;

  // Reads the saved session again and shows anything newer. Returns it, or null.
  const refreshSession = useCallback(async () => {
    if (!auth?.token) return null;
    try {
      const res = await fetch('/api/session', { headers: { Authorization: `Bearer ${auth.token}` } });
      if (!res.ok) return null;
      const { data } = await res.json();
      if (!data || Number(data.stateVersion || 0) <= sessionSaver.stateVersion()) return null;
      if (data.sessionId && snapshotRef.current && data.sessionId !== snapshotRef.current.sessionId) return null;
      applyLatestRef.current?.(data, auth.token);
      return data;
    } catch { return null; }
  }, [auth?.token, sessionSaver]);

  const setAiConfig = useCallback((next) => {
    setAiConfigState(next);
    if (next && Object.keys(next).length) {
      localStorage.setItem('pathway_ai_config', JSON.stringify(next));
    } else {
      localStorage.removeItem('pathway_ai_config');
    }
  }, []);

  const setAuth = useCallback((next) => {
    setAuthState(next);
    if (next) localStorage.setItem('pathway_auth', JSON.stringify(next));
    else localStorage.removeItem('pathway_auth');
  }, []);

  const planChosenAt = useRef(0);
  // The plan as the server has it now, for a page that was already open.
  const followPlan = useCallback((token, nextPlan, request, name) => {
    setPlanState(nextPlan);
    localStorage.setItem('pathway_plan', nextPlan);
    // The same request stays as it is; one sent a moment ago may not be in this answer yet.
    setPlanRequest(prev => {
      if (request) return prev?.plan === request.plan && prev.createdAt === request.createdAt ? prev : request;
      return waitingRequest(prev, nextPlan) && Date.now() - prev.createdAt < 60_000 ? prev : null;
    });
    if (name) setStrategist(name);
    setAuthState(prev => {
      if (prev?.token !== token || !prev.user || prev.user.plan === nextPlan) return prev;
      const next = { ...prev, user: { ...prev.user, plan: nextPlan } };
      // Another tab may have signed in to a different account since.
      if (loadAuth()?.token === token) localStorage.setItem('pathway_auth', JSON.stringify(next));
      return next;
    });
  }, []);

  const setLanguage = useCallback((next) => {
    setLanguageState(next);
    localStorage.setItem('pathway_language', next);
    // Only the untouched welcome message is swapped; a real conversation is kept.
    setChat(prev => (prev.length <= 1 ? buildInitialChat(next, auth?.user?.name, snapshotRef.current?.profile) : prev));
  }, [auth?.user?.name]);

  // Pick up the session token (or error) handed back by /api/oauth-callback after
  // a Google/Outlook sign-in redirect, then strip it from the URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthCode = params.get('oauth_code');
    const oauthError = params.get('oauth_error');
    if (!oauthCode && !oauthError) return;
    if (oauthCode) {
      // Trade the one-time code for a session. It only works in the browser that signed in.
      fetch('/api/oauth-callback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: oauthCode }) })
        .then(async (res) => {
          const body = await res.json();
          if (!res.ok) throw new Error(body.error);
          setAuth({ token: body.token, user: null }); setScreen('candidate');
        })
        .catch(() => { setAuthError('Sign-in did not finish. Please try again.'); setScreen('login'); });
    }
    // Keep the reason on the sign-in page: a toast disappears before it is read.
    else { setAuthError(oauthError); setScreen('login'); }
    params.delete('oauth_code');
    params.delete('oauth_error');
    const rest = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (rest ? `?${rest}` : ''));
  }, [setAuth]);

  // Hydrate the candidate's session from the server whenever we have a token
  // (on initial load with a remembered token, and right after login/register).
  useEffect(() => {
    if (!auth?.token || resetToken) return;
    let cancelled = false;
    setSessionHydrated(false);
    (async () => {
      try {
        // A "New session" that was cut off is finished before anything is shown.
        const cut = readUnfinished(auth.user?.id);
        if (cut) {
          const done = await fetch('/api/session', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
            body: JSON.stringify({ partial: true, reset: true, clear: true, again: true, ...cut, data: {} }), signal: AbortSignal.timeout?.(30000),
          });
          if (done.ok) keepUnfinished(auth.user?.id, null);
          else if (done.status !== 401 && done.status !== 403) throw new Error('unavailable');
        }
        // A request that never answers ends as a failed one, with Try again.
        const res = await fetch('/api/session', { headers: { Authorization: `Bearer ${auth.token}` }, signal: AbortSignal.timeout?.(20000) });
        // Only a refused login signs out. Anything else is offered again.
        if (res.status === 401 || res.status === 403) {
          if (!cancelled) { sessionSaver.cancel(); setAuth(null); setScreen('login'); setAuthError(SAVE_PROBLEM['signed-out']); }
          return;
        }
        if (!res.ok) throw new Error('unavailable');
        const { data: serverData, user, planRequest: savedRequest, strategist: assigned, instantPlans: instant } = await res.json();
        if (cancelled) return;
        // Anything typed here that never reached the server is put back first.
        unsavedRef.current = user?.id && user.role !== 'admin' && user.role !== 'consultant' ? unsavedStore(user.id) : null;
        const { data, restored } = unsavedRef.current ? withUnsaved(serverData, unsavedRef.current) : { data: serverData, restored: null };
        setLoadFailed(false);
        setPlanRequest(savedRequest || null);
        setInstantPlans(!!instant);
        setStrategist(assigned || '');
        if (user) {
          // Another tab may have signed in to a different account since.
          const stored = loadAuth();
          if (!stored || stored.token === auth.token) setAuth({ token: auth.token, user });
          else setAuthState({ token: auth.token, user });
          setPlanState(user.plan || 'free');
          localStorage.setItem('pathway_plan', user.plan || 'free');
        }
        if (user?.role === 'admin' || user?.role === 'consultant') {
          setScreen('admin');
          setSessionHydrated(true);
          return;
        }
        const loadedChat = data?.chat?.length ? data.chat : buildInitialChat(loadLanguage(), user?.name, data?.profile);
        const rawLoadedProfile = data?.profile || null;
        const loadedProfile = rawLoadedProfile?.category === 'Undergraduate' ? normalizeUndergradProfile(rawLoadedProfile) : rawLoadedProfile;
        const loadedScores = data?.scores || null;
        const loadedPrograms = normalizeProgramList(data?.programs) || null;
        const loadedStrengths = data?.strengths || null;
        const loadedEssays = data?.essays || {};

        const returnWelcomeKey = `pathway_return_welcome_${user?.id || data?.sessionId || 'candidate'}`;
        // The new journey says where they are in its goal line; no welcome line is added.
        const returnMessage = sessionStorage.getItem(returnWelcomeKey) || usesNewJourney(getTrackConfig(loadedProfile || {}).key) ? null : buildReturningCandidateMessage({
          user,
          profile: loadedProfile,
          scores: loadedScores,
          programs: loadedPrograms,
          chosenSchools: data?.chosenSchools,
          narrative: data?.narrative,
          cvText: data?.cvText,
          essays: loadedEssays,
          interviews: data?.interviews,
          chat: loadedChat,
          undergrad: data?.undergrad,
          plan: user?.plan || 'free',
          step: usesNewJourney(getTrackConfig(loadedProfile || {}).key)
            ? nextStep({ ...savedView(data || {}), profile: loadedProfile, plan: user?.plan || 'free', planRequest: instant ? null : savedRequest, instantPlans: !!instant }) : undefined,
        });
        setChat(returnMessage ? [...loadedChat, { role: 'ai', channel: 'web', text: returnMessage }] : loadedChat);
        // Nothing was left unfinished on the day the new plan starts.
        const switchedOn = usesNewJourney(getTrackConfig(loadedProfile || {}).key) && justSwitchedOn(loadedProfile, user?.plan || 'free');
        if (switchedOn) sessionStorage.setItem(returnWelcomeKey, '1');
        if (!switchedOn && !sessionStorage.getItem(returnWelcomeKey) && loadedChat.length > 1 && hasPendingQuestion(loadedChat)) {
          setResumedQuestion(true);
          sessionStorage.setItem(returnWelcomeKey, '1');
        }
        if (returnMessage) sessionStorage.setItem(returnWelcomeKey, '1');
        setReminders(normalizeReminders(data?.reminders));
        setFailedTurn(null);
        // A message still unanswered shows its waiting, failed or stopped card.
        setWork(null);
        const unanswered = loadedChat.filter(m => m.role === 'user' || m.role === 'ai').at(-1);
        if (unanswered?.role === 'user' && unanswered.sourceMessageId?.startsWith('u-') && usesNewJourney(getTrackConfig(loadedProfile || {}).key)) {
          const kind = isCvSubmissionMessage(unanswered.text) ? 'cv' : 'message';
          setWork({ kind, rid: unanswered.sourceMessageId.slice(2), text: unanswered.text, startedAt: unanswered.at || Date.now(), status: unanswered.state || 'running', resumed: !unanswered.state, saved: true });
        }
        setSessionId(data?.sessionId || createSessionId());
        setProfile(loadedProfile);
        setScores(loadedScores);
        setStrengths(loadedStrengths);
        setWeaknesses(data?.weaknesses || null);
        setTasks(data?.tasks || null);
        setCompletedTasks(data?.completedTasks || {});
        setPrograms(loadedPrograms);
        setChosenSchools(data?.chosenSchools || null);
        setCvText(data?.cvText || '');
        setCvFile(data?.cvFile || null);
        setEssayText(data?.essayText || '');
        setEssaySchool(data?.essaySchool || '');
        setEssayQuestion(data?.essayQuestion || '');
        setEssays(loadedEssays);
        setDocuments(data?.documents || []);
        setScholarships(Array.isArray(data?.scholarships) ? data.scholarships : []);
        setInterviews(data?.interviews || {});
        setInsights(data?.insights || null);
        // A review saved before there was one per school is filed under its school.
        setEssayReviews(data?.essayReviews || (data?.essayReview ? { [data.essayReview.school || '']: data.essayReview } : {}));
        setPlanner(data?.planner || {});
        setNarrative(data?.narrative || null);
        setNarrativeText(data?.narrativeText || null);
        setNarrativeTextUpdatedAt(data?.narrativeTextUpdatedAt || null);
        setNarrativeCoaching(data?.narrativeCoaching || null);
        setStrategy(data?.strategy || data?.narrativeCoaching?.strategy || null);
        const isUndergrad = loadedProfile?.category === 'Undergraduate';
        const loadedUndergrad = data?.undergrad || null;
        setUndergrad(isUndergrad && loadedUndergrad
          ? runScheduledNagger(loadedUndergrad, { candidateId: user?.id, candidateName: user?.name, now: Date.now() }).state
          : loadedUndergrad);
        setOverride(data?.override ?? data?.scores?.overall ?? 0);
        setStaffEdits(data?.staffEdits || null);
        // What the server holds, so that only later changes are sent back.
        sessionSaver.setBase({ ...(serverData || {}), override: serverData?.override ?? serverData?.scores?.overall ?? 0 }, restored);
        setDraftConflicts(serverData?.draftConflicts || {});
        setSessionHydrated(true);
        setHydratedToken(auth.token);
        setSaveStatus(restored ? 'saving' : 'saved');

      } catch (error) {
        console.error('[session] load failed:', error);
        if (!cancelled) setLoadFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [auth?.token, setAuth, resetToken, loadAttempt]);

  // First-time candidates must confirm details only on their first login
  // For OAuth users: force Settings if they don't have firstLoginSetupComplete (false means not yet confirmed)
  // For password users and existing users: no forced Settings
  const requiresOAuthDetails = auth?.user?.oauthProvider && auth?.user?.firstLoginSetupComplete === false;

  useEffect(() => {
    if (screen === 'candidate' && requiresOAuthDetails) setCandTab('settings');
  }, [screen, requiresOAuthDetails]);

  // Keep server-side online state accurate. If the tab closes without a formal
  // logout, the two-minute activity window expires and offline routing resumes.
  useEffect(() => {
    if (screen !== 'candidate' || !auth?.token) return undefined;
    const heartbeat = () => { const asked = Date.now(); return fetch('/api/activity', {
      method: 'POST',
      headers: { Authorization: `Bearer ${auth.token}` },
    })
      .then(res => (res.ok ? res.json() : null))
      .then(body => {
        if (stopped || !body) return;
        if (body.unread) setStrategistUnread(body.unread);
        // An answer asked for before a plan was chosen here is already out of date.
        if (body.plan && asked > planChosenAt.current) followPlan(auth.token, body.plan, body.planRequest, body.strategist);
      })
      .catch(() => {}); };
    let stopped = false;
    heartbeat();
    const interval = setInterval(heartbeat, 60_000);
    // Coming back to the page shows a plan switched on meanwhile straight away.
    const back = () => { if (document.visibilityState === 'visible') heartbeat(); };
    document.addEventListener('visibilitychange', back);
    return () => { stopped = true; clearInterval(interval); document.removeEventListener('visibilitychange', back); };
  }, [screen, auth?.token, followPlan]);

  // Candidate-specific navigation telemetry powers the admin activity trace.
  // It records meaningful tab changes only; the regular online heartbeat stays quiet.
  useEffect(() => {
    if (screen !== 'candidate' || !auth?.token || !candTab) return;
    fetch('/api/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify({ event: 'navigation', tab: candTab }),
    }).catch(() => {});
  }, [screen, auth?.token, candTab]);

  // Persist the candidate's session to their account, debounced
  // The stepper follows saved work, so it is derived rather than advanced.
  const stepIdx = useMemo(() => completedStageIndex({
    profile, scores, programs, chosenSchools, narrative, narrativeText, strategy, cvText, essays, interviews,
  }), [profile, scores, programs, chosenSchools, narrative, narrativeText, strategy, cvText, essays, interviews]);

  useEffect(() => {
    if (!auth?.token || hydratedToken !== auth.token) return;
    snapshotRef.current = { sessionId, chat, stepIdx, profile, scores, strengths, weaknesses, tasks, completedTasks, programs: normalizeProgramList(programs, { profile }) || programs, chosenSchools, cvText, cvFile, essayText, essaySchool, essayQuestion, essays, documents, scholarships, interviews, insights, essayReviews, planner, narrative, narrativeText, narrativeTextUpdatedAt, narrativeCoaching, strategy, undergrad, reminders, override, staffEdits };
    if (chat.length > 1 || profile) sessionSaver.schedule(auth.token, snapshotRef.current);
  }, [auth?.token, sessionId, chat, stepIdx, profile, scores, strengths, weaknesses, tasks, completedTasks, programs, chosenSchools, cvText, cvFile, essayText, essaySchool, essayQuestion, essays, documents, scholarships, interviews, insights, essayReviews, planner, narrative, narrativeText, narrativeTextUpdatedAt, narrativeCoaching, strategy, undergrad, reminders, override, staffEdits, hydratedToken, sessionSaver]);

  // Send what is waiting when the page is hidden or closed.
  useEffect(() => {
    const flush = () => sessionSaver.flushOnExit();
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sessionSaver]);

  // A turn that got no reply may still have finished on the server.
  useEffect(() => {
    if (!failedTurn) return;
    (async () => {
      await sessionSaver.flush();
      await refreshSession();
    })();
  }, [failedTurn, sessionSaver, refreshSession]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), Math.max(2600, String(msg || '').length * 70));
  }, []);

  // What the menu calls the place where files are kept.
  const filesPlace = filesPlaceFor(getTrackConfig(profile || {}).key);
  const saveDocument = useCallback((doc) => {
    let savedDoc;
    setDocuments(prev => {
      const existingIndex = doc.id ? prev.findIndex(item => item.id === doc.id) : -1;
      const existing = existingIndex >= 0 ? prev[existingIndex] : null;
      const baseName = safeDocBaseName(doc.name, `${doc.type || 'Document'} - ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`);
      const name = existing ? existing.name : uniqueDocumentName(prev, baseName);
      savedDoc = {
        ...(existing || {}),
        id: existing?.id || doc.id || `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        type: doc.type || existing?.type || 'other',
        source: doc.source || existing?.source || 'Simulation',
        status: doc.status || existing?.status || 'Ready',
        text: doc.text ?? existing?.text ?? '',
        file: doc.file ?? existing?.file ?? null,
        linkedSchool: doc.linkedSchool ?? existing?.linkedSchool ?? '',
        linkedWorkflow: doc.linkedWorkflow ?? existing?.linkedWorkflow ?? '',
        version: (existing?.version || 0) + 1,
        createdAt: existing?.createdAt || Date.now(),
        updatedAt: Date.now(),
      };
      if (existingIndex >= 0) {
        const next = [...prev];
        next[existingIndex] = savedDoc;
        return next;
      }
      return [savedDoc, ...prev];
    });
    showToast(`${savedDoc?.name || 'Document'} saved to ${filesPlace}.`);
    return savedDoc;
  }, [showToast, filesPlace]);

  const archiveDocument = useCallback((id) => {
    setDocuments(prev => prev.map(doc => doc.id === id ? { ...doc, status: 'Archived', updatedAt: Date.now() } : doc));
    showToast('Document archived.');
  }, [showToast]);

  const go = useCallback((s) => { setAuthError(''); setScreen(s); window.scrollTo(0, 0); }, []);

  const login = useCallback(async (email, password) => {
    setAuthBusy(true); setAuthError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: email, password }),
      });
      const data = await res.json();
      if (!res.ok) { setAuthError(data.error || 'Login failed.'); return; }
      setAuth({ token: data.token, user: data.user });
      setPlanState(data.user?.plan || 'free');
      localStorage.setItem('pathway_plan', data.user?.plan || 'free');
      setScreen(['admin', 'consultant'].includes(data.user?.role) ? 'admin' : 'candidate'); window.scrollTo(0, 0);
    } catch { setAuthError('Connection issue. Please try again.'); }
    finally { setAuthBusy(false); }
  }, [setAuth]);

  const register = useCallback(async ({ name, residency, email, age, password }) => {
    setAuthBusy(true); setAuthError('');
    try {
      const res = await fetch('/api/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, residency, email, age, password }),
      });
      const data = await res.json();
      if (!res.ok) { setAuthError(data.error || 'Registration failed.'); return; }
      setAuth({ token: data.token, user: data.user });
      setPlanState(data.user?.plan || 'free');
      localStorage.setItem('pathway_plan', data.user?.plan || 'free');
      setScreen('candidate'); window.scrollTo(0, 0);
    } catch { setAuthError('Connection issue. Please try again.'); }
    finally { setAuthBusy(false); }
  }, [setAuth]);

  const adminAuth = useCallback(async (secret) => {
    setAuthBusy(true); setAuthError('');
    try {
      const res = await fetch('/api/admin-auth', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret }),
      });
      const data = await res.json();
      if (!res.ok) { setAuthError(data.error || 'Invalid access code.'); return; }
      setAdminSecret(secret);
      sessionStorage.setItem('pathway_admin_secret', secret);
      setAuth(null);
      setScreen('admin'); window.scrollTo(0, 0);
    } catch { setAuthError('Connection issue. Please try again.'); }
    finally { setAuthBusy(false); }
  }, []);

  // The login ran out. Nothing is thrown away: what was not saved stays on this
  // device, and what is in the message box comes back after signing in.
  const [loginEnded, setLoginEnded] = useState(false);
  const loginRef = useRef(null);
  loginRef.current = { token: auth?.token, ended: loginEnded };
  useEffect(() => onLoginEnded(token => { if (token === loginRef.current?.token) setLoginEnded(true); }), []);
  useEffect(() => { setLoginEnded(false); }, [auth?.token]);
  const signInAgain = useCallback(() => {
    if (auth?.user?.id && typedRef.current) sessionStorage.setItem('pathway_ended', JSON.stringify({ user: auth.user.id, input: typedRef.current }));
    if (auth?.user?.id) sessionStorage.setItem('pathway_back_to', auth.user.id);
    sessionSaver.cancel();
    sessionStorage.setItem('pathway_signed_out', '1');
    setAuth(null);
    window.location.reload();
  }, [auth?.user?.id, setAuth, sessionSaver]);
  useEffect(() => {
    if (!sessionHydrated || !auth?.user?.id) return;
    let held = null;
    try { held = JSON.parse(sessionStorage.getItem('pathway_ended')); } catch { /* nothing held */ }
    // Changes typed in Settings are waiting there.
    if (sessionStorage.getItem('pathway_back_to') === auth.user.id) {
      sessionStorage.removeItem('pathway_back_to');
      if (sessionStorage.getItem(`pj_settings_${auth.user.id}`)) setCandTab('settings');
    }
    if (held?.user !== auth.user.id) return;
    sessionStorage.removeItem('pathway_ended');
    setInput(now => now || held.input);
  }, [sessionHydrated, auth?.user?.id]);

  // Each tab is a page of history, so Back returns to the one before.
  useEffect(() => {
    if (screen !== 'candidate' || !auth?.user?.id) return;
    const open = window.history.state;
    const next = { ...(open || {}), pjTab: candTab, pjUser: auth.user.id };
    const chatTab = tab => (tab === 'studentProfile' ? 'advisor' : tab);
    if (!open?.pjTab || open.pjUser !== auth.user.id || chatTab(open.pjTab) === chatTab(candTab)) window.history.replaceState(next, '');
    else window.history.pushState(next, '');
  }, [screen, auth?.user?.id, candTab]);
  useEffect(() => {
    const back = event => { if (event.state?.pjTab) setCandTab(event.state.pjTab); };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  // Saves anything outstanding, then reloads the page so nothing belonging to
  // this account (including a reply still on its way) is left in memory for the
  // next person who signs in on this device.
  const signOut = useCallback(async () => {
    if (loginRef.current?.ended) { signInAgain(); return; }
    if (auth?.token) {
      const status = await Promise.race([
        sessionSaver.flush(),
        new Promise(resolve => setTimeout(() => resolve('failed'), 5000)),
      ]);
      if (status === 'signed-out') { signInAgain(); return; }
      if (status !== 'saved'
        && !window.confirm(sayIn(language, 'Your latest changes have not been saved. Sign out anyway?'))) return;
      sessionSaver.forget();
      // Signing out on purpose leaves nothing typed behind for the next person.
      Object.keys(sessionStorage).filter(key => /^pj_(?:settings|live|draft)_/.test(key)).forEach(key => sessionStorage.removeItem(key));
      fetch('/api/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth.token}` },
        keepalive: true,
      }).catch(() => {});
    }
    forgetSaid();
    if (auth?.user?.id) sessionStorage.removeItem(`pathway_return_welcome_${auth.user.id}`);
    sessionStorage.removeItem('pathway_admin_secret');
    sessionStorage.setItem('pathway_signed_out', '1');
    setAuth(null);
    window.location.reload();
  }, [auth?.token, auth?.user?.id, setAuth, sessionSaver, signInAgain]);

  // "Use that one" puts the other copy in the draft; either way it is settled.
  const resolveDraft = useCallback((school, use) => {
    const key = `essays.${school}`;
    const other = draftConflicts[key];
    if (!other) return;
    if (use) {
      setEssays(prev => ({ ...prev, [school]: other.value }));
      if (school === essaySchool) {
        setEssayText(other.value?.text || '');
        setEssayQuestion(other.value?.question || '');
      }
    }
    setDraftConflicts(prev => Object.fromEntries(Object.entries(prev).filter(([name]) => name !== key)));
    sessionSaver.resolve(key, other.id);
  }, [draftConflicts, essaySchool, sessionSaver]);

  // A second copy of the story or CV text is kept in Documents.
  useEffect(() => {
    for (const [field, name] of [['narrativeText', 'Other version - Story'], ['cvText', 'Other version - CV']]) {
      const other = draftConflicts[field];
      if (!other?.value) continue;
      saveDocument({ name, type: 'essay', source: 'Another tab', status: 'Ready', text: String(other.value), linkedWorkflow: 'essay_editor' });
      setDraftConflicts(prev => Object.fromEntries(Object.entries(prev).filter(([key]) => key !== field)));
      sessionSaver.resolve(field, other.id);
      showToast(`This also changed elsewhere. That version is in ${filesPlace}.`);
    }
  }, [filesPlace, draftConflicts, saveDocument, sessionSaver, showToast]);

  // "New session" always asks first, from wherever it is pressed.
  const [askNewSession, setAskNewSession] = useState(false);
  const [sessionsStarted, setSessionsStarted] = useState(0);
  const resetSession = useCallback(() => setAskNewSession(true), []);
  const startOver = useCallback(async () => {
    setAskNewSession(false);
    // Anything still on its way belongs to the session being left.
    sessionEpoch.current += 1;
    abortRef.current?.abort();
    const nextSessionId = createSessionId();
    setSessionId(nextSessionId);
    setChat(buildInitialChat(language, auth?.user?.name));
    setCandTab('advisor');
    setInput(''); setCvDraft(''); setCvFileTextDraft(''); setCvFileDraft(null); setCvExtra('');
    setResumedQuestion(false); setFailedTurn(null); setWork(null); setEssayWork(null); essayCallRef.current?.abort(); essayCallRef.current = null; setRewriteNote(null); setReviewError(null);
    setProfile(null); setScores(null); setStrengths(null); setWeaknesses(null);
    setTasks(null); setCompletedTasks({});
    setPrograms(null); setChosenSchools(null); setCvText(''); setCvFile(null); setEssayText(''); setEssaySchool('');
    setEssayQuestion(''); setEssays({}); setDocuments([]); setInterviews({});
    setInsights(null); setEssayReviews({}); setPlanner({}); setNarrative(null); setNarrativeText(null); setNarrativeTextUpdatedAt(null); setNarrativeCoaching(null); setStrategy(null); setUndergrad(null); setReminders([]); setOverride(0);
    // What this browser still holds of the old session: unsent words and running work.
    ['pathway_unsent', 'pathway_ended', 'pathway_assist', `pj_settings_${auth?.user?.id}`].forEach(key => sessionStorage.removeItem(key));
    forgetSaid();
    // Every screen starts again, with nothing left open in it.
    setSessionsStarted(count => count + 1);
    const status = auth?.token ? await sessionSaver.reset(auth.token, { sessionId: nextSessionId }) : 'saved';
    showToast(status === 'saved' ? NEW_SESSION.done : NEW_SESSION.late);
  }, [auth?.token, auth?.user?.id, auth?.user?.name, showToast, language, sessionSaver]);

  // Used by Settings: resolves only once the server has the new values.
  const saveProfileFields = useCallback(async (fields) => {
    if (!auth?.token || hydratedToken !== auth.token) throw new Error('Your account is still loading. Please try again.');
    const nextProfile = { ...(snapshotRef.current?.profile || {}), ...fields };
    setProfile(nextProfile);
    sessionSaver.schedule(auth.token, { ...(snapshotRef.current || { sessionId }), profile: nextProfile });
    if (await sessionSaver.flush() !== 'saved') throw new Error('Your changes could not be saved. Please try again.');
  }, [auth?.token, hydratedToken, sessionId, sessionSaver]);

  // The same for deadlines and plan changes. The change stays on screen when the
  // save fails, and is sent again.
  const savePlanner = useCallback(async (changes) => {
    if (!auth?.token || hydratedToken !== auth.token) throw new Error('Your account is still loading. Please try again.');
    const next = withPlanner(snapshotRef.current?.planner, changes);
    setPlanner(next);
    snapshotRef.current = { ...(snapshotRef.current || { sessionId }), planner: next };
    sessionSaver.schedule(auth.token, snapshotRef.current);
    if (await sessionSaver.flush() !== 'saved') throw new Error('Your changes could not be saved yet. They will be sent again.');
  }, [auth?.token, hydratedToken, sessionId, sessionSaver]);

  const saveUserDetails = useCallback(async (details) => {
    if (!auth?.token) throw new Error('You must be signed in to save details.');
    const res = await fetch('/api/user-details', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
      body: JSON.stringify(details),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save details.');
    setAuth({ token: auth.token, user: data.user });
    return data.user;
  }, [auth?.token, setAuth]);

  const updateAuthUser = useCallback((patch) => {
    if (!auth?.token || !patch) return;
    setAuth({ token: auth.token, user: { ...(auth.user || {}), ...patch } });
  }, [auth, setAuth]);

  const send = useCallback(async (text, requestExtras = {}) => {
    let raw_t = (text != null ? text : input).trim();
    // Nothing is sent, so no card may go on saying that a file is being read.
    if (!raw_t || busy) { setWork(prev => (prev?.status === 'reading' ? null : prev)); return; }
    const sentUndergrad = undergradRef.current;
    // A CV is never taken as an answer to whatever was last asked, and is always
    // sent: the server answers it, for a used free account without any model.
    const cvTurn = guidesGraduates(getTrackConfig(profile || {}).key) && isCvSubmissionMessage(raw_t);

    // Ruling a country out, or letting one back, is saved at once, also when the
    // reply never reaches the advisor. A list made before it is out of date.
    const exclusion = profile && !isCvSubmissionMessage(raw_t) ? exclusionChange(raw_t, profile) : null;
    let currentProfile = exclusion
      ? { ...profile, ...exclusion, ...(programs?.length ? { listOutdated: true } : {}) }
      : profile;
    if (exclusion) setProfile(currentProfile);

    // The first visit's own questions are fixed, so no AI is called for them.
    const guided = guidesGraduates(getTrackConfig(profile || {}).key);
    const inShell = usesPlatformShell(getTrackConfig(profile || {}).key);
    const lastSaid = [...chat].reverse().find(m => m.role === 'ai')?.text || '';
    // A correction to the story always goes to the advisor.
    const correcting = /^correct this:/i.test(raw_t) || raw_t.startsWith(correctionText(language).trim());
    const answerLocally = (reply, patch) => {
      if (patch) setProfile(prev => ({ ...(prev || {}), ...patch }));
      setChat(prev => [...prev, { role: 'user', channel: 'web', text: raw_t }, { role: 'ai', channel: 'web', text: reply }]);
      setInput('');
      setWork(null);
    };
    // The app's own questions are answered here, with no model call.
    if (!cvTurn && !correcting && !exclusion) {
      const fixed = fixedReply(raw_t, chat, { profile, programs, scores, cvText, chosenSchools, planner, essays, essayText, essaySchool, essayReviews, narrative, narrativeText, strategy, interviews, plan });
      if (fixed) {
        // The cards that find jobs are in the new journey only.
        const begins = !JOURNEY_V2 && startsWork(fixed.reply);
        answerLocally(begins ? `Look here, then tell me which job you like and I will help you apply: ${linkedInSearch(begins.role || fixed.patch?.careerWant || profile?.careerWant || '', fixed.patch?.careerPlace || profile?.careerPlace)}` : fixed.reply, fixed.patch);
        if (fixed.statePatch?.scores) {
          setScores(fixed.statePatch.scores);
          setOverride(fixed.statePatch.scores.overall ?? null);
          setStrengths(fixed.statePatch.strengths);
          setWeaknesses(fixed.statePatch.weaknesses);
          setTasks(fixed.statePatch.tasks);
        }
        if (fixed.planner) {
          // An application that got an answer has no due date left to remind about.
          if (!isSent(planner, fixed.school)) setReminders(items => reminderForDate(items, fixed.school, null, schoolDates(planner)[fixed.school] || ''));
          savePlanner(fixed.planner).catch(problem => showToast(problem.message));
        }
        return;
      }
    }
    // Where, how long and how much are kept at once too, whoever answers.
    const wishes = profile && !cvTurn && !correcting && !isCvSubmissionMessage(raw_t) ? statedWishes(raw_t, currentProfile, lastSaid) : null;
    if (wishes) {
      const kept = { ...wishes.patch, ...(programs?.length && changesList(wishes, currentProfile) ? { listOutdated: true } : {}) };
      currentProfile = { ...currentProfile, ...kept };
      setProfile(prev => ({ ...(prev || {}), ...kept }));
    }
    const readBack = wishes ? `${savedLine(wishes)} ` : '';
    // A possible removal that is not plain gets one short question first.
    if (!correcting && profile && !exclusion && !isCvSubmissionMessage(raw_t) && !isIntakeQuestion(lastSaid)) {
      const reply = keepReply(raw_t, lastSaid) || removalQuestion(raw_t, excludedFrom(profile));
      if (reply) { answerLocally(reply); return; }
    }
    const atOpening = !cvTurn && guided && !profile?.category && isOpeningQuestion(lastSaid);
    if (atOpening) {
      const choice = openingChoice(raw_t);
      if (choice && choice.category !== 'Undergraduate') {
        const patch = { ...choice, firstVisit: true };
        answerLocally(needsGraduateDegree(patch) ? GRADUATE_DEGREE_PROMPT : CV_QUESTION, patch);
        return;
      }
    }
    if (!cvTurn && guided && isCvQuestion(lastSaid)) {
      if (raw_t === CV_OPTION) { setShowCvModal(true); return; }
      if (saysNoCv(raw_t)) { answerLocally(firstWorkQuestion(profile), { noCv: true }); return; }
    }
    let workPatch = null;
    if (!correcting && !cvTurn && guided && onNoCvPath({ profile, scores, cvText }) && !isSchoolListRequest(raw_t, lastSaid)) {
      // The fixed questions decide what is asked here, never the model.
      const step = noCvStep(raw_t, chat, profile);
      if (step.reply) { answerLocally(`${readBack}${step.reply}`, step.patch); return; }
      workPatch = step.patch;
      setProfile(prev => ({ ...(prev || {}), ...workPatch }));
    } else if (!correcting && !cvTurn && guided && profile?.firstVisit && workField(lastSaid) && !raw_t.includes('?')) {
      workPatch = workAnswer(lastSaid, raw_t);
      const next = cvText ? null : nextWorkQuestion(lastSaid);
      if (workPatch && next) { answerLocally(next, workPatch); return; }
      // The last one goes on to the advisor, which reads what follows.
      if (workPatch) setProfile(prev => ({ ...(prev || {}), ...workPatch }));
    }

    // "I have schools in mind" gets its question at once, and the names given
    // next become the list request. Both used to end at the paid-plan message.
    const lastAdvisorText = [...chat].reverse().find(m => m.role === 'ai')?.text || '';
    if (/^i have schools in mind[.!]?$/i.test(raw_t) && !hasValidProgramList(programs)) {
      setChat(prev => [...prev, { role: 'user', channel: 'web', text: raw_t }, { role: 'ai', channel: 'web', text: NAME_SCHOOLS_PROMPT }]);
      setInput('');
      setWork(null);
      return;
    }
    if (/^search again[.!]?$/i.test(raw_t) && !hasValidProgramList(programs)) raw_t = 'Recommend my portfolio';
    // "Yes" to the list, or "try again" after it failed, means: build it.
    if (/recommend a school portfolio|Build my school list now|Recommend my portfolio/i.test(lastAdvisorText) && LIST_YES.test(raw_t) && !hasValidProgramList(programs)) {
      raw_t = 'Recommend my portfolio';
    }
    // School names, not a request for something else and not "not these".
    const named = raw_t.replace(/^please\s+|[\s,]+please[.!]*$/gi, '');
    if (lastAdvisorText === NAME_SCHOOLS_PROMPT && raw_t.length <= 250 && !isRequestText(named) && !/\bnot\b|n['’]t\b/i.test(named) && !statedExclusions(named).length && !isSchoolListRequest(raw_t)) {
      raw_t = `Build my school list. Include these schools: ${named}. Add similar ones that fit me.`;
    }

    // Graduate degree sub-choice. Once the candidate has picked the Graduate
    // opening path we still need the exact degree before the agent proceeds.
    // Whatever they click or type next IS that degree, so this must run before
    // the opening-path resolver (otherwise "MBA" would be re-read as a category).
    // Only capture when we actually just asked (the last advisor message is the
    // degree prompt); otherwise a placeholder degree from an older session would
    // swallow unrelated answers like a narrative reply.
    const lastAiText = [...chat].reverse().find(m => m.role === 'ai')?.text || '';
    const awaitingGraduateDegree = needsGraduateDegree(profile)
      && isGraduateDegreeQuestion(lastAiText)
      && !cvTurn && !correcting;
    let graduateDegreeProfile = null;
    if (awaitingGraduateDegree) {
      const choice = resolveGraduateDegreeChoice(raw_t);
      if (choice?.other) {
        // Keep the normal input open and ask for the exact degree or field.
        setChat(prev => [
          ...prev,
          { role: 'user', channel: 'web', text: raw_t },
          { role: 'ai', channel: 'web', text: choice.prompt || GRADUATE_DEGREE_OTHER_PROMPT },
        ]);
        setInput('');
        setWork(null);
        return;
      }
      if (choice) {
        graduateDegreeProfile = { ...(profile || {}), category: 'Graduate', degree: choice.degree };
        if (guided && profile?.firstVisit) { answerLocally(CV_QUESTION, graduateDegreeProfile); return; }
      }
    }

    const isTargetSelection = /^i'?d like to move forward with:/i.test(raw_t);
    const isProgramRecovery = PROGRAM_LIST_RECOVERY.test(raw_t);
    const hasSavedPrograms = hasValidProgramList(programs);
    // A new list asked for after the countries changed is built again.
    // So is one asked for in so many words, for anyone whose plan covers it.
    const rebuild = !cvTurn && hasSavedPrograms && ((!!currentProfile?.listOutdated && wantsNewList(raw_t))
      || (asksForNewList(raw_t) && (plan !== 'free' || profile?.category === 'Undergraduate')));
    // A school student's list is made without AI, so it is free to make again.
    if (rebuild && plan === 'free' && profile?.category !== 'Undergraduate') {
      setChat(prev => [...prev, { role: 'user', channel: 'web', text: raw_t }, { role: 'ai', channel: 'web', text: OUTDATED_FREE_LIST_REPLY }]);
      setInput('');
      setWork(null);
      return;
    }
    const explicitRegenerateProgramList = rebuild || /\bregenerate\b[\s\S]{0,80}(?:programs?|portfolio|schools?|school\s+list|matches|list)\b/i.test(raw_t);
    const hasLockedTargets = Array.isArray(chosenSchools) && chosenSchools.length > 0;
    // A bare advance ("continue", "continue my analysis") must move the
    // journey forward, never re-open the list — only an explicit ask for the
    // list itself ("show my school list", "where is my list") should do that.
    const isBareAdvance = /^(?:next|continue|proceed|move on|advance|go on|keep going|continue\s+(?:my\s+)?analysis|continue\s+(?:my\s+)?narrative)[.!?]*$/i.test(raw_t);
    // A CV can contain any of these words; sending one is never a list request.
    const isExplicitListRequest = !correcting && !isCvSubmissionMessage(raw_t) && !statedExclusions(raw_t).length && ((!isBareAdvance && (isSchoolListRequest(raw_t, lastAdvisorText) || isProgramRecovery))
      || /\b(?:show|see|open|view|display|where(?:'s| is)?)\b[\s\S]{0,30}\b(?:school\s+list|university\s+list|program\s+list|portfolio|my\s+list|schools|programs)\b/i.test(raw_t));
    const isPostTargetNarrativeContinue = hasLockedTargets && isBareAdvance;
    // A list with no school where the candidate wants to study can be asked for again.
    const searchAgain = asksForPlaces(raw_t, programs, currentProfile);
    const requestsFirstProgramList = (isExplicitListRequest || isBareAdvance) && !hasSavedPrograms;

    // Once targets are locked, the journey must move into Narrative & Strategy.
    // A bare "next" used to be treated as school-list recovery and reopened
    // the list, trapping Graduate users after choosing programs.
    if (isPostTargetNarrativeContinue && !explicitRegenerateProgramList) {
      // The free plan ends here, so do not ask a question it cannot continue.
      const aiText = plan === 'free'
        ? PLAN_UPGRADE_MESSAGE
        : `Your targets are already locked in. Now let's continue your Narrative & Strategy. ${storyAsk(chat, profile)}`.trim();
      setChat(prev => [...prev, { role: 'user', channel: 'web', text: raw_t }, { role: 'ai', channel: 'web', text: aiText }]);
      setInput('');
      setWork(null);
      setCandTab('advisor');
      return;
    }

    // A saved list exists but no targets are locked yet, and the candidate
    // just said "continue" rather than asking for the list itself. Keep them
    // on the advisor tab and prompt for target selection instead of
    // re-surfacing the list and force-switching tabs on every bare advance.
    if (hasSavedPrograms && isBareAdvance && !hasLockedTargets) {
      setChat(prev => [...prev,
        { role: 'user', channel: 'web', text: raw_t },
        { role: 'ai', channel: 'web', text: 'Here’s your list again. Pick the 3 to 5 schools that excite you most, then confirm them.' },
      ]);
      setInput('');
      setWork(null);
      return;
    }

    // A saved list is already the source of truth for both the inline card and
    // University List. Recover it locally instead of asking the model to claim
    // it generated something that the candidate still cannot see.
    if (isExplicitListRequest && hasSavedPrograms && !explicitRegenerateProgramList) {
      const normalizedExisting = validateProgramList(programs).programs;
      console.info('[program-list]', {
        event: 'frontend_reopen_existing_programs',
        normalizedProgramCount: normalizedExisting.length,
      });
      setPrograms(normalizedExisting);
      setChat(prev => [...prev,
        { role: 'user', channel: 'web', text: raw_t },
        { role: 'ai', channel: 'web', text: `Here’s your list again. ${currentProfile?.listOutdated ? 'It was made before you changed what you want. ' : ''}You can review and select schools directly below.` },
      ]);
      setInput('');
      // Only undergraduates have a Schools tab; for everyone else it is blank.
      // In the menu and chat layout the list opens in the chat itself.
      if (profile?.category === 'Undergraduate' && usesNewJourney('undergraduate')) setCandTab('studentProfile');
      else setCandTab(savedListTab(profile?.category, inShell));
      return;
    }

    // Persist the four-way opening choice before the request leaves the browser.
    // The request must carry this same profile immediately; React state updates
    // alone would arrive one render too late and derail the server-side cycle.
    const openingPath = cvTurn || awaitingGraduateDegree ? null : atOpening ? openingChoice(raw_t) : resolveOpeningPathChoice(raw_t);
    let requestProfile = workPatch ? { ...(currentProfile || {}), ...workPatch } : currentProfile;
    if (graduateDegreeProfile) {
      requestProfile = graduateDegreeProfile;
      setProfile(requestProfile);
    } else if (openingPath) {
      requestProfile = { ...(currentProfile || {}), ...openingPath };
      setProfile(requestProfile);
      if (openingPath.category === 'Undergraduate') setCandTab('studentProfile');
      // Graduate needs a specific degree next. Show the degree bubbles
      // deterministically (input stays open) instead of calling the model.
      if (needsGraduateDegree(requestProfile)) {
        setChat(prev => [
          ...prev,
          { role: 'user', channel: 'web', text: raw_t },
          { role: 'ai', channel: 'web', text: GRADUATE_DEGREE_PROMPT },
        ]);
        setInput('');
        setWork(null);
        return;
      }
    }

    // What was written about an earlier CV does not describe this one.
    if (cvTurn && requestProfile?.notice) requestProfile = { ...requestProfile, notice: null };

    // Saving selected targets is a deterministic workspace action and must not
    // be swallowed by plan gating. The server completes this handoff without
    // an AI call, then normal plan rules apply to later AI-guidance turns.
    // Free-tier exhaustion differs by track. Grad: unchanged — gated once
    // `scores` exist (≈ finished Analysis). Undergrad: scores compute almost
    // immediately, so gate on real usage + completed onboarding instead, and
    // show undergrad-specific copy.
    const isUndergradCandidate = profile?.category === 'Undergraduate';
    const freeExhausted = isUndergradCandidate
      ? undergradFreeExhausted(chat, profile)
      : !!scores;
    // The school list is part of the free plan, so offer it before any upgrade.
    const upgradeMessage = isUndergradCandidate ? PLAN_UPGRADE_MESSAGE_UNDERGRAD
      : validateProgramList(programs).count || profile?.category === 'Personal Development' ? PLAN_UPGRADE_MESSAGE : LIST_WAITING_PROMPT;
    const isCorrection = guided && /^correct this:/i.test(raw_t);
    // The answers to the questions after a new CV are the server's to take too.
    const afterCv = cvTurn || (guided && (isIntakeQuestion(lastSaid) || !!workField(lastSaid)));
    if (plan === 'free' && freeExhausted && !afterCv && !isTargetSelection && !requestsFirstProgramList && !searchAgain && !isCorrection) {
      const reply = exclusion ? exclusionReply(exclusion, { hasList: !!programs?.length })
        : guided && !isUndergradCandidate ? afterFreeReply(raw_t, upgradeMessage) : upgradeMessage;
      setChat(prev => [...prev, { role: 'user', channel: 'web', text: raw_t }, { role: 'ai', channel: 'web', text: reply }]);
      setInput('');
      setWork(null);
      return;
    }

    // Preserve direct "next"/"continue" text so the server can distinguish a
    // first school-list request from later post-portfolio continuation.
    const t = raw_t;

    // Do NOT advance to Narrative just because the message text looks like a
    // target selection. The move to Narrative is gated on chosenSchools being
    // saved — handled deterministically by confirmTargetSchools() and by the
    // parsed <CHOSEN_SCHOOLS> handling below.

    // What the person is waiting for. A request has one id from the page to the
    // server and back, and a retry keeps it, so nothing appears twice.
    const journey = usesNewJourney(getTrackConfig(requestProfile || {}).key);
    const requestId = requestExtras.requestId || globalThis.crypto?.randomUUID?.() || `req-${Date.now()}`;
    const userMsg = journey
      ? { role: 'user', channel: 'web', text: t, sourceMessageId: `u-${requestId}`, at: Date.now() }
      : { role: 'user', channel: 'web', text: t };
    // If re-submitting CV, replace the previous CV message to avoid duplicates in context
    const isCvSubmission = isCvSubmissionMessage(t);
    const baseChat = isCvSubmission
      ? chat.filter(m => !(m.role === 'user' && m.text.startsWith('Here is my CV')))
      : chat;
    const asked = journey ? chat.findIndex(m => m.sourceMessageId === userMsg.sourceMessageId) : -1;
    const newChat = asked >= 0 ? [...chat.slice(0, asked), userMsg] : [...baseChat, userMsg];
    setChat(newChat);
    setInput('');
    setFailedTurn(null);
    setResumedQuestion(false);
    setBusy(true);

    stoppedRef.current = false;
    const epoch = sessionEpoch.current;
    // The message is marked so that a reload shows the same failed or stopped card.
    const markAsked = state => setChat(prev => prev.map(m => (m.sourceMessageId === userMsg.sourceMessageId ? { ...m, state } : m)));
    if (journey) {
      setWork(prev => ({
        ...(isCvSubmission && prev?.status === 'reading' ? prev : {}),
        kind: isCvSubmission ? 'cv' : 'message', status: 'running', rid: requestId,
        startedAt: isCvSubmission && prev?.status === 'reading' ? prev.startedAt : userMsg.at, text: t, extras: requestExtras,
      }));
      if (isCvSubmission) setProfile(prev => (prev ? { ...prev, notice: null } : prev));
    }

    // School-list requests run AdvisorAgent's up-to-4-attempt retry loop
    // server-side (api/advisor.js / api/chat.js maxDuration is 280s on
    // vercel.json) and can legitimately take much longer than a normal
    // conversational advisor turn. Match the client timeout to the server
    // ceiling plus a small buffer instead of aborting before the server
    // itself could have finished.
    const SCHOOL_LIST_TIMEOUT_MS = 290000;
    const ADVISOR_TIMEOUT_MS = journey ? 100000 : 90000;
    const CV_TIMEOUT_MS = 180000;
    const isSchoolListTimeoutPhase = requestsFirstProgramList || explicitRegenerateProgramList;
    // Reading a CV is two model steps on the server, so it gets the same limit.
    const allowsLongWait = isSchoolListTimeoutPhase || isCvSubmission;
    // The work side shows the list being built, not the question that led to it.
    if (scores && (isExplicitListRequest || explicitRegenerateProgramList)) setBuildingList(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = setTimeout(() => {
      console.warn('[program-list]', {
        event: 'frontend_request_timeout',
        requestKind: isSchoolListTimeoutPhase ? 'school_list' : isCvSubmission ? 'cv' : 'advisor',
        phase: isSchoolListTimeoutPhase ? (requestsFirstProgramList ? 'first_request' : 'explicit_regenerate') : 'continuation',
      });
      controller.abort();
    }, journey && isCvSubmission ? CV_TIMEOUT_MS : allowsLongWait ? SCHOOL_LIST_TIMEOUT_MS : ADVISOR_TIMEOUT_MS);

    try {
      const stage = buildStageContext(stepIdx, requestProfile, scores, programs, essays, tasks, strengths, chat[0]?.timestamp, weaknesses);
      let systemContext = buildAISystemContext(stage);
      if (requestsFirstProgramList || rebuild) {
        systemContext += '\n\nPROGRAM LIST RECOVERY: The candidate explicitly asked to see the missing list. This response MUST include a valid <PROGRAMS>[...]</PROGRAMS> block with at least 10 items. Do not say the list is ready, live, or in a tab unless that block is present in this same response.';
      }
      // Stage guardrail: if the candidate reaches for a later stage before its
      // prerequisite, tell the agent to explain the current required next step
      // instead of skipping ahead. The agent still owns the wording.
      const isUndergrad = requestProfile?.category === 'Undergraduate';
      if (!isLegacyCandidateCategory(requestProfile) && !isUndergrad) {
        const tooEarly = explainIfTooEarly({ scores, programs, chosenSchools, narrative, cvUnlocked: cvStageOpen({ stepIdx, cvStepIdx: STEPS.indexOf('CV'), chosenSchools, narrative, cvText, chat }), category: requestProfile?.category }, t);
        if (tooEarly) {
          systemContext += `\n\nSTAGE GUARDRAIL: The candidate is asking to jump ahead. Do not start that later stage yet. In your own words, explain the current required next step: ${tooEarly}`;
        }
      }

      if (journey && !isCvSubmission) {
        systemContext += goalContext({ essayReviews, essayText, essaySchool, profile: requestProfile, scores, programs, chosenSchools, narrative, narrativeText, strategy, cvText, essays, interviews, tasks, completedTasks, plan, undergrad, chat: newChat });
      }
      // The CV is saved before the slow part, and the screen says so.
      if (journey && isCvSubmission) {
        await new Promise(resolve => setTimeout(resolve, 60));
        const saved = await Promise.race([sessionSaver.flush(), new Promise(resolve => setTimeout(() => resolve('late'), 8000))]);
        setWork(prev => prev && { ...prev, saved: saved === 'saved' });
      }

      const callAdvisor = () => fetch('/api/advisor', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Request-Id': requestId,
          ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}),
        },
        body: JSON.stringify({
          action: 'candidate_message',
          message: t,
          messages: newChat,
          aiConfig,
          language,
          conversationId: sessionId,
          profile: requestProfile,
          scores,
          programs: normalizeProgramList(programs, { profile }) || programs,
          chosenSchools,
          stage,
          systemContext,
          ...requestExtras,
          candidateState: {
            profile: requestProfile, scores, programs, chosenSchools, narrative, narrativeText, narrativeCoaching, strategy, stageName: stage?.stageName, stepIdx, documents, essays, interviews,
            ...(requestExtras.profileSources ? { profileSources: requestExtras.profileSources } : {}),
          },
        }),
      });

      // Undergraduate candidates route through the multi-agent coordinator
      // (requires an authenticated session — /api/agents/orchestrate 401s
      // without one). Every other track keeps hitting /api/advisor unchanged.
      let usedOrchestrate = isUndergrad && !!auth?.token;
      let res = usedOrchestrate
        ? await fetch('/api/agents/orchestrate', {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${auth.token}`,
              ...(journey ? { 'X-Request-Id': requestId } : {}),
            },
            body: JSON.stringify({
              message: t,
              conversationId: sessionId,
              candidateId: auth?.user?.id || sessionId,
              conversationHistory: newChat,
              extra: {
                profile: requestProfile,
                scores,
                programs: normalizeProgramList(programs, { profile }) || programs,
                chosenSchools,
                stage,
                language,
                systemContext,
                ...requestExtras,
              },
            }),
          })
        : await callAdvisor();

      // Multi-agent architecture disabled server-side (admin forced legacy
      // mode) — fall back to the legacy advisor instead of throwing.
      if (usedOrchestrate && res.status === 409) {
        usedOrchestrate = false;
        res = await callAdvisor();
      }

      const data = await res.json().catch(() => {
        throw new Error('Advisor returned malformed JSON.');
      });
      if (epoch !== sessionEpoch.current) return;
      const refused = journey ? refusalOf(res.status, data) : null;
      const kind = isCvSubmission ? 'cv' : isSchoolListRequest(t) ? 'list' : 'message';
      // A plan answer is wrong if the analysis already exists on the server.
      if (data.agent === 'AccessGate' && !scores && (await refreshSession())?.scores) {
        setChat(prev => [...prev, { role: 'ai', channel: 'web', text: ANALYSIS_READY_QUESTION }]);
        setWork(null);
        return;
      }
      if (!res.ok) {
        const failure = new Error(data.error || 'Advisor request failed.');
        // These answers are written for the candidate; other errors are technical.
        if ([401, 403, 429, 503].includes(res.status)) failure.userMessage = data.error;
        failure.refused = refused;
        throw failure;
      }
      // /api/agents/orchestrate returns { text }, not { raw }/{ reply } — adapt
      // it into the same shape the rest of this pipeline (parseBlocks etc.) expects.
      if (usedOrchestrate) data.raw = data.text || '';
      const raw = data.raw || data.reply || '';

      if (raw) {
        const parsed = parseBlocks(raw);
        const typedPatch = data.statePatch || {};
        if (!parsed.profile && typedPatch.profile) parsed.profile = typedPatch.profile;
        if (!parsed.scores && typedPatch.scores) parsed.scores = typedPatch.scores;
        if (!parsed.strengths && typedPatch.strengths) parsed.strengths = typedPatch.strengths;
        if (!parsed.weaknesses && typedPatch.weaknesses) parsed.weaknesses = typedPatch.weaknesses;
        if (!parsed.tasks && typedPatch.tasks) parsed.tasks = typedPatch.tasks;
        if (!parsed.programs && typedPatch.programs) parsed.programs = normalizeProgramList(typedPatch.programs);
        if (!parsed.chosenSchools && typedPatch.chosenSchools) parsed.chosenSchools = typedPatch.chosenSchools;
        if (!parsed.insights && typedPatch.insights) parsed.insights = typedPatch.insights;
        if (!parsed.essay && typedPatch.essays) parsed.essay = Object.entries(typedPatch.essays).map(([school, value]) => ({ school, ...value }))[0];
        if (!parsed.interviewResult && typedPatch.interviews) parsed.interviewResult = Object.values(typedPatch.interviews)[0];
        // Undergrad's save_scholarship_interest tool only ever reaches the
        // candidate via statePatch.scholarships (see UndergradAgent.js) — unlike
        // the Graduate ScholarshipAgent, which persists straight to the
        // scholarships:${candidateId} store key, this path relied entirely on
        // the periodic /api/session save re-sending whatever's in local state.
        // Without capturing it here, a saved scholarship never made it past
        // this one turn: the next /api/session POST silently dropped it (no
        // `scholarships` field existed in this component's state at all), so
        // it was never actually persisted despite the agent reporting success.
        if (typedPatch.scholarships) setScholarships(typedPatch.scholarships);
        // Ruled-out countries are the server's to set: a model's PROFILE block has none.
        const excludedCountries = typedPatch.profile?.excludedCountries ?? requestProfile?.excludedCountries;
        if (parsed.profile && excludedCountries) parsed.profile = { ...parsed.profile, excludedCountries };
        const listOutdated = typedPatch.profile?.listOutdated ?? requestProfile?.listOutdated;
        if (parsed.profile && listOutdated !== undefined) parsed.profile = { ...parsed.profile, listOutdated };
        // What was asked for stays when a model's PROFILE block leaves it out.
        if (parsed.profile) {
          for (const field of [...LIMIT_FIELDS, 'countries']) if (parsed.profile[field] == null && requestProfile?.[field] != null) parsed.profile = { ...parsed.profile, [field]: requestProfile[field] };
        }
        const category = parsed.profile?.category || requestProfile?.category;
        const isUndergrad = category === 'Undergraduate';
        if (isUndergrad && candTab === 'advisor') setCandTab('studentProfile');
        if (parsed.profile) {
          parsed.profile = isUndergrad ? normalizeUndergradProfile({ ...requestProfile, ...parsed.profile, category: 'Undergraduate' }) : parsed.profile;
          setProfile(parsed.profile);
        }
        if (parsed.scores) {
          const overall = weightedOverallScore(parsed.scores, parsed.profile || requestProfile);
          setScores({ ...parsed.scores, overall });
          setOverride(overall);
        }
        if (parsed.strengths) setStrengths(parsed.strengths);
        if (parsed.weaknesses) setWeaknesses(parsed.weaknesses);
        if (parsed.tasks) {
          // Once a task is marked done it's treated as deleted — drop it permanently
          // the next time the AI refreshes the task list, instead of letting it reappear.
          const next = parsed.tasks.filter(t => !completedTasks[t]);
          setTasks(next);
          setCompletedTasks({});
        }
        let programListFailure = false;
        // Only the redesigned screens can show a school kept from an earlier list.
        const keepsChoices = !isUndergrad && usesNewJourney(getTrackConfig(parsed.profile || requestProfile || {}).key);
        if (parsed.programs?.length) {
          const programCalibration = {
            profile: parsed.profile || requestProfile,
          };
          let validation = validateProgramList(parsed.programs, { calibration: programCalibration });
          console.info('[program-list]', {
            event: 'frontend_programs_received',
            normalizedProgramCount: validation.count,
            valid: validation.valid,
            validationFailureReason: validation.valid ? '' : validation.reason,
          });
          if (!validation.valid) {
            // If the agent produced real schools but missed the target count,
            // keep the starter portfolio instead of throwing it away and
            // showing a dead-end failure message.
            if (validation.reason === 'too_few_programs' && validation.count > 0) {
              console.warn('[program-list]', {
                event: 'frontend_program_short_list_accepted',
                normalizedProgramCount: validation.count,
                validationFailureReason: validation.reason,
              });
            } else {
              parsed.programs = null;
              programListFailure = true;
            }
          }
          let normalizedPrograms = (validation.valid || (validation.reason === 'too_few_programs' && validation.count > 0)) ? validation.programs : [];
          if (isUndergrad) normalizedPrograms = normalizeUndergradPrograms(normalizedPrograms, parsed.profile || requestProfile || {});
          if (validation.valid || (validation.reason === 'too_few_programs' && validation.count > 0)) {
            parsed.programs = normalizedPrograms;
            // Verification log: confirms the advisor's <PROGRAMS> block was parsed
            // into structured university data and dispatched into state, which the
            // University List and Advisor panels then render.
            console.log('[Pathway] recommended universities parsed from advisor:', normalizedPrograms.map(p => ({ name: p.name, tier: p.tier, fit: p.fitIndex ?? p.fit, location: p.location })));
            console.info('[program-list]', { event: 'frontend_programs_written_to_state', normalizedProgramCount: normalizedPrograms.length });
            if (keepsChoices) {
              const kept = keepChosen({ programs: normalizedPrograms, previous: schoolsRef.current.programs, chosen: schoolsRef.current.chosen });
              parsed.programs = kept.programs;
              setPrograms(kept.programs);
            } else setPrograms(normalizedPrograms);
            const regeneratedProgramList = /(?:recommend|generate|regenerate|show|build|create|refresh)[\s\S]{0,80}(?:programs?|portfolio|schools?|school\s+list|matches)/i.test(t)
              || /(?:cannot|can't|do not|don't)\s+see[\s\S]{0,80}(?:programs?|portfolio|schools?|list|matches)/i.test(t);
            // A fresh list invalidates earlier picks. Reopen selection so the
            // new rows are visible and can be confirmed without typing names.
            if (!isUndergrad && regeneratedProgramList && !keepsChoices) setChosenSchools(null);
          } else {
            console.warn('[program-list]', { event: 'frontend_program_validation_failed', validationFailureReason: validation.reason });
          }
        }
        if (parsed.chosenSchools) {
          const narrativeProgramValidation = validateProgramList(parsed.programs?.length ? parsed.programs : programs);
          const availableProgramNames = new Set(narrativeProgramValidation.programs.map(program => String(program.name || '').trim()));
          const confirmedFromList = [...new Set((Array.isArray(parsed.chosenSchools) ? parsed.chosenSchools : [])
            .map(name => String(name || '').trim())
            .filter(name => name && availableProgramNames.has(name)))];
          if (!narrativeProgramValidation.valid || !confirmedFromList.length) {
            console.warn('[program-list]', {
              event: 'stage_transition_blocked',
              reason: !narrativeProgramValidation.valid ? 'chosen_schools_without_valid_programs' : 'chosen_schools_not_in_program_list',
            });
            parsed.chosenSchools = null;
          } else {
            parsed.chosenSchools = keepsChoices && parsed.programs?.length
              ? keepChosen({ chosen: schoolsRef.current.chosen, replied: confirmedFromList }).chosen
              : confirmedFromList;
            if (keepsChoices) setReminders(items => followChoice(items, schoolsRef.current.planner, schoolsRef.current.chosen, parsed.chosenSchools));
            setChosenSchools(parsed.chosenSchools);
          }
        }
        // Narrative Coaching v2 (NARRATIVE_COACHING_V2): narrativeText is only
        // in the patch when it was actually saved this turn.
        if (typedPatch.narrativeText) {
          setNarrativeText(typedPatch.narrativeText);
          setNarrativeTextUpdatedAt(Date.now());
        }
        if (typedPatch.narrativeCoaching) setNarrativeCoaching(typedPatch.narrativeCoaching);
        if (typedPatch.strategy) setStrategy(typedPatch.strategy);
        if (parsed.insights) setInsights(parsed.insights);
        if (parsed.essay && parsed.essay.school) {
          const current = essayStateRef.current;
          const placement = essayPlacement(parsed.essay, current, t);
          const editorEmpty = !current.essayText.trim();
          if (placement.kind === 'suggestion') {
            // Their draft stays as it is; the new text is offered beside it.
            parsed.essayKept = true;
            setRewriteNote({ school: placement.school, suggestion: parsed.essay.text });
            if (editorEmpty) {
              setEssaySchool(placement.school);
              setEssayQuestion(current.essays?.[placement.school]?.question || '');
              setEssayText(current.essays?.[placement.school]?.text || '');
            }
            showToast('Your draft was kept. See the suggestion beside it.');
          } else {
            const essayName = safeDocBaseName(parsed.essay.school ? `Essay - ${parsed.essay.school}` : titleFromText(parsed.essay.text, 'Essay Draft'), 'Essay Draft');
            setEssays(prev => ({ ...prev, [parsed.essay.school]: { question: parsed.essay.question || '', text: parsed.essay.text || '' } }));
            // A draft for another school leaves what is in the editor alone.
            if (editorEmpty || current.essayText.trim() === String(parsed.essay.text || '').trim()) {
              setEssaySchool(parsed.essay.school);
              setEssayQuestion(parsed.essay.question || '');
              setEssayText(parsed.essay.text || '');
            }
            if (placement.kind === 'new') {
              saveDocument({
                name: essayName,
                type: 'essay',
                source: 'Advisor Chat',
                status: 'Generated',
                text: parsed.essay.text || '',
                linkedSchool: parsed.essay.school,
                linkedWorkflow: 'advisor_chat',
              });
            }
          }
        }
        if (parsed.interviewResult && parsed.interviewResult.school) {
          setInterviews(prev => ({
            ...prev,
            [parsed.interviewResult.school]: {
              school: parsed.interviewResult.school,
              rating: parsed.interviewResult.rating,
              feedback: parsed.interviewResult.feedback,
              nextSteps: parsed.interviewResult.nextSteps || [],
            },
          }));
        }
        let displayText = safeVisibleReply(raw, parsed, requestProfile);
        const undergradOutput = isUndergrad
          ? normalizeUndergradAdvisorOutput(parsed.undergradOutput || displayText, { message: t })
          : null;
        if (undergradOutput) displayText = undergradOutput.chatMessage;
        if (programListFailure && (requestsFirstProgramList || explicitRegenerateProgramList)) {
          displayText = `${PROGRAM_GENERATION_FAILURE_REPLY} → Build my school list now`;
        }
        displayText = gateProgramReadyReply({
          text: displayText,
          isUndergrad,
          parsedPrograms: parsed.programs,
          currentPrograms: programs,
          candidateState: {
            insights: parsed.insights || insights,
            scores: parsed.scores || scores,
          },
        });
        // Safety net: if the model confirmed chosen schools without asking a
        // follow-up question, the flow would dead-end. Hand the candidate the
        // next move so the journey always continues.
        if (!isUndergrad && parsed.chosenSchools && !displayText.includes('?')) {
          displayText += '\n\nType "next" and we\'ll start shaping your narrative.';
        }

        // Undergrad Candidate-Building Engine (Part 3). Turn this turn's advice +
        // scores into structured, stored roadmap/tasks/calendar/reminders. Runs
        // for Undergraduate candidates ONLY — graduate/PhD/personal-development
        // flow is untouched. Functional update keeps it out of the send() deps.
        if (isUndergrad) {
          const candidateId = auth?.user?.id || sessionId;
          const s = parsed.scores || {};
          const ugScores = parsed.scores ? {
            academics: s.academic, testing: s.testScore, activities: s.activities,
            leadership: s.leadership, awards: s.awards, volunteering: s.volunteering,
            research: s.research, majorFit: s.goalClarity, profileDepth: s.uniqueness ?? s.potential,
          } : undefined;
          setUndergrad(prev => processUndergradInput(prev, {
            candidateId,
            message: t,
            advice: displayText,
            advisorOutput: undergradOutput,
            scores: ugScores,
            grade: requestProfile?.grade,
            targetCountry: requestProfile?.destination || requestProfile?.countries,
            targetMajor: requestProfile?.intendedMajor || requestProfile?.major || requestProfile?.subjects,
            profileSnapshot: parsed.profile || requestProfile,
            now: Date.now(),
          }).state);
          // Tasks the advisor saved on the server are never lost, nor is one
          // ticked here while the reply was on its way.
          if (typedPatch.undergrad) setUndergrad(prev => mergeUndergrad(prev, typedPatch.undergrad, sentUndergrad));
        }

        if (journey) {
          // A list that was cut short keeps what arrived, and its card says what is missing.
          // A turn the server refused keeps a card that offers what still works.
          setWork(refused ? { kind, status: 'refused', refused, told: true, rid: requestId, text: t, extras: requestExtras }
            : data.metadata?.cutOff && !isCvSubmission && !parsed.programs?.length ? { kind: 'message', status: 'cut' } : null);
        }
        setChat(prev => {
          // Every message gets a visible reply, even when it repeats the last one.
          const last = prev[prev.length - 1];
          if (journey) {
            const id = `a-${requestId}`;
            const reply = { role: 'ai', channel: 'web', text: displayText.replace(/[^.!?\n]*\bAnalysis tab\b[^.!?\n]*[.!?]?/g, '').trim() || 'Your school list is ready below.', sourceMessageId: id };
            return prev.some(m => m.sourceMessageId === id) ? prev.map(m => (m.sourceMessageId === id ? reply : m)) : [...prev, reply];
          }
          return last?.role === 'ai' && last.text === displayText
            ? prev
            : [...prev, { role: 'ai', channel: 'web', text: displayText }];
        });
      } else if (journey) {
        markAsked('failed');
        setWork(prev => ({ ...prev, status: 'failed' }));
      } else {
        const message = 'Your message did not get a reply. Nothing is lost, please try again.';
        setChat(prev => [...prev, { role: 'ai', channel: 'web', text: message }]);
        setFailedTurn({ text: t, extras: requestExtras, message });
      }
    } catch (error) {
      if (epoch !== sessionEpoch.current) return;
      if (journey && error?.refused) {
        markAsked('failed');
        setWork(prev => ({ ...prev, status: 'refused', refused: error.refused, problem: error.userMessage }));
        return;
      }
      if (journey) {
        // A lost connection says nothing about the server, which may still answer.
        const lost = !stoppedRef.current && (error?.name === 'AbortError' || error?.name === 'TypeError');
        if (!lost) markAsked(stoppedRef.current ? 'stopped' : 'failed');
        setWork(prev => prev && { ...prev, status: stoppedRef.current ? 'stopped' : lost ? 'running' : 'failed', resumed: lost, problem: error?.userMessage });
        return;
      }
      const message = buildAdvisorFallbackMessage({
        errorName: error?.name,
        userMessage: error?.userMessage,
        isSchoolListPhase: isSchoolListTimeoutPhase,
        isCvSubmission,
        requestedProgramList: requestsFirstProgramList || explicitRegenerateProgramList,
      });
      setChat(prev => [...prev, { role: 'ai', channel: 'web', text: message }]);
      setFailedTurn({ text: t, extras: requestExtras, message });
    } finally {
      clearTimeout(timeoutId);
      setBusy(false);
      setBuildingList(false);
    }
  }, [input, chat, busy, aiConfig, plan, scores, profile, programs, chosenSchools, narrative, cvText, stepIdx, completedTasks, language, sessionId, saveDocument, candTab, showToast, refreshSession, planner, savePlanner, essays, essayText, essaySchool, essayReviews, strategy, narrativeText, interviews]);

  // Sends the failed message again from the conversation as it was before it,
  // so neither the message nor the error text is repeated.
  const retryLastTurn = useCallback(async () => {
    if (busy || !failedTurn || retryingRef.current) return;
    // The reply may have arrived after all; then there is nothing to send again.
    retryingRef.current = true;
    await sessionSaver.flush();
    await refreshSession();
    retryingRef.current = false;
    if (!failedTurnRef.current) return;
    // Take out the failed message and its notice; sending adds the message again.
    setChat(prev => {
      const notice = prev.map(m => m.text).lastIndexOf(failedTurn.message);
      if (notice < 0) return prev;
      const own = prev[notice - 1]?.role === 'user' && prev[notice - 1].text === failedTurn.text ? 1 : 0;
      return [...prev.slice(0, notice - own), ...prev.slice(notice + 1)];
    });
    setRetryTurn(failedTurn);
    setFailedTurn(null);
  }, [busy, failedTurn, sessionSaver, refreshSession]);

  useEffect(() => {
    if (!retryTurn || busy) return;
    setRetryTurn(null);
    send(retryTurn.text, retryTurn.extras);
  }, [retryTurn, busy, send]);

  // Sends a silent idle check-in to the AI without showing a user message in chat.
  // Only the AI response appears.
  const sendIdleCheckin = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const stage = buildStageContext(stepIdx, profile, scores, programs, essays, tasks, strengths, chat[0]?.timestamp, weaknesses);
      const systemContext = buildAISystemContext(stage);
      const idleMessages = [...chat, { role: 'user', channel: 'system', text: '__idle_checkin__' }];
      const res = await fetch('/api/advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
        body: JSON.stringify({ action: 'candidate_message', message: '__idle_checkin__', messages: idleMessages, aiConfig, language, conversationId: sessionId, profile, scores, programs: normalizeProgramList(programs, { profile }) || programs, chosenSchools, stage, systemContext, candidateState: { profile, scores, programs, chosenSchools, narrative, narrativeText, narrativeCoaching, strategy, stageName: stage?.stageName, stepIdx, documents, essays, interviews } }),
      });
      const data = await res.json();
      if (!res.ok) return;
      const raw = data.raw || data.reply || '';
      if (raw) {
        const parsed = parseBlocks(raw);
        const displayText = safeVisibleReply(raw, parsed, profile);
        if (displayText) setChat(prev => {
          const previousAi = [...prev].reverse().find(message => message.role === 'ai');
          return previousAi?.text === displayText
            ? prev
            : [...prev, { role: 'ai', channel: 'web', text: displayText }];
        });
      }
    } catch { /* silent — idle checkin failure must never break the UI */ } finally {
      setBusy(false);
    }
  }, [busy, chat, profile, scores, programs, chosenSchools, essays, tasks, strengths, weaknesses, stepIdx, auth?.token, sessionId, language, aiConfig]);

  const submitCv = useCallback(() => {
    const sourceBundle = buildProfileSourceBundle({
      fileText: cvFileTextDraft,
      pastedText: cvDraft,
      additionalText: cvExtra,
    });
    if (!sourceBundle.combinedOriginal) return;
    setCvText(sourceBundle.combinedOriginal);
    setCvFile(cvFileDraft);
    saveDocument({
      name: cvFileDraft?.name || titleFromText(cvDraft || cvExtra, 'CV / Resume'),
      type: 'resume',
      source: cvFileDraft ? 'Upload' : 'Simulation',
      status: 'Ready',
      text: sourceBundle.combinedOriginal,
      file: cvFileDraft,
      linkedWorkflow: 'my_cv',
    });
    setShowCvModal(false);
    setCvDraft('');
    setCvFileTextDraft('');
    setCvFileDraft(null);
    setCvExtra('');
    send(sourceBundle.advisorMessage, {
      profileSources: sourceBundle,
      cvExtraction: sourceBundle.fileText,
      extraText: [sourceBundle.pastedText, sourceBundle.additionalText].filter(Boolean).join('\n\n'),
    });
  }, [cvDraft, cvFileTextDraft, cvFileDraft, cvExtra, send, saveDocument]);

  const attachCv = useCallback(async (file) => {
    if (!file || busy) return;
    const ext = file.name.split('.').pop().toLowerCase();
    const card = { kind: 'cv', fileName: file.name, size: file.size };
    const fail = (problem) => setWork({ ...card, status: 'unread', problem });
    if (file.size > MAX_UPLOAD_BYTES) { fail('That file is over 3 MB. Choose a smaller PDF or Word file.'); return; }
    if (!['pdf', 'docx', 'txt', 'rtf'].includes(ext)) { fail('Choose a PDF or a Word (.docx) file.'); return; }
    stoppedRef.current = false;
    const epoch = sessionEpoch.current;
    setWork({ ...card, status: 'reading', startedAt: Date.now() });
    setBusy(true);
    let text = '';
    let stored = { name: file.name, size: file.size, type: file.type || 'text/plain' };
    let cutOff = false;
    try {
      if (ext === 'pdf' || ext === 'docx') {
        const mediaType = ext === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const controller = new AbortController();
        abortRef.current = controller;
        const timer = setTimeout(() => controller.abort(), 100000);
        const res = await fetch('/api/parse-file', {
          method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json', 'X-Request-Id': globalThis.crypto?.randomUUID?.() || `file-${Date.now()}`, ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
          body: JSON.stringify({ base64, mediaType, fileName: file.name, conversationId: sessionId }),
        }).finally(() => clearTimeout(timer));
        const data = await res.json();
        const refused = !res.ok && refusalOf(res.status, data);
        if (refused) {
          setBusy(false);
          setWork({ ...card, status: 'refused', refused, unsent: true, problem: data.error });
          return;
        }
        if (!res.ok) throw new Error(data.error || 'unreadable');
        text = String(data.text || '');
        stored = data.file || { name: file.name, size: file.size, type: mediaType };
        cutOff = !!data.cutOff;
      } else text = await file.text();
    } catch {
      setBusy(false);
      // "New session" while the file was being read: it belongs to the old one.
      if (epoch !== sessionEpoch.current) return;
      if (stoppedRef.current) setWork({ ...card, status: 'unread', problem: 'Stopped. Your file was not sent.', file, stopped: true });
      // A PDF is read by the model, so a failure there says nothing about the file.
      else if (ext === 'pdf') setWork({ ...card, status: 'unread', problem: `We could not read ${file.name} this time.`, file });
      else fail(`We could not read ${file.name}. Choose it again, or another file.`);
      return;
    }
    setBusy(false);
    if (epoch !== sessionEpoch.current) return;
    if (text.trim().length < 200) { fail(`There was too little text in ${file.name} to read. It may be a scanned picture.`); return; }
    const bundle = buildProfileSourceBundle({ fileText: text });
    setCvText(bundle.combinedOriginal);
    setCvFile(stored);
    saveDocument({ name: stored.name || file.name, type: 'resume', source: 'Upload', status: 'Ready', text: bundle.combinedOriginal, file: stored, linkedWorkflow: 'my_cv' });
    setWork(prev => ({ ...prev, read: true, cutOff }));
    send(bundle.advisorMessage, { profileSources: bundle, cvExtraction: bundle.fileText, extraText: '' });
  }, [busy, auth?.token, sessionId, saveDocument, send]);

  const stopWork = useCallback(() => { stoppedRef.current = true; abortRef.current?.abort(); }, []);

  const fetchSaved = useCallback(async () => fetch('/api/session', { headers: { Authorization: `Bearer ${auth?.token}` } })
    .then(res => (res.ok ? res.json() : null)).then(body => body?.data || null).catch(() => null), [auth?.token]);

  // The reply the server kept for a request, shown if it has arrived.
  const showSavedReply = useCallback(async (rid) => {
    const data = await fetchSaved();
    const reply = data?.chat?.find(m => m.sourceMessageId === `a-${rid}`);
    if (!reply) return false;
    await refreshSession();
    setChat(prev => {
      if (prev.some(m => m.sourceMessageId === reply.sourceMessageId)) return prev;
      const at = prev.findIndex(m => m.sourceMessageId === `u-${rid}`);
      return at < 0 ? [...prev, reply] : [...prev.slice(0, at + 1), reply, ...prev.slice(at + 1)];
    });
    setWork(null);
    return true;
  }, [fetchSaved, refreshSession]);

  const retryWork = useCallback(async () => {
    if (busy || !work?.text || retryingRef.current) return;
    retryingRef.current = true;
    try {
      // It may have arrived after all; then nothing is sent again.
      if (await showSavedReply(work.rid)) return;
      const bundle = isCvSubmissionMessage(work.text) && !work.extras?.profileSources
        ? buildProfileSourceBundle({ pastedText: cvText }) : null;
      setRetryTurn({ text: work.text, extras: { ...(work.extras || {}), ...(bundle ? { profileSources: bundle } : {}), requestId: work.rid } });
    } finally { retryingRef.current = false; }
  }, [busy, work, cvText, showSavedReply]);

  // Waiting without a live request (after a reload, a second tab or a lost
  // connection): the saved session is read until the reply is there.
  useEffect(() => {
    if (!work?.resumed || work.status !== 'running' || !auth?.token) return undefined;
    const limit = work.kind === 'cv' ? 180000 : isSchoolListRequest(work.text) ? 290000 : 100000;
    const check = async () => {
      if (await showSavedReply(work.rid)) return;
      if (Date.now() - work.startedAt > limit) setWork(prev => prev && { ...prev, status: 'failed' });
    };
    check();
    const timer = setInterval(check, 4000);
    return () => clearInterval(timer);
  }, [work?.resumed, work?.status, work?.rid, auth?.token, showSavedReply]);

  // A reply that arrives after Stop, or through another tab, closes the card.
  useEffect(() => {
    if (work?.rid && work.status !== 'running' && work.status !== 'refused' && chat.some(m => m.sourceMessageId === `a-${work.rid}`)) setWork(null);
  }, [chat, work]);

  // Leaving while a file is being read loses it, so the browser asks first.
  useEffect(() => {
    if (work?.status !== 'reading') return undefined;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [work?.status]);

  // "Try again" on a request that is taking too long: it is stopped, then sent again.
  const restartRef = useRef(false);
  const restartWork = useCallback(() => { restartRef.current = true; stopWork(); }, [stopWork]);
  useEffect(() => {
    if (!restartRef.current || busy || !work || work.status === 'running' || work.status === 'reading') return;
    restartRef.current = false;
    retryWork();
  }, [busy, work, retryWork]);

  // A few personal sentences for the result card, asked for once the result is there.
  const noticeAsked = useRef('');
  useEffect(() => {
    if (!auth?.token || !sessionHydrated || !scores || !cvText || profile?.notice || busy) return;
    if (profile?.computedOnly && plan === 'free') return;
    if (!guidesGraduates(getTrackConfig(profile || {}).key) || noticeAsked.current === cvText) return;
    noticeAsked.current = cvText;
    (async () => {
      try {
        await new Promise(resolve => setTimeout(resolve, 60));
        await sessionSaver.flush();
        const res = await fetch('/api/advisor', {
          method: 'POST', signal: AbortSignal.timeout(30000),
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
          body: JSON.stringify({ action: 'cv_notice', cvText, conversationId: sessionId }),
        });
        const data = await res.json();
        if (data.notice) setProfile(prev => (prev ? { ...prev, notice: data.notice } : prev));
      } catch { /* The card is complete without it. */ }
    })();
  }, [auth?.token, sessionHydrated, scores, cvText, profile, busy, sessionId, sessionSaver]);

  // The furthest step reached is kept, so the goal line never goes back.
  useEffect(() => {
    if (!sessionHydrated || !profile?.category || !usesNewJourney(getTrackConfig(profile).key)) return;
    const { current } = goalState({ essayReviews, essayText, essaySchool, profile, scores, programs, chosenSchools, narrative, narrativeText, strategy, cvText, essays, interviews, tasks, completedTasks, plan, undergrad, chat });
    if (current > (profile.goalStep || 1)) setProfile(prev => (prev ? { ...prev, goalStep: current } : prev));
  }, [sessionHydrated, profile, scores, programs, chosenSchools, narrative, narrativeText, strategy, cvText, essays, interviews, tasks, completedTasks, plan, undergrad, chat]);

  const handleFileUpload = useCallback((e) => {
    const file = e.target.files[0];
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();

    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('File is too large — please upload a PDF or Word file under 3 MB.');
      e.target.value = '';
      return;
    }

    if (ext === 'doc') {
      showToast('Legacy .doc format not supported — please save as .docx or PDF.');
      e.target.value = '';
      return;
    }

    if (!['pdf', 'docx', 'txt', 'rtf'].includes(ext)) {
      showToast('Upload a PDF, Word or text file.');
      e.target.value = '';
      return;
    }

    if (ext === 'pdf' || ext === 'docx') {
      const mediaType = ext === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      showToast(ext === 'pdf' ? 'Extracting text from PDF…' : 'Extracting text from Word document…');
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const base64 = ev.target.result.split(',')[1];
        try {
          const res = await fetch('/api/parse-file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
            body: JSON.stringify({ base64, mediaType, fileName: file.name, conversationId: sessionId }),
          });
          const data = await res.json();
          if (data.text) {
            setCvFileTextDraft(data.text);
            setCvFileDraft(data.file || { name: file.name, size: file.size, type: mediaType });
            showToast(ext === 'pdf' ? 'PDF loaded — review the text below.' : 'Word document loaded — review the text below.');
          }
          else showToast(res.status < 500 && data.error ? data.error : 'Could not extract text — please paste it manually.');
        } catch { showToast('Extraction failed — please paste the text manually.'); }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
      return;
    }

    // .txt / .rtf
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (!String(ev.target.result || '').trim()) { showToast('That file is empty, so nothing was added.'); return; }
      setCvFileTextDraft(ev.target.result);
      setCvFileDraft({ name: file.name, size: file.size, type: file.type || 'text/plain' });
    };
    reader.onerror = () => showToast('Could not read file — try pasting the text directly.');
    reader.readAsText(file);
    e.target.value = '';
  }, [auth?.token, sessionId, showToast]);

  // Replaces the draft, keeping the old one in Documents and one tap away.
  const applyRewrite = useCallback((text, previous) => {
    const name = essaySchool ? `Essay - ${essaySchool}` : titleFromText(previous, 'Essay Draft');
    saveDocument({ name: `Before rewrite - ${name}`, type: 'essay', source: 'Your draft', status: 'Ready', text: previous, linkedSchool: essaySchool, linkedWorkflow: 'essay_editor' });
    setEssayText(text);
    if (essaySchool) setEssays(prev => ({ ...prev, [essaySchool]: { question: essayQuestion, text } }));
    saveDocument({ name, type: 'essay', source: 'AI Rewrite', status: 'Generated', text, linkedSchool: essaySchool, linkedWorkflow: 'essay_editor' });
    setRewriteNote({ school: essaySchool, previous, text });
  }, [essaySchool, essayQuestion, saveDocument]);

  const rewriteEssay = useCallback(async () => {
    if (!essayText.trim()) { showToast('Paste your essay text in the editor first.'); return; }
    setBusy(true);
    setRewriteNote(null);
    try {
      const res = await fetch('/api/rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
        body: JSON.stringify({ text: essayText, school: essaySchool, narrative, narrativeText }),
      });
      const data = await res.json();
      if (data.result) {
        // Much shorter, or a question back, is probably not a full draft.
        const result = String(data.result).trim();
        if (result.length < essayText.trim().length / 2 || result.endsWith('?')) {
          setRewriteNote({ school: essaySchool, suggestion: data.result });
          showToast('Your draft was kept. See the suggestion beside it.');
        } else {
          applyRewrite(data.result, essayText);
        }
      }
      else showToast(res.status < 500 && data.error ? data.error : 'Rewrite failed. Please try again.');
    } catch { showToast('Rewrite failed. Please try again.'); }
    finally { setBusy(false); }
  }, [essayText, essaySchool, narrative, narrativeText, showToast, applyRewrite]);

  const undoRewrite = useCallback(() => {
    if (!rewriteNote) return;
    // Typing done since the rewrite is kept in Documents, not thrown away.
    if (![rewriteNote.text, rewriteNote.previous, ''].some(text => String(text).trim() === essayText.trim())) {
      const name = essaySchool ? `Essay - ${essaySchool}` : titleFromText(essayText, 'Essay Draft');
      saveDocument({ name: `Before undo - ${name}`, type: 'essay', source: 'Your draft', status: 'Ready', text: essayText, linkedSchool: essaySchool, linkedWorkflow: 'essay_editor' });
    }
    setEssayText(rewriteNote.previous);
    if (essaySchool) setEssays(prev => ({ ...prev, [essaySchool]: { question: essayQuestion, text: rewriteNote.previous } }));
    setRewriteNote(null);
  }, [rewriteNote, essayText, essaySchool, essayQuestion, saveDocument]);

  const applySuggestion = useCallback(() => {
    if (rewriteNote?.suggestion) applyRewrite(rewriteNote.suggestion, essayText);
  }, [rewriteNote, essayText, applyRewrite]);

  const dismissRewriteNote = useCallback(() => setRewriteNote(null), []);

  // Feedback only: the draft is read, never changed.
  const analyzeEssay = useCallback(async () => {
    if (!essayText.trim()) { showToast('Paste your essay text first.'); return; }
    if (busy) return;
    const askedIn = sessionId;
    setBusy(true);
    setReviewError(null);
    try {
      const res = await fetch('/api/essay-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth?.token}` },
        body: JSON.stringify({ text: essayText, school: essaySchool, question: essayQuestion, narrativeText: strategy || narrativeText, conversationId: sessionId, language }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.review) throw new Error(data.error);
      if (snapshotRef.current?.sessionId !== askedIn) return;
      setEssayReviews(prev => ({ ...prev, [essaySchool || '']: { ...data.review, school: essaySchool, reviewedAt: Date.now() } }));
      setDocTab('insights');
      setChat(prev => [...prev,
        { role: 'user', channel: 'web', text: essaySchool ? chatT(language, 'essayReviewAskedSchool').replace('{school}', () => essaySchool) : chatT(language, 'essayReviewAsked') },
        { role: 'ai', channel: 'web', text: usesPlatformShell(getTrackConfig(profile || {}).key) || filesPlace === 'Files' ? chatT(language, 'essayReviewReadyEssays') : chatT(language, 'essayReviewReady') }]);
      return { ok: true };
    } catch (error) {
      const message = error.message || 'The feedback did not come through. Please try again.';
      // The platform shell says it beside the draft; a second notice adds nothing.
      if (usesPlatformShell(getTrackConfig(profile || {}).key)) setReviewError({ school: essaySchool || '', message });
      else showToast(message);
      return { ok: false, error: message };
    } finally {
      setBusy(false);
    }
  }, [essayText, essaySchool, essayQuestion, strategy, narrativeText, busy, sessionId, auth?.token, showToast, language, profile]);

  // Feedback asked for from the chat. Unlike analyzeEssay above it never holds
  // the composer, and it is still collected after a reload.
  const [essayWork, setEssayWork] = useState(null);
  const essayCallRef = useRef(null);
  const waitFor = useCallback((value) => setProfile(prev => (prev ? { ...prev, essayWait: value } : prev)), []);
  const reviewArrived = useCallback((school, review) => {
    essayCallRef.current = null;
    setEssayWork(null);
    waitFor(null);
    setEssayReviews(prev => ({ ...prev, [school]: review }));
    const id = `essay-${review.askedAt}`;
    setChat(prev => (prev.some(message => message.sourceMessageId === id) ? prev
      : [...prev, { role: 'ai', channel: 'web', sourceMessageId: id, text: `Feedback on your ${school ? `${school} ` : ''}${degreeInfo(snapshotRef.current?.profile).doc === 'Essays' ? 'essay' : 'draft'} is ready.` }]));
  }, [waitFor]);
  const reviewFailed = useCallback((school, at, status, problem, refused) => {
    essayCallRef.current = null;
    setEssayWork(refused ? { school, startedAt: at, status: 'refused', refused, problem } : { school, startedAt: at, status, problem });
    waitFor({ school, at, status });
  }, [waitFor]);

  const reviewInChat = useCallback(async (options) => {
    if (!essayText.trim()) { showToast('Paste your essay text first.'); return; }
    if (essayCallRef.current && !options?.again) return;
    essayCallRef.current?.abort();
    const school = essaySchool || '';
    const at = Date.now();
    const askedIn = sessionId;
    const call = new AbortController();
    essayCallRef.current = call;
    const timer = setTimeout(() => call.abort(), ESSAY_LIMIT_MS);
    setEssayWork({ school, startedAt: at, status: 'running' });
    waitFor({ school, at });
    try {
      const res = await fetch('/api/essay-review', {
        method: 'POST',
        signal: call.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth?.token}` },
        body: JSON.stringify({ text: essayText, school, question: essayQuestion, narrativeText: strategy || narrativeText, conversationId: sessionId, language, keep: true, askedAt: at }),
      });
      const data = await res.json().catch(() => ({}));
      if (essayCallRef.current !== call || snapshotRef.current?.sessionId !== askedIn) return;
      if (!res.ok || !data.review) { reviewFailed(school, at, 'failed', data.error && res.status !== 502 ? data.error : '', refusalOf(res.status, data)); return; }
      reviewArrived(school, data.review);
    } catch {
      if (essayCallRef.current === call) reviewFailed(school, at, 'failed', '');
    } finally {
      clearTimeout(timer);
    }
  }, [essayText, essaySchool, essayQuestion, strategy, narrativeText, sessionId, auth?.token, showToast, language, waitFor, reviewArrived, reviewFailed]);

  const stopReview = useCallback(() => {
    const call = essayCallRef.current;
    if (!essayWork) return;
    reviewFailed(essayWork.school, essayWork.startedAt, 'stopped', '');
    call?.abort();
  }, [essayWork, reviewFailed]);

  // A page opened while feedback was still out picks the wait up again.
  useEffect(() => {
    const wait = profile?.essayWait;
    if (!JOURNEY_V2 || !wait || essayWork || essayCallRef.current || !sessionHydrated || hydratedToken !== auth?.token) return;
    setEssayWork({ school: wait.school, startedAt: wait.at, status: wait.status || 'running', resumed: !wait.status });
  }, [sessionHydrated, hydratedToken, auth?.token, profile, essayWork]);
  useEffect(() => {
    if (!essayWork?.resumed || essayWork.status !== 'running') return undefined;
    const { school, startedAt } = essayWork;
    const look = async () => {
      // Null when nothing is newer than this page, which may already hold it.
      const data = await refreshSession();
      const review = (data || snapshotRef.current)?.essayReviews?.[school];
      if (review?.askedAt === startedAt) reviewArrived(school, review);
      else if (Date.now() - startedAt > ESSAY_LIMIT_MS) reviewFailed(school, startedAt, 'failed', '');
    };
    look();
    const timer = setInterval(look, 4000);
    return () => clearInterval(timer);
  }, [essayWork?.resumed, essayWork?.status, essayWork?.startedAt]);

  const essayReview = essayReviews[essaySchool || '']
    || Object.values(essayReviews).filter(Boolean).sort((a, b) => (b.reviewedAt || 0) - (a.reviewedAt || 0))[0]
    || null;
  const setEssayReview = useCallback((change) => {
    setEssayReviews(prev => (prev[essaySchool || ''] ? { ...prev, [essaySchool || '']: change(prev[essaySchool || '']) } : prev));
  }, [essaySchool]);

  // The day a plan is switched on the advisor says where to begin, once. An
  // account first seen already paid is only recorded.
  useEffect(() => {
    if (!(PLATFORM_SHELL || JOURNEY_V2) || !sessionHydrated || hydratedToken !== auth?.token || !profile?.category) return;
    if (!usesNewJourney(getTrackConfig(profile).key) || profile.lastSeenPlan === plan) return;
    const seen = profile.lastSeenPlan;
    setProfile(prev => ({ ...(prev || {}), lastSeenPlan: plan }));
    if (seen && planRank(plan) > planRank(seen)) {
      setChat(prev => [...prev, { role: 'ai', channel: 'web', text: firstPaidMessage(plan, profile, strategist, prev) }]);
      // They land on the question, ready to answer it.
      setTimeout(() => document.querySelector('.pj #pp-input')?.focus(), 600);
    }
  }, [sessionHydrated, hydratedToken, auth?.token, profile, plan, strategist]);

  const choosing = useRef(false);
  const choosePlan = useCallback(async (key) => {
    if (choosing.current || !auth?.token) return false;
    if (key === 'free' && plan !== 'free' && !window.confirm(sayIn(language, 'Go back to the Free plan? Your work is kept, but your story, essays and Community close.'))) return false;
    choosing.current = true;
    try {
      const res = await fetch('/api/choose-plan', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
        body: JSON.stringify({ plan: key }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.plan) throw new Error(body.error || '');
      planChosenAt.current = Date.now();
      followPlan(auth.token, body.plan, null);
      showToast(planChosen(body.plan, profile));
      return true;
    } catch (error) {
      showToast(error.message && !/fetch|network|load failed/i.test(error.message) ? error.message : 'The plan was not changed. Please try again.');
      return false;
    } finally { choosing.current = false; }
  }, [auth?.token, followPlan, showToast, plan, language, profile]);
  // Every plan button comes through here: a plan is chosen or asked for, and
  // anything else opens the contact window.
  const contactOrChoose = useCallback((target) => {
    if (instantPlans && PLAN_CHOSEN[target]) choosePlan(target);
    else setShowContactModal(target);
  }, [instantPlans, choosePlan]);

  const startStory = useCallback(() => {
    setResumedQuestion(false);
    setChat(prev => {
      const text = storyOpening(prev, profile);
      return text ? [...prev, { role: 'ai', channel: 'web', text }] : prev;
    });
  }, [profile]);

  const saveEssayToDocuments = useCallback(() => {
    if (!essayText.trim()) { showToast('Paste your essay text first.'); return; }
    if (essaySchool) setEssays(prev => ({ ...prev, [essaySchool]: { question: essayQuestion, text: essayText } }));
    saveDocument({
      name: essaySchool ? `Essay - ${essaySchool}` : titleFromText(essayText, 'Essay Draft'),
      type: 'essay',
      source: 'Simulation',
      status: 'Ready',
      text: essayText,
      linkedSchool: essaySchool,
      linkedWorkflow: 'essay_editor',
    });
  }, [essayText, essaySchool, essayQuestion, setEssays, saveDocument, showToast]);

  const saveCvToDocuments = useCallback((text = cvText) => {
    if (!String(text || '').trim()) { showToast('Add your CV text first.'); return; }
    saveDocument({
      name: cvFile?.name || titleFromText(text, 'CV / Resume'),
      type: 'resume',
      source: cvFile ? 'Upload' : 'Simulation',
      status: 'Ready',
      text: withoutSourceMarkers(text),
      file: cvFile,
      linkedWorkflow: 'my_cv',
    });
  }, [cvText, cvFile, saveDocument, showToast]);

  const selectEssaySchool = useCallback((school) => {
    // A draft that has no school yet is kept before another takes its place.
    if (JOURNEY_V2 && !essaySchool && school && essayText.trim()) {
      saveDocument({ name: titleFromText(essayText, 'Essay Draft'), type: 'essay', source: 'Your draft', status: 'Ready', text: essayText, linkedWorkflow: 'essay_editor' });
    }
    if (essaySchool && essaySchool !== school) {
      setEssays(prev => ({ ...prev, [essaySchool]: { question: essayQuestion, text: essayText } }));
    }
    setEssaySchool(school);
    const existing = essays[school];
    setEssayQuestion(existing?.question || '');
    setEssayText(existing?.text || '');
  }, [essaySchool, essayQuestion, essayText, essays, saveDocument]);

  const currentTrack = resolveTrack(profile || {});
  const currentConfig = getTrackConfig(profile || {});
  const currentSteps = currentConfig.steps;
  const reopenProgramSelection = useCallback(() => {
    setChosenSchools(null);
    setCandTab('advisor');
  }, []);
  const confirmTargetSchools = useCallback((schools) => {
    const programValidation = validateProgramList(programs);
    // A short list is shown, so schools on it can be chosen too.
    if (!programValidation.count) {
      console.warn('[program-list]', { event: 'stage_transition_blocked', reason: 'confirm_without_valid_programs' });
      showToast(PROGRAM_GENERATION_FAILURE_REPLY);
      return;
    }
    const availableNames = new Set(programValidation.programs.map(program => String(program.name || '').trim()));
    const confirmed = [...new Set((Array.isArray(schools) ? schools : []).map(name => String(name || '').trim()).filter(Boolean))]
      .filter(name => availableNames.has(name));
    if (!confirmed.length) return;
    const userText = `I confirm these target schools: ${confirmed.join(' | ')}.`;
    const grade = undergradGradeNumber(profile || {});
    const aiText = profile?.category === 'Undergraduate' && usesBubbles('undergraduate')
      ? `Saved. What should we work on next? → My activities | My tests | ${grade && grade <= 10 ? 'Explore majors' : 'My essays'}`
      : plan === 'free'
      ? `Your target schools are saved. ${PLAN_UPGRADE_MESSAGE}`
      : `Your targets are locked in. Now let's shape your Narrative & Strategy. ${storyAsk(chat, profile)}`.trim();
    setChosenSchools(confirmed);
    const inShell = usesPlatformShell(getTrackConfig(profile || {}).key);
    if (profile?.firstVisit) setProfile(prev => ({ ...(prev || {}), firstVisit: false }));
    console.info('[program-list]', { event: 'stage_transition_attempted', targetStage: 'Narrative', allowed: true, chosenCount: confirmed.length });
    setCandTab(inShell ? 'plan' : 'advisor');
    setInput('');
    setBusy(false);
    setChat(prev => {
      const lastTwo = prev.slice(-2);
      if (lastTwo[0]?.text === userText && lastTwo[1]?.text === aiText) return prev;
      return [...prev, { role: 'user', channel: 'web', text: userText }, { role: 'ai', channel: 'web', text: aiText }];
    });
  }, [programs, showToast, plan, profile, chat]);

  // Undergrad engine candidate-side actions (mark task/roadmap item done,
  // acknowledge a reminder, rebuild the roadmap). All persist via `undergrad`.
  const setUndergradTaskStatus = useCallback((id, status, kind = 'task') => {
    setUndergrad(prev => {
      const s = ensureUndergradState(prev);
      const now = Date.now();
      if (kind === 'roadmap') {
        return { ...s, roadmap: s.roadmap.map(it => (it.id === id ? { ...it, status, updatedAt: now } : it)) };
      }
      const updated = status === 'done'
        ? completeTask(s, id, now)
        : { ...s, tasks: s.tasks.map(t => (t.id === id ? { ...t, status, updatedAt: now, lastUpdateAt: now } : t)) };
      return runScheduledNagger(updated, { candidateId: updated.candidateId, now }).state;
    });
  }, []);

  const savePractice = useCallback((type, score) => {
    setUndergrad(prev => {
      const s = ensureUndergradState(prev);
      return { ...s, practice: { ...(s.practice || {}), [type]: { score, at: Date.now() } } };
    });
  }, []);

  const acknowledgeReminder = useCallback((id) => {
    setUndergrad(prev => {
      const s = ensureUndergradState(prev);
      return { ...s, reminders: s.reminders.map(r => (r.id === id ? { ...r, status: 'acknowledged', updatedAt: Date.now() } : r)) };
    });
  }, []);

  const regenerateRoadmap = useCallback(() => {
    setUndergrad(prev => {
      const s = ensureUndergradState(prev, auth?.user?.id || sessionId);
      return syncRoadmap(s, {
        candidateId: s.candidateId,
        profile: s.profile,
        grade: profile?.grade,
        targetCountry: profile?.destination || profile?.countries,
        targetMajor: profile?.intendedMajor || profile?.major || profile?.subjects,
        now: Date.now(),
      });
    });
  }, [auth?.user?.id, sessionId, profile]);

  // Show the first-run track picker once a candidate session has hydrated and
  // the candidate has no category yet (brand-new, or a legacy profile that
  // never captured one). Picking a card feeds send() the opening-path token.
  const showOnboarding = screen === 'candidate'
    && sessionHydrated
    && !!auth?.user
    && !String(profile?.category || '').trim();

  // Without the saved session the portals would show an empty account.
  const needsSession = loadFailed && !!auth?.token && (screen === 'candidate' || screen === 'admin');

  const sharedProps = {
    screen, role, setRole, showOnboarding,
    showPw, setShowPw,
    candTab, setCandTab,
    docTab, setDocTab,
    adminTab, setAdminTab,
    sel, setSel,
    override, setOverride,
    narrative, setNarrative,
    narrativeText, setNarrativeText, narrativeTextUpdatedAt, setNarrativeTextUpdatedAt, narrativeCoaching, strategy,
    undergrad, setUndergradTaskStatus, savePractice, acknowledgeReminder, regenerateRoadmap,
    reminders, setReminders, failedTurn, retryLastTurn, resumedQuestion, startStory, buildingList,
    sessionId, chat, setChat, input, setInput, busy,
    sessionLoading: !!auth?.token && hydratedToken !== auth.token,
    STEPS: currentSteps, UNDERGRAD_STEPS, stepIdx,
    currentConfig, currentTrack,
    profile, scores, setScores, strengths, weaknesses, programs, chosenSchools, setChosenSchools, reopenProgramSelection, confirmTargetSchools, insights, essayReview, setEssayReview, reviewError, planRequest, setPlanRequest, strategist, setEssays, planner, savePlanner,
    tasks, completedTasks, setCompletedTasks,
    cvText, setCvText, cvFile, setCvFile,
    essayText, setEssayText,
    essaySchool, setEssaySchool,
    essayQuestion, setEssayQuestion,
    essays, documents, setDocuments, archiveDocument, saveDocument, saveEssayToDocuments, saveCvToDocuments, interviews,
    showCvModal, setShowCvModal,
    showContactModal, setShowContactModal: contactOrChoose, instantPlans, choosePlan,
    cvDraft, setCvDraft,
    aiConfig, setAiConfig,
    plan,
    language, setLanguage,
    authUser: auth?.user || null, authToken: auth?.token || null, authError, authBusy, adminSecret,
    requiresOAuthDetails, saveUserDetails, saveProfileFields, updateAuthUser, setProfile,
    login, register, adminAuth,
    go, signOut, refreshSession, essayReviews, setEssayReviews, essayWork, reviewInChat, stopReview, saveStatus, draftConflicts, resolveDraft, send, sendIdleCheckin, submitCv, handleFileUpload, work, setWork, attachCv, stopWork, retryWork, restartWork, rewriteEssay, analyzeEssay, rewriteNote, undoRewrite, applySuggestion, dismissRewriteNote, strategistUnread, setStrategistUnread, selectEssaySchool, resetSession, showToast,
    noop: () => showToast('This section is coming soon.'),
    forgot: () => { setAuthError(''); setScreen('password-reset'); },
  };

  return (
    <div style={{ fontFamily: screen === 'candidate' ? "'Albert Sans',system-ui,sans-serif" : "'Public Sans',system-ui,sans-serif", color: screen === 'candidate' ? '#33405e' : '#1c2433', minHeight: '100vh', background: screen === 'candidate' ? 'linear-gradient(180deg,#faf7f2 0%,#f6f1e8 100%)' : '#eef1fc' }}>
      {toast && (
        <div className="pp-toast" role="status" style={{
          position: 'fixed', left: '50%', bottom: 28, transform: 'translateX(-50%)',
          background: screen === 'candidate' ? '#141b34' : '#16233f', color: '#fff', padding: '12px 22px', borderRadius: 10,
          fontSize: 14, fontWeight: 600, boxShadow: '0 12px 30px rgba(15,26,48,.32)',
          zIndex: 9999, animation: 'pwFade .25s ease',
          // The candidate's message wraps on a narrow screen instead of running off it.
          ...(screen === 'candidate' ? { width: 'max-content', maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box' } : { whiteSpace: 'nowrap' }),
        }}>
          {toast}
        </div>
      )}

      {!loadFailed && (((screen === 'candidate' || screen === 'admin') && loginEnded) || (screen === 'candidate' && saveStatus !== 'saved' && saveStatus !== 'saving')) && (
        <div role="alert" style={{
          position: 'fixed', left: '50%', top: 12, transform: 'translateX(-50%)', zIndex: 9998, maxWidth: 'calc(100vw - 24px)',
          display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderRadius: 10,
          background: '#fff1f1', border: '1px solid #f3b4b4', color: '#8f1d1d', fontSize: 14, fontWeight: 600,
          boxShadow: '0 12px 30px rgba(15,26,48,.18)', boxSizing: 'border-box',
        }}>
          <span>{SAVE_PROBLEM[loginEnded ? 'signed-out' : saveStatus]}</span>
          {(loginEnded || saveStatus === 'signed-out') && (
            <button type="button" onClick={signInAgain} style={{ background: '#8f1d1d', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
              Sign in
            </button>
          )}
          {!loginEnded && saveStatus === 'failed' && (
            <button type="button" onClick={() => sessionSaver.flush()} style={{ background: '#8f1d1d', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
              Try now
            </button>
          )}
        </div>
      )}

      {askNewSession && <NewSessionDialog used={freeIsUsed({ plan, scores, chat, profile })} onCancel={() => setAskNewSession(false)} onConfirm={startOver} />}

      {/* CV / Background Upload Modal */}
      {showCvModal && (
        <div className="pp-dialog-back" style={{ position: 'fixed', inset: 0, background: 'rgba(15,26,48,.6)', zIndex: 9000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div ref={cvDialog} role="dialog" aria-modal="true" aria-label="Upload Your Profile" tabIndex={-1} className="pw-profile-modal pp-dialog" style={{ background: '#fff', borderRadius: 18, width: '100%', maxWidth: 620, maxHeight: 'min(92dvh, 760px)', boxShadow: '0 24px 60px rgba(15,26,48,.28)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, padding: '28px 32px 8px', flexShrink: 0 }}>
              <h2 style={{ fontFamily: "'Newsreader',serif", fontSize: 26, fontWeight: 600, color: '#141b34', margin: 0 }}>Upload Your Profile</h2>
              <button onClick={() => { setShowCvModal(false); setCvDraft(''); setCvFileTextDraft(''); setCvFileDraft(null); setCvExtra(''); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#8a93a3', fontSize: 26, lineHeight: 1, padding: 0 }}>×</button>
            </div>
            <div style={{ overflowY: 'auto', minHeight: 0, padding: '0 32px 16px' }}>
            <p style={{ fontSize: 14, color: '#7a8295', marginBottom: 16, lineHeight: 1.5 }}>
              Paste your CV or upload a file. Add honors, awards, major achievements, test scores, goals, and recommenders if they are not already clear.
            </p>

            {/* File upload row */}
            <label className="pw-file" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, background: '#f4f6fb', border: '1.5px dashed #c5cde0', borderRadius: 10, padding: '11px 16px', cursor: 'pointer', marginBottom: 12, fontSize: 13, color: '#6b7280', fontWeight: 600, fontFamily: 'inherit' }}>
              <svg viewBox="0 0 24 24" width="17" height="17" style={{ fill: 'none', stroke: '#5b46e0', strokeWidth: '1.8', strokeLinecap: 'round', strokeLinejoin: 'round', flexShrink: 0 }}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
              </svg>
              {cvFileTextDraft
                ? (cvFileDraft ? `File loaded: ${cvFileDraft.name}` : 'File text loaded')
                : 'Upload PDF or Word (.docx) under 3 MB'}
              <input type="file" accept=".txt,.rtf,.pdf,.docx" onChange={handleFileUpload} aria-label="Upload your CV file" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }} />
            </label>

            {/* Extracted file text — shown so the candidate can see and edit what
                was parsed from the upload before submitting. */}
            {cvFileTextDraft && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.5px', color: '#2fa876' }}>
                    ✓ EXTRACTED FROM FILE{cvFileDraft?.name ? ` · ${cvFileDraft.name}` : ''}
                  </div>
                  <button
                    onClick={() => { setCvFileTextDraft(''); setCvFileDraft(null); }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#8a93a3', fontSize: 12, fontWeight: 600, fontFamily: 'inherit' }}
                  >
                    Remove file
                  </button>
                </div>
                <textarea
                  value={cvFileTextDraft}
                  onChange={e => setCvFileTextDraft(e.target.value)}
                  aria-label="Extracted CV text"
                  placeholder="Text extracted from your file appears here…"
                  style={{ width: '100%', height: 'clamp(110px, 24dvh, 180px)', border: '1px solid #cfe6dc', background: '#f6fbf8', borderRadius: 10, padding: '14px 16px', fontSize: 13.5, fontFamily: 'inherit', resize: 'vertical', outline: 'none', color: '#1c2433', boxSizing: 'border-box', lineHeight: 1.6 }}
                />
                <div style={{ fontSize: 12, color: '#8a93a3', marginTop: 6 }}>
                  Review the extracted text above. You can edit it before analyzing.
                </div>
              </div>
            )}

            <div style={{ position: 'relative', marginBottom: 6 }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.5px', color: '#9aa3b5', marginBottom: 8 }}>PASTED CV / PROFILE TEXT</div>
              <textarea
                value={cvDraft}
                onChange={e => setCvDraft(e.target.value)}
                placeholder="Paste your CV, resume text, or work history…"
                style={{ width: '100%', height: 'clamp(96px, 21dvh, 160px)', border: '1px solid #d7ddec', borderRadius: 10, padding: '14px 16px', fontSize: 14, fontFamily: 'inherit', resize: 'vertical', outline: 'none', color: '#1c2433', boxSizing: 'border-box', lineHeight: 1.6 }}
              />
            </div>

            <div style={{ borderTop: '1px dashed #d7ddec', margin: '14px 0 14px', padding: '14px 0 0' }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.5px', color: '#9aa3b5', marginBottom: 4 }}>ANYTHING ELSE TO ADD <span style={{ color: '#b6bdcd', fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional)</span></div>
              <div style={{ fontSize: 12, color: '#8a93a3', marginBottom: 8, lineHeight: 1.5 }}>
                Use this for honors, awards, major achievements, goals, recommenders, or context missing from the CV.
              </div>
              <textarea
                value={cvExtra}
                onChange={e => setCvExtra(e.target.value)}
                placeholder="e.g. I was born in Brazil, started in banking, switched to tech startup... My portfolio includes interactive installations and prototypes. My recommenders are my VP and my professor..."
                style={{ width: '100%', height: 'clamp(84px, 16dvh, 110px)', border: '1px solid #d7ddec', borderRadius: 10, padding: '14px 16px', fontSize: 14, fontFamily: 'inherit', resize: 'vertical', outline: 'none', color: '#1c2433', boxSizing: 'border-box', lineHeight: 1.6 }}
              />
            </div>
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', alignItems: 'center', padding: '14px 32px 24px', borderTop: '1px solid #eef1f7', background: '#fff', position: 'sticky', bottom: 0, flexShrink: 0 }}>
              <span style={{ fontSize: 12, color: '#b6bdcd', flex: 1 }}>{(cvFileTextDraft + ' ' + cvDraft + ' ' + cvExtra).trim().split(/\s+/).filter(Boolean).length} words across all sources</span>
              <button onClick={() => { setShowCvModal(false); setCvDraft(''); setCvFileTextDraft(''); setCvFileDraft(null); setCvExtra(''); }} style={{ background: 'none', border: '1px solid #d7ddec', borderRadius: 9, padding: '11px 22px', fontSize: 14, fontWeight: 600, color: '#6b7280', cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
              <button className="pp-dialog-primary" onClick={submitCv} disabled={!cvFileTextDraft.trim() && !cvDraft.trim() && !cvExtra.trim()} style={{ background: 'linear-gradient(135deg,#94b3fb,#b899fb)', border: 'none', borderRadius: 999, padding: '11px 26px', fontSize: 14, fontWeight: 700, color: '#fff', cursor: (cvFileTextDraft.trim() || cvDraft.trim() || cvExtra.trim()) ? 'pointer' : 'not-allowed', fontFamily: 'inherit', opacity: (cvFileTextDraft.trim() || cvDraft.trim() || cvExtra.trim()) ? 1 : 0.5, boxShadow: '0 3px 10px rgba(148,153,251,.4)' }}>
                Analyze →
              </button>
            </div>
          </div>
        </div>
      )}

      {showContactModal && <ContactModal onClose={() => setShowContactModal(false)} profile={profile} user={auth?.user} token={auth?.token} requestedPlan={showContactModal} planRequest={planRequest} onRequested={setPlanRequest} />}

      {screen === 'login' && <Login {...sharedProps} />}
      {screen === 'password-reset' && <PasswordReset token={resetToken} go={(next) => {
        if (resetToken) { setAuth(null); setResetToken(null); }
        setAuthError(''); go(next);
      }} />}
      {screen === 'register' && <Register {...sharedProps} />}
      {screen === 'landing' && <Landing {...sharedProps} />}
      {screen === 'terms' && <LegalPage {...sharedProps} type="terms" />}
      {screen === 'privacy' && <LegalPage {...sharedProps} type="privacy" />}
      {!needsSession && screen === 'candidate' && <ErrorBoundary><CandidatePortal key={sessionsStarted} {...sharedProps} /></ErrorBoundary>}
      {!needsSession && screen === 'admin' && <ErrorBoundary><AdminPortal {...sharedProps} /></ErrorBoundary>}
      {needsSession && (
        <ErrorPanel
          title="We could not load your work. Your login is safe."
          action="Try again"
          onAction={() => { setLoadFailed(false); setLoadAttempt(n => n + 1); }}
        />
      )}
    </div>
  );
}
