/*
 * One-question-at-a-time AI Advisor with the insight tracker beside it.
 * The latest exchange is shown large; earlier messages stay one tap away.
 * Only the latest question can be answered. The tracker and the reminders use
 * saved answers only (lib/insight-tracker.js, lib/reminders.js).
 * Choosing a school writes through setChosenSchools / confirmTargetSchools,
 * the exact state Analysis and the Universities tab read.
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { renderFormattedText } from '../../lib/formatText.jsx';
import { visibleCandidateChat } from '../../lib/candidateChat.js';
import { useNow } from '../../lib/useNow.js';
import { isIntakeQuestion } from '../../../lib/candidate-facts.js';
import { focusStart, isOpenQuestion, numberQuestion, parseOptions, splitQuestion } from '../../../lib/advisor-turn.js';
import { buildTracker } from '../../../lib/insight-tracker.js';
import SchoolListCard from '../journey/SchoolListCard.jsx';
import { addReminder, completeReminder, findReminder, formatReminderTime, moveReminder, reminderChoices, splitReminders, tomorrowMorning } from '../../../lib/reminders.js';
import { normalizeProgramList } from '../../../lib/program-normalizer.js';
import { needsProgramRecovery } from '../../../lib/program-ready-gate.js';
import { deriveNarrativeProgress } from '../../lib/narrativeProgress.js';
import { N1_QUESTION } from '../../../lib/selection-continuity.js';
import NarrativeModal from './AdvisorNarrativeModal.jsx';
import AdvisorColumn from '../platform/AdvisorColumn.jsx';
import { stepActions } from '../../lib/stepActions.js';
import AdvisorTracker from './AdvisorTracker.jsx';
import Icon from './AdvisorIcon.jsx';
import './advisor.css';

// Mirrors the deterministic message confirmTargetSchools() injects in App.jsx.
const NARRATIVE_START = `Your targets are locked in. Now let's shape your Narrative & Strategy. ${N1_QUESTION}`;

// Reminders the candidate set aside with "Back to our chat". They stay due in
// the bell but do not cover the chat again until the page is reloaded.
const setAside = new Set();

const CREAM = '#f2f6ff';
const BORDER = '#dbe4f7';
const BORDER_2 = '#e3ebfa';
const INK = '#111a33';
const BODY = '#38456b';
const MUTED = '#5a6a8f';
const MUTED_2 = '#8b97b8';
const VIOLET = '#3a63ff';
const PERI = 'linear-gradient(135deg,#3a63ff,#6d8cff)';

const TIER_COLORS = {
  red: { fg: '#e8476b', bg: '#ffe9ef', bar: '#e8476b' },
  yellow: { fg: '#e08600', bg: '#ffffff', bar: '#e08600' },
  green: { fg: '#0ca678', bg: '#e6faf3', bar: '#0ca678' },
  grey: { fg: MUTED_2, bg: BORDER, bar: '#97a3c0' },
};

// Same state-driven suggestion logic already used by AdvisorChatFirst — keyed
// off structured stage state (scores/programs/chosenSchools/narrative), never
// off substring matching of the last AI message.
function contextualChips({ scores, programs, chosenSchools, narrative, narrativeQnAComplete, cvText }) {
  if (!scores) {
    // Nothing to continue before the CV: the CV is what starts the analysis.
    if (!cvText) return [{ label: 'Add my CV', upload: true }, { label: 'I don’t have a CV', msg: 'I don’t have a CV. Ask me what you need, one question at a time.' }];
    return [
      { label: 'Continue analysis', msg: 'Continue my analysis.' },
      { label: 'What is missing from my profile?', msg: 'What is missing from my profile?' },
    ];
  }
  if (!programs?.length) {
    return [
      { label: 'Show my school list', msg: 'Generate my complete school list now. I cannot see any schools in Chat or Analysis.' },
      { label: 'What is missing from my profile?', msg: 'What is missing from my profile?' },
      { label: 'How competitive am I?', msg: 'Walk me through my readiness snapshot.' },
    ];
  }
  if (!chosenSchools?.length) {
    return [
      { label: 'Why do these fit me?', msg: 'Show me why these programs fit my profile.' },
      { label: 'Safer vs ambitious', msg: 'Compare my safer options against my ambitious options.' },
      { label: 'What should I do next?', msg: 'What should I do next?' },
    ];
  }
  // `narrative` only reflects a genuine Pivot/Upgrade choice once N1-N4 have
  // actually been answered in this chat. A non-null narrative alongside an
  // incomplete Q&A is stale data (e.g. carried over from a reset/reused
  // session, or a profile field set some other way) — treat it as unresolved
  // so we never skip straight to CV/essay chips without the candidate having
  // gone through the narrative step.
  if (!narrative || !narrativeQnAComplete) {
    if (!narrativeQnAComplete) return [];
    return [
      { label: 'Continue narrative', msg: `Continue with the next narrative question using my confirmed target schools: ${(chosenSchools || []).join(' | ')}.` },
      { label: 'Improve my odds', msg: 'What would most improve my odds at my target schools?' },
    ];
  }
  return [
    { label: 'Work on my CV', msg: 'Help me optimize my CV for my target schools.' },
    { label: 'Start my essays', msg: 'What essays do I need, and where should I start?' },
    { label: 'What should I do next?', msg: 'What should I do next?' },
  ];
}

// What the advisor is doing right now, in a few words.
function shortStatusLabel(message, elapsed) {
  if (elapsed >= 60) return 'Still working';
  const text = String(message || '');
  if (/\b(cv|resume|résumé|file|document|transcript|upload)\b/i.test(text)) return 'Reading CV';
  if (/\b(school|schools|program|programs|university|universities|portfolio|match)\b/i.test(text)) return 'Checking schools';
  if (/\b(score|scores|fit|profile|readiness|competitive)\b/i.test(text)) return 'Scoring profile';
  if (elapsed >= 30) return 'Reviewing fit';
  return 'Still working';
}

function ToolStatusLine({ busy, message }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!busy) { setElapsed(0); return undefined; }
    const startedAt = Date.now();
    setElapsed(0);
    const iv = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(iv);
  }, [busy]);
  if (!busy) return null;
  const label = shortStatusLabel(message, elapsed);
  return (
    <div className="pa-wait" role="status"><i /><i /><i /><span>{label}</span></div>
  );
}

function ProvenanceChip({ children }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: MUTED, background: 'rgba(255,255,255,.9)', border: `1px solid ${BORDER_2}`, borderRadius: 999, padding: '4px 10px' }}>
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M6 1.2 10 2.8v3c0 2.6-1.7 4.3-4 5-2.3-.7-4-2.4-4-5v-3L6 1.2Z" stroke="#0ca678" strokeWidth="1.2" strokeLinejoin="round" /><path d="M4.2 6.1 5.5 7.4l2.3-2.8" stroke="#0ca678" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {children}
    </span>
  );
}

// School card — collapsed row shows the headline conclusion; expanded reveals
// fit index, provenance, and risk drivers. Same write-through choose action.
function ProgramCard({ program, pickIndex, showRank, pending, onChoose, chosen }) {
  const [open, setOpen] = useState(false);
  const c = TIER_COLORS[program.tierColor] || TIER_COLORS.red;
  const locked = program.tier === 'locked';
  const isChosen = chosen;
  const hasAdmitRate = Number.isFinite(Number(program.admitRate));
  const drivers = Array.isArray(program.fitDrivers) ? program.fitDrivers : [];
  const risks = Array.isArray(program.riskFlags) ? program.riskFlags : [];
  const gaps = Array.isArray(program.evidenceGaps) ? program.evidenceGaps : [];

  const chooseLabel = locked ? `${program.name} is locked` : isChosen ? `Remove ${program.name} from your targets` : `Choose ${program.name}`;

  return (
    <div style={{ display: 'flex', background: '#fff', borderStyle: 'solid', borderWidth: '1px 1px 1px 4px', borderColor: `${isChosen ? '#6d8cff' : BORDER} ${isChosen ? '#6d8cff' : BORDER} ${isChosen ? '#6d8cff' : BORDER} ${c.bar}`, borderRadius: 18, boxShadow: '0 1px 2px rgba(30,45,90,.04),0 8px 24px rgba(30,45,90,.05)', overflow: 'hidden', opacity: locked ? 0.72 : 1 }}>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'flex-start', padding: '15px 0 15px 14px' }}>
        <button
          className="pw-adv2-btn"
          onClick={() => !locked && onChoose(program.name)}
          aria-pressed={isChosen}
          aria-label={chooseLabel}
          title={chooseLabel}
          disabled={locked}
          style={{
            flex: 'none', width: 26, height: 26, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', font: 'inherit', fontSize: 12, fontWeight: 800, padding: 0,
            cursor: locked ? 'not-allowed' : 'pointer',
            ...(locked
              ? { border: '1.5px solid #dbe4f7', background: BORDER, color: '#8b97b8' }
              : isChosen
              ? { border: 'none', background: PERI, color: '#fff', boxShadow: '0 2px 7px rgba(58,99,255,.45)', animation: 'adv2Pop .4s ease' }
              : { border: '1.5px solid #c6d2ea', background: '#fff', color: '#6d8cff' }),
          }}
        >
          {isChosen
            ? (showRank ? pickIndex + 1 : <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.5 5 9l4.5-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>)
            : locked
            ? <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><rect x="2.5" y="5" width="7" height="5" rx="1.2" stroke="currentColor" strokeWidth="1.4" /><path d="M4.2 5V3.8a1.8 1.8 0 0 1 3.6 0V5" stroke="currentColor" strokeWidth="1.4" /></svg>
            : <svg width="13" height="13" viewBox="0 0 14 14" fill="none"><path d="M7 2.5v9M2.5 7h9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>}
        </button>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <button
          className="pw-adv2-btn pw-program-card-title"
          onClick={() => setOpen(v => !v)}
          aria-expanded={open}
          style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 10, background: 'none', border: 'none', padding: '14px 16px 14px 12px', cursor: 'pointer', font: 'inherit', textAlign: 'left', minHeight: 44 }}
        >
          <span style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>{program.name}</span>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.04em', borderRadius: 999, padding: '3px 9px', color: c.fg, background: c.bg }}>{program.tierLabel}</span>
          <span style={{ flex: 1 }} />
          {chosen && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: VIOLET, animation: pending ? 'adv2Pop .45s ease' : 'none' }}>
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="6" fill={VIOLET} /><path d="M4.4 7.2 6.2 9l3.2-4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              In portfolio
            </span>
          )}
          <span style={{ display: 'inline-flex', transform: `rotate(${open ? 180 : 0}deg)`, transition: 'transform .25s ease' }}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 6l4 4 4-4" stroke={MUTED_2} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        </button>
        {open && (
          <div style={{ borderTop: `1px solid ${BORDER}`, padding: 16, animation: 'adv2In .25s ease both' }}>
            {(fit != null || hasAdmitRate || program.selectivityLabel) && (
              <div className="pw-adv2-stats-grid" style={{ marginBottom: 12 }}>
                {fit != null && (
                  <div style={{ background: CREAM, borderRadius: 12, padding: '10px 12px' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.05em', color: MUTED_2, textTransform: 'uppercase' }}>Fit score</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: INK, marginTop: 3 }}>{fit}%</div>
                  </div>
                )}
                {hasAdmitRate && (
                  <div style={{ background: CREAM, borderRadius: 12, padding: '10px 12px' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.05em', color: MUTED_2, textTransform: 'uppercase' }}>Admit rate</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: INK, marginTop: 3 }}>~{Math.round(program.admitRate)}%</div>
                  </div>
                )}
                {program.selectivityLabel && (
                  <div style={{ background: CREAM, borderRadius: 12, padding: '10px 12px' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.05em', color: MUTED_2, textTransform: 'uppercase' }}>Selectivity</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: INK, marginTop: 3 }}>{program.selectivityLabel}</div>
                  </div>
                )}
              </div>
            )}
            {(program.fitExplanation || program.notes) && (
              <div style={{ fontSize: 13, lineHeight: 1.55, color: BODY, marginBottom: 12 }}>{program.fitExplanation || program.notes}</div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {program.selectivityLabel && <ProvenanceChip>{program.selectivityLabel} selectivity</ProvenanceChip>}
              {hasAdmitRate && <ProvenanceChip>Admit rate ~{Math.round(program.admitRate)}% · {program.admitRateSource}</ProvenanceChip>}
            </div>
            {(drivers.length > 0 || risks.length > 0 || gaps.length > 0) && (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.05em', color: MUTED_2, textTransform: 'uppercase', marginBottom: 7 }}>
                  {risks.length > 0 ? 'Risk drivers' : 'Fit drivers'}
                </div>
                {[...risks, ...(risks.length ? [] : drivers), ...gaps].map((r, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, fontSize: 13, lineHeight: 1.55, marginBottom: 5 }}>
                    <span style={{ flex: 'none', width: 5, height: 5, borderRadius: '50%', background: risks.length ? '#e8476b' : '#0ca678', marginTop: 7 }} />
                    <span>{r}</span>
                  </div>
                ))}
              </div>
            )}
            {locked && (
              <div style={{ marginTop: 14, fontSize: 13, color: MUTED, lineHeight: 1.55 }}>Upload your CV to unlock a verified estimate for this school.</div>
            )}
            {!locked && (
              <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                <button
                  className="pw-adv2-btn"
                  onClick={() => onChoose(program.name, { note: true })}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 7, borderRadius: 999, padding: '9px 16px', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer', minHeight: 38,
                    ...(isChosen
                      ? { border: 'none', background: PERI, color: '#fff', boxShadow: '0 3px 10px rgba(58,99,255,.4)', animation: 'adv2Pop .45s ease' }
                      : { border: '1px solid #6d8cff', background: '#fff', color: VIOLET }),
                  }}
                >
                  {isChosen && <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.5 5 9l4.5-6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                  {isChosen ? 'Marked as target' : 'Mark as target'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function NumberAnswer({ spec, question, onAnswer }) {
  const [value, setValue] = useState(spec.start);
  const id = useId();
  const share = (value - spec.min) / (spec.max - spec.min);
  const unit = value === 1 ? spec.one : spec.unit;
  return (
    <>
      <div>
        <p className="pa-num"><span>{value}</span><small>{unit}</small></p>
        <input id={id} type="range" aria-label={question} aria-valuetext={`${value} ${unit}`} min={spec.min} max={spec.max} value={value}
          onChange={event => setValue(Number(event.target.value))} style={{ '--p': `calc(20px + (100% - 40px) * ${share})` }} />
      </div>
      <button type="button" className="pa-big" onClick={() => onAnswer(`${value} ${unit}`)}>That’s right</button>
    </>
  );
}

// Menus such as "Review my list | Choose schools" are actions, not questions
// about the candidate, so "Not sure yet" and a reminder make no sense there.
const ACTION_OPTION = /^(?:let'?s|continue|review|work on|start|show|generate|upload|view|choose|build|recommend|catch me|practi[cs]e|improve|monthly|compare|see plans)\b/i;
// Before a track is chosen there is no analysis to continue.
const OPENING_CHIPS = [
  { label: 'Graduate, such as an MBA', msg: 'Graduate' },
  { label: 'Undergraduate', msg: 'Undergraduate' },
  { label: 'PhD or doctoral', msg: 'PhD' },
];
const UNSURE_OPTION = /not sure|don'?t know|skip|no idea|later/i;

function openingLine(message) {
  return String(message?.text || '').startsWith('Here is my CV') ? 'CV sent for analysis' : message?.text;
}

export default function AdvisorConversational({
  STEPS, stepIdx, chat, input, setInput, send, busy, scores, profile, setProfile, programs,
  setShowCvModal, cvText, narrative, narrativeText, strategy, setNarrative, chosenSchools, setChosenSchools, confirmTargetSchools, setCandTab, authUser, signOut,
  essays, planner, savePlanner, tasks, completedTasks, setCompletedTasks, undergrad, setUndergradTaskStatus, plan,
  reminders, setReminders, openReminderId, setOpenReminderId, failedTurn, retryLastTurn, resumedQuestion,
  column = false, hint = null, onHint, savedAnswers, history = text => text, payment = null, result = null, actions = null, firstVisit = false, journey = null,
}) {
  const bodyRef = useRef(null);
  const focusRef = useRef(null);
  const inputRef = useRef(null);
  const now = useNow();
  const [view, setView] = useState('chat');
  const [showHistory, setShowHistory] = useState(false);
  const [showList, setShowList] = useState(false);
  const [reminderStep, setReminderStep] = useState(null); // null | 'choose' | dueAt
  const [, refresh] = useState(0);
  // Ending an undergraduate session is code-enforced: the goodbye lets the
  // coach save its summary, then the student is signed out.
  const [endState, setEndState] = useState('idle'); // idle | sending | closing
  const handleEndSession = () => {
    if (busy || endState !== 'idle') return;
    setEndState('sending');
    send('Goodbye 👋');
  };
  useEffect(() => {
    if (endState === 'sending' && busy) { setEndState('closing'); return undefined; }
    if (endState === 'closing' && !busy) {
      // A failed goodbye saved nothing, so stay signed in and offer a retry.
      if (failedTurn) { setEndState('idle'); return undefined; }
      const t = setTimeout(() => { signOut?.(); }, 4000); // 4s to read the sign-off
      return () => clearTimeout(t);
    }
    return undefined;
  }, [endState, busy, signOut, failedTurn]);
  const [showNarrativeModal, setShowNarrativeModal] = useState(false);

  const visibleChat = visibleCandidateChat(chat, {
    whatsapp: authUser?.whatsappOptIn === true,
    telegram: authUser?.telegramOptIn === true,
  });
  const isUndergrad = profile?.category === 'Undergraduate';
  const firstName = String(profile?.name || authUser?.name || '').trim().split(/\s+/)[0] || '';

  const normalizedPrograms = useMemo(() => normalizeProgramList(programs, { profile }) || [], [programs, profile]);
  const hasPrograms = normalizedPrograms.length > 0;
  const lastIndex = visibleChat.length - 1;
  const lastMessage = visibleChat[lastIndex];
  const latestAiText = [...visibleChat].reverse().find(message => message.role === 'ai')?.text || '';
  const showProgramRecovery = !failedTurn && needsProgramRecovery(latestAiText, normalizedPrograms);
  const start = focusStart(visibleChat);

  // Every new message starts at its top, with earlier messages above it.
  useEffect(() => {
    setShowList(false);
    setReminderStep(null);
  }, [visibleChat.length]);
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    // The column keeps the whole thread and shows the latest message from its top.
    const latest = column ? body.querySelector('[data-latest]') : null;
    body.scrollTop = column ? Math.max(0, latest ? latest.offsetTop - 16 : body.scrollHeight)
      : showHistory ? Math.max(0, (focusRef.current?.offsetTop || 0) - 12) : 0;
    // The button just pressed is gone. Keep keyboard users at the new question.
    if (!busy && document.activeElement === document.body && visibleChat.length > 1) focusRef.current?.focus({ preventScroll: true });
  }, [visibleChat.length, busy, showHistory, !!result, !!journey?.loading, hasPrograms]);
  // The column's line about the screen beside it sits under the last message.
  useEffect(() => {
    const body = bodyRef.current;
    if (body && column && hint) body.scrollTop = body.scrollHeight;
  }, [hint?.text, hint?.actions?.[0]?.label]);

  // Pre-confirmation: local numbered pick order, batch-confirmed via the
  // existing confirmTargetSchools flow. Post-confirmation: choosing directly
  // toggles the real chosenSchools array — same write-through, no new state.
  const [picks, setPicks] = useState([]);
  const [justMarked, setJustMarked] = useState(null);
  const [markNotes, setMarkNotes] = useState([]);
  const isConfirmed = !!chosenSchools?.length;
  const showProgramList = hasPrograms;

  const rawNarrative = narrative ?? profile?.narrative;
  const { narrativeQnAComplete } = deriveNarrativeProgress(visibleChat, NARRATIVE_START);
  // Stale narrative data (non-null without N1-N4 having been answered here)
  // must route back to the Pivot/Upgrade modal, not stay hidden behind it.
  const narrativeDataIntegrityIssue = !!rawNarrative && !narrativeQnAComplete;
  // The Pivot/Upgrade narrative concept is never shown to undergraduates.
  // Once there is a story, its card is where it goes on.
  const showNarrativeCTA = !isUndergrad && !busy && !strategy && !narrativeText && chosenSchools?.length > 0 && (narrativeQnAComplete ? !rawNarrative : narrativeDataIntegrityIssue);
  const handleNarrativeChoose = () => {
    setShowNarrativeModal(false);
    send('Start my Narrative Strategy review using my existing evidence.', { action: 'start_narrative_strategy' });
  };

  const pushMarkNote = (name, markedNames) => {
    const byName = new Map(normalizedPrograms.map(p => [p.name, p]));
    const counts = { target: 0, safe: 0, reach: 0 };
    markedNames.forEach(n => {
      const color = byName.get(n)?.tierColor;
      if (color === 'yellow') counts.target += 1;
      else if (color === 'green') counts.safe += 1;
      else counts.reach += 1;
    });
    const label = (n, singular, plural) => (n === 1 ? `one ${singular}` : n === 2 ? `two ${plural}` : `${n} ${plural}`);
    const parts = [];
    if (counts.target) parts.push(label(counts.target, 'target', 'targets'));
    if (counts.safe) parts.push(label(counts.safe, 'safe', 'safes'));
    if (counts.reach) parts.push(label(counts.reach, 'reach', 'reaches'));
    const shape = parts.join(', ').replace(/, ([^,]*)$/, ' and $1');
    const coda = counts.target >= 1 && counts.reach >= 1 && counts.safe >= 1
      ? ' That’s the balanced shape we were aiming for.'
      : counts.target === 0
        ? ' Balance it with a target next.'
        : counts.reach === 0
          ? ' A reach alongside would round it out.'
          : '';
    setMarkNotes(notes => [...notes, { id: `mark-${Date.now()}`, anchor: visibleChat.length, text: `${name} marked as a target — that gives you ${shape} in your portfolio.${coda}` }]);
  };

  const handleChoose = (name, { note = false } = {}) => {
    if (isConfirmed) {
      const adding = !chosenSchools.includes(name);
      const next = adding ? [...chosenSchools, name] : chosenSchools.filter(n => n !== name);
      setChosenSchools(next);
      setJustMarked(name);
      if (note && adding) pushMarkNote(name, next);
      return;
    }
    const adding = !picks.includes(name);
    const next = adding ? [...picks, name] : picks.filter(n => n !== name);
    setPicks(next);
    if (note && adding) pushMarkNote(name, next);
  };

  const confirmPicks = () => {
    if (!picks.length || busy) return;
    confirmTargetSchools(picks);
    setPicks([]);
  };

  // Milestone lines — one quiet centered moment per real state transition.
  const [milestones, setMilestones] = useState([]);
  // Saved data arrives after the page loads. That is not a new CV or a new choice.
  const lastUserText = [...visibleChat].reverse().find(message => message.role === 'user')?.text || '';
  const prevCv = useRef(!!cvText);
  const prevChosen = useRef(chosenSchools?.length || 0);
  useEffect(() => {
    if (!journey && !!cvText && !prevCv.current && lastUserText.startsWith('Here is my CV')) {
      setMilestones(m => [...m, { id: `cv-${Date.now()}`, anchor: visibleChat.length, text: column ? 'CV saved. Your profile is up to date.' : 'CV saved — profile updated' }]);
    }
    prevCv.current = !!cvText;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cvText]);
  useEffect(() => {
    const count = chosenSchools?.length || 0;
    if (!journey && count > 0 && prevChosen.current === 0 && lastUserText.startsWith('I confirm these target')) {
      setMilestones(m => [...m, { id: `targets-${Date.now()}`, anchor: visibleChat.length, text: column ? `${count} school${count === 1 ? '' : 's'} added to your plan` : `Targets confirmed — ${count} school${count === 1 ? '' : 's'} in your portfolio` }]);
    }
    prevChosen.current = count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenSchools]);

  // The program list belongs to the message that introduced it. On later turns
  // it is one tap away instead of following every question.
  // Coming back to the chat later must not put the list above a new question.
  const [programsAnchor, setProgramsAnchor] = useState(() => (hasPrograms && isConfirmed ? 0 : null));
  useEffect(() => {
    if (hasPrograms && programsAnchor === null) {
      // A saved list arrives a moment after the page loads. Once schools are
      // chosen it must not land on top of the current question.
      setProgramsAnchor(isConfirmed ? 0 : visibleChat.length);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPrograms]);

  // These questions need a paid plan once the free list exists.
  const freeDone = plan === 'free' && hasPrograms && !isUndergrad;
  const chips = !busy && !profile?.category ? OPENING_CHIPS : !busy && !freeDone ? contextualChips({ scores, programs: normalizedPrograms, chosenSchools, narrative: rawNarrative, narrativeQnAComplete, cvText: isUndergrad || cvText }) : [];

  // From the 7th question on, the candidate can stop without losing anything:
  // every answer is already saved after each turn.
  const questionCount = visibleChat.filter(m => m.role === 'ai' && parseOptions(m.text)).length;
  const showEndForNow = questionCount >= 7;
  const handleEndChat = () => {
    setProfile?.(prev => ({ ...(prev || {}), profileCompleted: true }));
    setCandTab?.('dashboard');
  };

  // Answering a question also settles the reminder that was set for it.
  const reply = (text) => {
    const { question } = splitQuestion(parseOptions(lastMessage?.text)?.mainText || lastMessage?.text);
    const linked = question && findReminder(reminders, 'question', question);
    if (linked && String(text).trim() && !UNSURE_OPTION.test(text)) setReminders(list => completeReminder(list, linked.id));
    send(text);
  };

  const handleInlineOption = (option) => {
    // Any goodbye/end-session option (the button OR one the model happened to
    // emit) runs the same end-session + logout flow.
    if (isUndergrad && !journey && /\b(goodbye|end session|i'?m done|see you|gotta go)\b/i.test(String(option || ''))) {
      handleEndSession();
      return;
    }
    if (actions && Object.hasOwn(actions, option)) {
      actions[option]();
      return;
    }
    // A page of the student's own opens; on Free the chat talks about it instead.
    if (isUndergrad && journey?.page?.(option)) return;
    if (option === 'See plans') {
      setCandTab?.('settings');
      return;
    }
    const directTabs = {
      'View University List': 'universities',
      'View Roadmap': 'ugRoadmap',
      'Improve Activities': 'activities',
      'View Testing': 'testing',
    };
    if (isUndergrad && directTabs[option]) {
      (journey?.open || setCandTab)?.(directTabs[option]);
      return;
    }
    reply(option === 'Monthly Update' ? 'Start my short monthly profile update.' : option);
  };

  // Tracker
  const tracker = useMemo(() => buildTracker({ profile, scores, programs: normalizedPrograms, chosenSchools, narrative, strategy, narrativeText, cvText, essays, tasks, completedTasks, undergrad, now }),
    [profile, scores, normalizedPrograms, chosenSchools, narrative, strategy, narrativeText, cvText, essays, tasks, completedTasks, undergrad, now]);
  // Starts the sentence in the text field; the candidate finishes and sends it.
  const startAnswer = (prompt) => {
    setInput(prompt);
    setView('chat');
    setTimeout(() => {
      const field = inputRef.current;
      field?.focus();
      field?.setSelectionRange?.(prompt.length, prompt.length);
    }, 0);
  };
  const { setTaskDone, toggleStep, remindStep } = stepActions({ reminders, setReminders, setCompletedTasks, setUndergradTaskStatus });

  // Reminders inside the chat
  const { due } = splitReminders(reminders, now);
  const opened = openReminderId ? due.find(item => item.id === openReminderId) : null;
  // Never interrupt someone who is typing or waiting for an answer.
  const activeReminder = !busy && endState === 'idle' ? (opened || (!input.trim() ? due.find(item => !setAside.has(item.id)) : null)) : null;
  useEffect(() => { if (openReminderId) setView('chat'); }, [openReminderId]);
  const closeReminder = (id) => { setAside.add(id); setOpenReminderId?.(null); refresh(n => n + 1); };
  // Writing something else sets a reminder aside, so it never sits under newer
  // messages. It stays in the bell.
  const shownReminder = useRef(null);
  if (activeReminder) shownReminder.current = activeReminder.id;
  useEffect(() => {
    if (column && lastMessage?.role === 'user' && shownReminder.current) closeReminder(shownReminder.current);
    shownReminder.current = null;
  }, [visibleChat.length]);
  const finishReminder = (item) => {
    setReminders(list => completeReminder(list, item.id));
    setOpenReminderId?.(null);
    if (item.kind !== 'task' || !item.ref || item.ref.startsWith('date:')) return;
    const fromEngine = (undergrad?.tasks || []).some(task => task.id === item.ref);
    setTaskDone(fromEngine ? 'engine' : 'list', item.ref, true);
  };
  const answerReminder = (item) => {
    finishReminder(item);
    if (item.kind === 'story') return startAnswer(tracker.parts.find(part => `story:${part.key}` === item.ref)?.prompt || '');
    // Still the question on screen: just show it. Otherwise name it in the answer.
    if (latestAiText.includes(item.ref || item.title)) return startAnswer('');
    return startAnswer(`About “${item.ref || item.title}”: `);
  };

  // The improved journey shows the list as one card (SchoolListCard).
  const schoolCard = () => (
    <SchoolListCard programs={normalizedPrograms} chosenSchools={chosenSchools} profile={profile} essays={essays} busy={busy}
      picks={picks} onPicks={setPicks} onPick={handleChoose} planner={planner} savePlanner={savePlanner} reminders={reminders} setReminders={setReminders}
      onSave={names => { if (!busy) confirmTargetSchools(names); }} onChange={setChosenSchools} onAsk={text => send(text)} onEssays={journey?.openEssays} essaysLocked={journey?.essaysLocked} />
  );
  const programList = () => (
    <div className="pa-list">
      {normalizedPrograms.map(program => {
        const pickIndex = isConfirmed ? -1 : picks.indexOf(program.name);
        const chosen = isConfirmed ? chosenSchools.includes(program.name) : pickIndex >= 0;
        return (
          <ProgramCard key={program.name} program={program} pickIndex={pickIndex} showRank={!isConfirmed} chosen={chosen} pending={justMarked === program.name} onChoose={handleChoose} />
        );
      })}
      {!isConfirmed && (
        <button type="button" className="pa-big" onClick={confirmPicks} disabled={!picks.length || busy}>
          {picks.length ? `Confirm ${picks.length} target${picks.length === 1 ? '' : 's'}` : 'Choose schools to confirm'}
        </button>
      )}
    </div>
  );

  const renderQuestion = (parsed, text) => {
    const { lead, question, after } = splitQuestion(parsed ? parsed.mainText : text);
    const failed = failedTurn && failedTurn.message === text;
    const number = parsed ? null : numberQuestion(question);
    const aboutThem = !!question && !!profile?.category && !failed && !parsed?.options.some(option => ACTION_OPTION.test(option));
    const existing = question ? findReminder(reminders, 'question', question) : null;
    const short = parsed?.options.length > 3 && parsed.options.every(option => option.length <= 14);
    return (
      <>
        {resumedQuestion && question && <p className="pa-say">{`Welcome back${firstName ? `, ${firstName}` : ''}. This is where you stopped.`}</p>}
        {lead && <div className={`pa-say ${question ? '' : 'solo'}`} dir="auto">{renderFormattedText(lead)}</div>}
        {question && <h2 dir="auto">{question}</h2>}
        {after && <div className="pa-say" dir="auto">{renderFormattedText(after)}</div>}
        {failed && <button type="button" className="pa-big" onClick={retryLastTurn}><Icon name="retry" />Try again</button>}
        {parsed && (
          <div className={`pa-opts ${short ? 'short' : ''}`}>
            {parsed.options.map((opt) => (
              <button type="button" key={opt} onClick={() => handleInlineOption(opt)} disabled={busy}>{!short && <Icon name="go" />}<span dir="auto">{opt}</span></button>
            ))}
          </div>
        )}
        {number && <NumberAnswer key={question} spec={number} question={question} onAnswer={reply} />}
        {reminderStep === 'choose' && (
          <div className="pa-card">
            <span>When should I ask you again?</span>
            <div className="pa-when">
              {reminderChoices(now, { student: isUndergrad }).map(choice => (
                <button type="button" key={choice.label} onClick={() => { setReminders(list => addReminder(list, { title: question, kind: 'question', ref: question, dueAt: choice.dueAt })); setReminderStep(null); }}>{choice.label}</button>
              ))}
            </div>
          </div>
        )}
        {existing && existing.dueAt > now && <p className="pa-say">{`Reminder set: ${formatReminderTime(existing.dueAt, now)}. You can turn it off in the bell.`}</p>}
        {(aboutThem || (showEndForNow && parsed)) && (
          <div className="pa-row">
            {aboutThem && !parsed?.options.some(option => UNSURE_OPTION.test(option)) && <button type="button" className="pa-quiet" onClick={() => send('I’m not sure yet.')}>Not sure yet</button>}
            {aboutThem && !existing && reminderStep !== 'choose' && <button type="button" className="pa-quiet" onClick={() => setReminderStep('choose')}>Remind me later</button>}
            {showEndForNow && parsed && <button type="button" className="pa-quiet" onClick={handleEndChat}>End for now</button>}
          </div>
        )}
      </>
    );
  };

  const renderMessage = (m, i) => {
    const inFocus = i >= start;
    const parsed = m.role === 'ai' ? parseOptions(m.text) : null;
    const milestone = milestones.find(ms => ms.anchor === i + 1);
    const showPrograms = showProgramList && (programsAnchor === i + 1 || /list again|review and select schools/i.test(String(m.text || '')));
    // Above the message once the portfolio is confirmed (the list is the
    // answer), below it while choosing so the instruction leads.
    const programsBlock = showPrograms ? (
      programList()
    ) : null;
    return (
      <React.Fragment key={i}>
        {isConfirmed && programsBlock}
        {m.role === 'user' ? <div className="pa-you" dir="auto">{openingLine(m)}</div>
          : inFocus && i === lastIndex ? renderQuestion(parsed, m.text)
            : <div className="pa-say" dir="auto">{renderFormattedText(parsed ? parsed.mainText : m.text)}</div>}
        {milestone && <p className="pa-mile">{milestone.text}</p>}
        {!isConfirmed && programsBlock}
        {markNotes.filter(n => n.anchor === i + 1).map(note => <p key={note.id} className="pa-say">{note.text}</p>)}
      </React.Fragment>
    );
  };

  const listInFocus = showProgramList && visibleChat.slice(start).some((m, offset) => programsAnchor === start + offset + 1 || /list again|review and select schools/i.test(String(m.text || '')));
  // Suggestions only fill the gap when the advisor has not asked anything.
  const latestAsks = isOpenQuestion(lastMessage);
  const showChips = chips.length > 0 && !latestAsks && !failedTurn && !showNarrativeCTA && !showProgramRecovery && lastMessage?.role === 'ai' && endState === 'idle';

  const narrativeModal = (
    <>
      {showNarrativeModal && !isUndergrad && (
        <NarrativeModal onClose={() => setShowNarrativeModal(false)} onChoose={handleNarrativeChoose} />
      )}
    </>
  );

  if (column) {
    return (
      <>
        <AdvisorColumn
          view={{ visibleChat, lastIndex, milestones, markNotes, activeReminder, showNarrativeCTA, showProgramRecovery, showChips, chips, busy, input, cvText, failedTurn, reminderStep, showEndForNow, isUndergrad, category: profile?.category, firstName, resumedQuestion, reminders, now, hasPrograms, isConfirmed, programCount: normalizedPrograms.length, listKey: normalizedPrograms.map(program => program.name).join('|'), latestAiText, hint, savedAnswers, history, payment, result: journey ? journey.renderResult() : result, firstVisit, waiting: isOpenQuestion(lastMessage) && (!scores || isIntakeQuestion(lastMessage.text)), journey }}
          on={{ hint: onHint, option: handleInlineOption, reply, send, retry: retryLastTurn, setInput, setReminderStep, setReminders, endChat: handleEndChat, cv: () => setShowCvModal(true), narrative: () => setShowNarrativeModal(true), schools: () => setCandTab('schools'), finishReminder, answerReminder, closeReminder, moveReminder: id => { setReminders(list => moveReminder(list, id, tomorrowMorning())); setOpenReminderId?.(null); } }}
          parts={{ NumberAnswer, ToolStatusLine, programList, schoolCard, openingLine, isAction: option => ACTION_OPTION.test(option), isUnsure: option => UNSURE_OPTION.test(option) }}
          bodyRef={bodyRef}
          inputRef={inputRef}
        />
        {journey?.progressOpen && (
          <>
            <div className="pj-scrim" onClick={journey.closeProgress} />
            <aside className="pj-drawer pa-root" aria-label="Your progress">
              <header><h2>Progress</h2><button type="button" className="pj-link" onClick={journey.closeProgress} autoFocus>Close</button></header>
              {journey.goal && (
                <section className="pj-now" aria-label="Where you are">
                  <b>{journey.goal.title}</b><span>{journey.goal.now}</span>
                  {journey.goal.action && <button type="button" className="pj-btn" onClick={() => { journey.closeProgress(); journey.take(journey.goal.action); }}>{journey.goal.action.title}</button>}
                </section>
              )}
              <div className="pa-track"><AdvisorTracker stepsTitle="Other to-dos" tracker={tracker} name={firstName} reminders={reminders} now={now} onAsk={prompt => { journey.closeProgress(); startAnswer(prompt); }} onToggle={toggleStep} onRemind={remindStep} /></div>
            </aside>
          </>
        )}
        {narrativeModal}
      </>
    );
  }

  return (
    <>
      <div className="pa-root">
        <div className="pa-tabs" role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'chat'} onClick={() => setView('chat')}>Chat</button>
          <button type="button" aria-pressed={view === 'tracker'} onClick={() => setView('tracker')}>Tracker</button>
        </div>
        <div className="pa-grid" data-view={view}>
          <section className="pa-sheet" aria-label="Chat with your AI advisor">
            <div className="pa-who">
              <span className="pa-orb" aria-hidden="true" />
              <span>AI advisor</span>
              {isUndergrad && visibleChat.length > 1 && (
                <button type="button" className="pa-quiet" onClick={handleEndSession} disabled={busy || endState !== 'idle'}>{endState !== 'idle' ? 'Wrapping up…' : 'Finish and sign out'}</button>
              )}
            </div>
            <div className="pa-body" ref={bodyRef}>
              {start > 0 && !activeReminder && (
                <button type="button" className="pa-hist" aria-expanded={showHistory} onClick={() => setShowHistory(value => !value)}>{showHistory ? 'Hide earlier messages' : `Earlier messages (${start})`}</button>
              )}
              {showHistory && start > 0 && !activeReminder && <div className="pa-old">{visibleChat.slice(0, start).map((m, i) => renderMessage(m, i))}</div>}
              {activeReminder ? (
                <div className="pa-focus" key={activeReminder.id} ref={focusRef} tabIndex={-1}>
                  <div className="pa-rem">
                    <p><Icon name="bell" />Reminder, due now</p>
                    <b dir="auto">{activeReminder.title}</b>
                  </div>
                  <div className="pa-opts">
                    {activeReminder.kind === 'task'
                      ? <button type="button" onClick={() => finishReminder(activeReminder)}><Icon name="ok" />Done</button>
                      : <button type="button" onClick={() => answerReminder(activeReminder)}><Icon name="pen" />Answer now</button>}
                    {activeReminder.kind !== 'question' && <button type="button" onClick={() => { closeReminder(activeReminder.id); send(`Help me with this step: ${activeReminder.title}. Give me one small thing I can do first.`); }}><Icon name="go" />Help me start</button>}
                    <button type="button" onClick={() => { setReminders(list => moveReminder(list, activeReminder.id, tomorrowMorning())); setOpenReminderId?.(null); }}><Icon name="bell" />Remind me tomorrow</button>
                  </div>
                  <div className="pa-row"><button type="button" className="pa-quiet" onClick={() => closeReminder(activeReminder.id)}>Back to our chat</button></div>
                </div>
              ) : (
                <div className="pa-focus" key={`${lastIndex}-${lastMessage?.role}`} ref={focusRef} tabIndex={-1}>
                  {visibleChat.slice(start).map((m, offset) => renderMessage(m, start + offset))}
                  {showNarrativeCTA && (
                    <div className="pa-card">
                      <b>Next: build your narrative strategy</b>
                      <button type="button" className="pa-big" onClick={() => setShowNarrativeModal(true)}>Start</button>
                    </div>
                  )}
                  {showProgramRecovery && (
                    <div className="pa-card">
                      <b>The list has not been generated yet.</b>
                      <button type="button" className="pa-big" disabled={busy}
                        onClick={() => send(isUndergrad
                          ? 'Generate my complete undergraduate university list now. I cannot see any schools in chat or University List.'
                          : 'Generate my complete school list now. I cannot see any schools in Chat or Analysis.')}>
                        Generate my school list
                      </button>
                    </div>
                  )}
                  {hasPrograms && !isConfirmed && !listInFocus && !busy && (showList
                    ? programList()
                    : <div className="pa-row"><button type="button" className="pa-quiet" onClick={() => setShowList(true)}>{`Choose from your school list (${normalizedPrograms.length})`}</button></div>)}
                  <ToolStatusLine busy={busy} message={visibleChat.filter(m => m.role === 'user').slice(-1)[0]?.text} />
                  {showChips && <div className="pa-pills">{chips.map(c => <button type="button" key={c.label} onClick={() => (c.upload ? setShowCvModal(true) : send(c.msg))}>{c.label}</button>)}</div>}
                </div>
              )}
            </div>
            <form className="pa-f" onSubmit={event => { event.preventDefault(); if (input.trim() && !busy) reply(input); }}>
              {cvText
                ? <span role="img" aria-label="CV received" title="CV received"><Icon name="ok" /></span>
                : <button type="button" onClick={() => setShowCvModal(true)} title="Upload CV" aria-label="Upload CV"><Icon name="clip" /></button>}
              <input ref={inputRef} value={input} onChange={event => setInput(event.target.value)} disabled={busy} dir="auto" autoComplete="off" placeholder="Or say it your way" aria-label="Answer in your own words" />
              <button type="submit" disabled={busy || !input.trim()} aria-label="Send message"><Icon name="send" /></button>
            </form>
            <p className="pa-saved">Saved to your account. Your Pathway team can read this chat.</p>
          </section>
          <div className="pa-track" role="region" aria-label="Your progress" tabIndex={0}>
            <AdvisorTracker tracker={tracker} name={firstName} reminders={reminders} now={now} onAsk={startAnswer} onToggle={toggleStep} onRemind={remindStep} />
          </div>
        </div>
        <p className="pa-vh" aria-live="polite">{busy ? '' : activeReminder ? `Reminder due: ${activeReminder.title}` : parseOptions(latestAiText)?.mainText || latestAiText}</p>
      </div>

      {/* Outside the sized container so it can cover the whole window. */}
      {narrativeModal}
    </>
  );
}
