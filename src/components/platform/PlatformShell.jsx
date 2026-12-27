/*
 * The platform shell: the advisor on the left, the work on the right. It shows
 * the existing screens and handlers in a new frame. CandidatePortal keeps the
 * overlays and the rules about plans.
 */
import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Advisor from '../candidate/Advisor.jsx';
import Chat from '../candidate/Chat.jsx';
import CandidateBell from '../candidate/CandidateBell.jsx';
import ErrorBoundary from '../shared/ErrorBoundary.jsx';
import PlanScreen from './PlanScreen.jsx';
import SchoolsScreen from './SchoolsScreen.jsx';
import ProfileScreen from './ProfileScreen.jsx';
import EssaysScreen from './EssaysScreen.jsx';
import { LockIcon } from './icons.jsx';
import ScreenHint from './ScreenHint.jsx';
import { acceptNote, essayNotes, undoNote, withDone } from '../../../lib/essay-notes.js';
import { answeredBySaved, essayHint, noteHint, profileHint, schoolsHint } from '../../../lib/platform-hints.js';
import { shortNames, visibleSchools } from '../../../lib/platform-view.js';
import { LANGUAGES } from '../../constants.js';
import { planName, planRequiredMessage } from '../../../lib/plan-catalog.js';
import './platform.css';

const FONTS = 'https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700&family=Literata:opsz,wght@7..72,400;7..72,500&display=swap';
const ADVISOR_KEYS = new Set(['advisor', 'studentProfile', 'chat']);
const ESSAY_DOCS = new Set(['editor', 'insights']);

function useFonts() {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONTS}"]`)) return;
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONTS });
    document.head.appendChild(link);
  }, []);
}

// A short cross-fade between screens, where the browser can and motion is wanted.
function transition(update) {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
  const change = document.startViewTransition(() => flushSync(update));
  // A skipped animation (a hidden tab) is not an error; the screen still changes.
  change.ready.catch(() => {});
  return undefined;
}

function AccountMenu({ items, name, initials, plan, language, setLanguage }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const down = event => { if (!box.current?.contains(event.target)) setOpen(false); };
    const key = event => { if (event.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className="pp-account" ref={box}>
      <button ref={button} type="button" className="pp-avatar" aria-label="Account menu" aria-expanded={open} aria-controls="pp-menu" onClick={() => setOpen(value => !value)}>{initials}</button>
      {open && (
        <div id="pp-menu" className="pp-menu">
          <p><b>{name}</b><span>{`${planName(plan)} plan`}</span></p>
          {items.map(item => (
            <button type="button" key={item.label} className={item.end ? 'pp-sep' : ''} disabled={item.disabled} aria-current={item.current ? 'page' : undefined} onClick={() => { setOpen(false); item.run(); }}>
              <span>{item.label}</span>
              {item.needs && <small><LockIcon />{`${planName(item.needs)} plan`}</small>}
              {item.badge > 0 && <b className="pp-badge" aria-label={`${item.badge} unread`}>{item.badge}</b>}
            </button>
          ))}
          <label><span>Chat language</span>
            <select value={language} onChange={event => setLanguage(event.target.value)}>
              {LANGUAGES.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

export default function PlatformShell(props) {
  const {
    screens, candTab, setCandTab, docTab, setDocTab, chosenSchools, setInput, selectEssaySchool, setShowCvModal,
    isPlanLocked, currentPlan, requiresOAuthDetails, showToast, name, initials, language, setLanguage,
    candidateAlerts, coachReminders, unreadReplies, openReminderId, setOpenReminderId, now, bellKey,
    onHelp, onSignOut, resetSession, sendIdleCheckin,
    send, programs, essays, profile, scores, cvText, planner, setChosenSchools, confirmTargetSchools, busy, sessionLoading,
    essayText, setEssayText, essaySchool, essayQuestion, essayReview, setEssayReview, setEssays, analyzeEssay,
  } = props;
  useFonts();
  const [who, setWho] = useState('advisor');
  const chatAllowed = !isPlanLocked('chat');

  // The advisor is a column, not a screen: the work side keeps what it showed.
  const lastWork = useRef('plan');
  const work = ADVISOR_KEYS.has(candTab) ? lastWork.current : candTab;
  lastWork.current = work;
  const onAdvisor = ADVISOR_KEYS.has(candTab);

  useEffect(() => {
    if (candTab === 'chat' && chatAllowed) setWho('strategist');
  }, [candTab, chatAllowed]);

  const upgrade = (needs, label) => {
    showToast(planRequiredMessage(needs, label));
    setCandTab('settings');
  };
  const go = (key, doc) => {
    if (requiresOAuthDetails && key !== 'settings') {
      setCandTab('settings');
      showToast('Please confirm your details before continuing.');
      return;
    }
    transition(() => {
      if (doc) setDocTab(doc);
      setCandTab(key);
    });
  };
  const talkTo = (kind) => {
    if (kind === 'strategist' && !chatAllowed) return upgrade('ai_strategy', 'Live Chat');
    setWho(kind);
    setCandTab('advisor');
    return undefined;
  };
  const ask = (prompt) => {
    setWho('advisor');
    setCandTab('advisor');
    setInput(prompt || '');
    setTimeout(() => {
      const field = document.getElementById('pp-input');
      field?.focus();
      field?.setSelectionRange?.(field.value.length, field.value.length);
    }, 0);
  };
  const openEssay = (school) => {
    selectEssaySchool(school);
    go('documents', 'editor');
  };

  const rebuild = () => {
    setWho('advisor');
    setCandTab('advisor');
    send('Build me a new school list');
  };

  const essaysTab = work === 'documents' && ESSAY_DOCS.has(docTab);

  // The note open on the draft. It closes with the draft or the review.
  const [noteIndex, setNoteIndex] = useState(null);
  useEffect(() => { setNoteIndex(null); }, [essaySchool, essayReview?.reviewedAt]);
  const notes = essayReview && (essayReview.school || '') === (essaySchool || '') ? essayNotes(essayReview, essayText) : [];
  const note = essaysTab && noteIndex != null ? notes[noteIndex] : null;
  const selectNote = (index) => {
    setNoteIndex(index);
    if (index != null) setWho('advisor');
  };
  // The one place a note changes the draft: the reviewed passage, on a click.
  const setDraft = (text) => {
    setEssayText(text);
    if (essaySchool) setEssays(prev => ({ ...prev, [essaySchool]: { question: essayQuestion, text } }));
  };

  const essayName = shortNames([...new Set([...(chosenSchools || []), essaySchool || ''])].filter(Boolean))[essaySchool] || 'Your draft';

  // One observation about the screen beside the advisor, from saved data.
  let hint = null;
  if (!sessionLoading && work === 'schools') hint = schoolsHint({ programs, chosenSchools, essays, profile, planner });
  else if (!sessionLoading && work === 'profile') hint = profileHint({ profile, scores, cvText, programs });
  else if (!sessionLoading && essaysTab && !isPlanLocked('documents')) hint = essayHint({ essaySchool, essayText, essayReview, chosenSchools, note });
  if (hint) hint = { label: essaysTab ? essayName : { schools: 'Schools', profile: 'Profile' }[work], ...hint };
  const runHint = (action) => {
    if (action.type === 'add-school') setChosenSchools([...(chosenSchools || []), action.name]);
    else if (action.type === 'confirm' && !busy) confirmTargetSchools([action.name]);
    else if (action.type === 'essay') openEssay(action.name);
    else if (action.type === 'gap') ask(`About my ${action.row.label.toLowerCase()}: `);
    else if (action.type === 'cv') setShowCvModal(true);
    else if (action.type === 'write') { setCandTab('documents'); setTimeout(() => document.getElementById('pp-essay')?.focus(), 0); }
    else if (action.type === 'review' && !busy) { setCandTab('documents'); analyzeEssay(); }
    else if (action.type === 'note-show') selectNote(action.index);
    else if (action.type === 'note-keep') { setEssayReview(review => withDone(review, action.index, { kind: 'kept' })); setNoteIndex(null); }
    else if (action.type === 'note-accept') {
      const result = acceptNote(essayText, notes[action.index]);
      if (!result) return;
      setDraft(result.text);
      setEssayReview(review => withDone(review, action.index, { kind: 'accepted', at: result.at }));
      setNoteIndex(action.index);
    } else if (action.type === 'note-undo') {
      const text = undoNote(essayText, notes[action.index]);
      if (text == null) { showToast('That passage has been edited since, so it is left as it is.'); return; }
      setDraft(text);
      setEssayReview(review => withDone(review, action.index, null));
    }
  };
  const savedAnswers = text => answeredBySaved(text, { profile, programs, chosenSchools });

  const tabs = [
    { key: 'plan', label: 'Plan', current: work === 'plan', run: () => go('plan') },
    { key: 'schools', label: 'Schools', current: work === 'schools', count: visibleSchools({ programs, chosen: chosenSchools, profile }).chosen.length, run: () => go('schools') },
    { key: 'essays', label: 'Essays', current: essaysTab, run: () => go('documents', 'editor') },
    { key: 'profile', label: 'Profile', current: work === 'profile', run: () => go('profile') },
  ];

  // Everything that is not a tab. `lock` is the plan key the screen sits behind.
  const entry = (label, key, { doc, lock = key, needs = 'ai' } = {}) => {
    const locked = isPlanLocked(lock);
    return {
      label,
      needs: locked ? needs : null,
      current: work === key && (!doc || docTab === doc),
      run: () => (locked ? upgrade(needs, label) : go(key, doc)),
    };
  };
  const menu = [
    entry('Overview', 'dashboard'),
    entry('Analysis', 'analysis'),
    entry('CV', 'documents', { doc: 'documents' }),
    entry('Documents', 'documentDepository'),
    entry('Narrative', 'documents', { doc: 'narrative' }),
    entry('Practice', 'documents', { doc: 'interview' }),
    entry('Scholarships', 'scholarships', { lock: 'workspace' }),
    entry('Community', 'community'),
    { ...entry('Live Chat', 'chat', { needs: 'ai_strategy' }), run: () => talkTo('strategist'), badge: unreadReplies, current: false },
    { label: 'Plans', run: () => go('settings'), end: true },
    entry('Settings', 'settings'),
    { label: 'Help', run: onHelp },
    { label: 'New session', run: resetSession, disabled: requiresOAuthDetails, end: true },
    { label: 'Sign out', run: onSignOut },
  ];

  const essaysLocked = work === 'documents' && isPlanLocked('documents');
  let screen;
  if (work === 'plan') screen = <PlanScreen {...props} onAsk={ask} />;
  else if (work === 'schools') screen = <SchoolsScreen {...props} onAskAdvisor={() => ask('')} onOpenEssay={openEssay} onRebuild={rebuild} />;
  else if (work === 'profile') {
    screen = <ProfileScreen {...props} onAdd={row => ask(`About my ${row.label.toLowerCase()}: `)} onAddCv={() => setShowCvModal(true)} onSettings={() => go('settings')} />;
  } else if (essaysLocked) {
    screen = (
      <>
        <div className="pp-head"><div><h1>Essays</h1></div></div>
        <div className="pp-empty">
          <p><LockIcon /> Essays, your CV and practice open with the AI plan.</p>
          <div className="pp-row"><button type="button" className="pp-btn pp-primary" onClick={() => go('settings')}>See plans</button></div>
        </div>
      </>
    );
  } else if (essaysTab) {
    screen = (
      <EssaysScreen
        {...props}
        noteIndex={noteIndex}
        onSelectNote={selectNote}
        noteCard={note ? { label: essayName, ...noteHint(note) } : null}
        onNoteAction={runHint}
        onDocuments={() => go('documentDepository')}
      />
    );
  } else screen = <div className="pp-old">{screens(work)}</div>;

  return (
    <div className={`pp${onAdvisor ? ' pp-asking' : ''}`}>
      <header className="pp-top">
        <b className="pp-brand">Pathway</b>
        <nav aria-label="Main">
          {tabs.map(tab => (
            <button type="button" key={tab.key} aria-current={tab.current && !onAdvisor ? 'page' : undefined} data-current={tab.current || undefined} onClick={tab.run}>
              <span>{tab.label}{tab.count > 0 && <small>{tab.count}</small>}</span>
            </button>
          ))}
          <button type="button" className="pp-phone" aria-current={onAdvisor ? 'page' : undefined} onClick={() => setCandTab('advisor')}>
            <span>Advisor</span>
          </button>
        </nav>
        <div className="pp-top-end">
          <CandidateBell
            alerts={candidateAlerts}
            storageKey={bellKey}
            reminders={props.reminders}
            setReminders={props.setReminders}
            coachReminders={coachReminders}
            onAcknowledge={props.acknowledgeReminder}
            onOpenReminder={(id) => { setOpenReminderId(id); setWho('advisor'); setCandTab('advisor'); }}
            now={now}
          />
          <AccountMenu items={menu} name={name} initials={initials} plan={currentPlan} language={language} setLanguage={setLanguage} />
        </div>
      </header>

      <aside className="pp-aside" aria-label="Advisor">
        {chatAllowed && (
          <div className="pp-switch" role="group" aria-label="Who you are talking to">
            <button type="button" aria-pressed={who === 'advisor'} onClick={() => setWho('advisor')}>Advisor</button>
            <button type="button" aria-pressed={who === 'strategist'} onClick={() => setWho('strategist')}>
              Strategist{unreadReplies > 0 && <b className="pp-badge" aria-label={`${unreadReplies} unread`}>{unreadReplies}</b>}
            </button>
          </div>
        )}
        <ErrorBoundary resetKey={who}>
          {/* Stays mounted so the thread, choices and drafts survive the switch. */}
          <div className="pp-pane" hidden={who !== 'advisor'}>
            <Advisor {...props} column hint={hint} onHint={runHint} savedAnswers={savedAnswers} sendIdleCheckin={work === 'plan' && who === 'advisor' ? sendIdleCheckin : undefined} openReminderId={openReminderId} setOpenReminderId={setOpenReminderId} />
          </div>
          {who === 'strategist' && chatAllowed && <Chat {...props} column />}
        </ErrorBoundary>
      </aside>

      <main className="pp-main" id="pp-main">
        {/* On a phone the advisor is a tab away, so its line is shown here too. */}
        {hint && !note && <div className="pp-phone-hint"><ScreenHint hint={hint} onAction={runHint} /></div>}
        <ErrorBoundary resetKey={work}>{screen}</ErrorBoundary>
      </main>
    </div>
  );
}
