/*
 * The platform shell: the advisor on the left, the work on the right. It shows
 * the existing screens and handlers in a new frame. CandidatePortal keeps the
 * overlays and the rules about plans.
 */
import { followChoice } from '../../../lib/planner.js';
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
import AnalysisCard from '../candidate/AnalysisCard.jsx';
import PaymentCard from './PaymentCard.jsx';
import { analysisSummary } from '../../../lib/analysis-summary.js';
import { inFirstVisit } from '../../../lib/first-visit.js';
import { nextStep, requestLine } from '../../../lib/next-step.js';
import { PLAN_UPGRADE_MESSAGE, getPlan } from '../../../lib/plan-catalog.js';
import { runStep } from '../../lib/runStep.js';
import { acceptNote, essayNotes, undoNote, withDone } from '../../../lib/essay-notes.js';
import { answeredBySaved, essayHint, noteHint, planHint, profileHint, schoolsHint, withoutAnswered } from '../../../lib/platform-hints.js';
import { DAYS, buildPlan, dayKey, dayName, suggestMove, taskKey } from '../../../lib/plan.js';
import { completeReminder, moveReminder } from '../../../lib/reminders.js';
import { stepActions } from '../../lib/stepActions.js';
import { shortNames, visibleSchools } from '../../../lib/platform-view.js';
import { LANGUAGES } from '../../constants.js';
import { planName, planRequiredMessage } from '../../../lib/plan-catalog.js';
import './platform.css';
import './skin.css';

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
    savePlanner, setReminders,
    chat, insights, tasks, completedTasks, setProfile, setShowContactModal, planRequest, strategist, startStory, buildingList,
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

  // A school list asked for is built on the Schools screen. With no list at the
  // end, the advisor has something to say, so the candidate is taken back to it.
  const wasBuilding = useRef(false);
  useEffect(() => {
    if (buildingList) {
      wasBuilding.current = true;
      setCandTab('schools');
    } else if (wasBuilding.current) {
      wasBuilding.current = false;
      if (candTab === 'schools' || candTab === 'advisor') setCandTab(programs?.length ? 'schools' : 'advisor');
    }
  }, [buildingList]);

  const essaysTab = work === 'documents' && ESSAY_DOCS.has(docTab);

  // The note open on the draft. It closes with the draft or the review.
  const [noteIndex, setNoteIndex] = useState(null);
  useEffect(() => { setNoteIndex(null); }, [essaySchool, essayReview?.reviewedAt]);
  const notes = essayReview && (essayReview.school || '') === (essaySchool || '') ? essayNotes(essayReview, essayText, [props.cvText, props.narrativeText, essays,
    (props.chat || []).filter(message => message?.role === 'user').map(message => message.text)]) : [];
  const noteAt = index => notes.find(item => item.index === index);
  const note = (essaysTab && noteIndex != null && noteAt(noteIndex)) || null;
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

  // The one next step, the result of the analysis and the first visit.
  const step = sessionLoading ? null : nextStep({ ...props, plan: currentPlan });
  const takeStep = () => {
    if (step?.tab === 'advisor') { ask(''); return; }
    if (step?.tab === 'documents') { go('documents', step.doc); return; }
    setWho('advisor');
    runStep(step, { send, startStory, setCandTab, setDocTab, setShowCvModal, setShowContactModal });
  };
  const alone = !sessionLoading && inFirstVisit(props);
  const summary = analysisSummary({ scores, scoreDetails: insights?.scoreDetails, profile, cvText, chat, plan: currentPlan });
  const showSchools = () => (programs?.length ? go('schools') : (setWho('advisor'), setCandTab('advisor'), send('Recommend my portfolio')));
  const result = summary && !chosenSchools?.length ? <AnalysisCard summary={summary} onSchools={showSchools} /> : null;

  // A free candidate who has chosen schools sees what comes next and its price,
  // where the plan message would be. "Not now" holds until it is said again.
  const paywall = [...(chat || [])].reverse().find(message => message.role === 'ai')?.text?.includes(PLAN_UPGRADE_MESSAGE);
  const payment = !sessionLoading && currentPlan === 'free' && chosenSchools?.length && paywall
    ? profile?.paymentDismissed === chat.length
      ? <p className="pp-note">Your work is saved.</p>
      : (
        <PaymentCard
          schools={chosenSchools} mba={String(profile?.degree || '').toUpperCase() === 'MBA'} request={planRequest}
          onRequest={() => setShowContactModal('ai')} onCompare={() => go('settings')}
          onLater={() => setProfile(prev => ({ ...(prev || {}), paymentDismissed: chat.length }))}
        />
      )
    : null;

  // While the plan is being offered, the advisor adds nothing beside it.
  const offering = !!payment && profile?.paymentDismissed !== chat.length;

  // Older screens and dialogs take the shell's look while it is on screen.
  useEffect(() => {
    document.documentElement.classList.add('pp-skinned');
    return () => document.documentElement.classList.remove('pp-skinned');
  }, []);

  // Each screen change opens at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById('pp-main')?.scrollTo(0, 0);
    document.querySelector('.pp-old > *')?.scrollTo?.(0, 0);
  }, [work, docTab, onAdvisor, alone]);

  // The plan, and every change to it, with the way back.
  const plan = work === 'plan' && !sessionLoading ? buildPlan({ ...props, now, step, essayWork: !isPlanLocked('documents') }) : null;
  const [history, setHistory] = useState([]);
  const [planProblem, setPlanProblem] = useState('');
  const remember = entry => setHistory(items => [...items.slice(-19), entry]);
  const savePlan = async (changes) => {
    setPlanProblem('');
    try { await savePlanner(changes); }
    catch (error) { setPlanProblem(error.message || 'That change is not saved yet.'); }
  };
  const changeTask = (task, change) => {
    const key = taskKey(task.id);
    const previous = planner?.[key] ?? null;
    remember({ changes: { [key]: previous } });
    savePlan({ [key]: { ...(previous || {}), ...change } });
  };
  const moveTask = (task, start) => {
    const to = Math.max(0, Math.min(start, DAYS - task.days));
    if (to === task.start) return;
    if (task.kind !== 'reminder') { changeTask(task, { start: dayKey(to, now) }); return; }
    // A reminder moves to the same time on the new day.
    const { id, dueAt } = task.reminder;
    const time = new Date(dueAt);
    const [year, month, day] = dayKey(to, now).split('-').map(Number);
    remember({ reminder: task.reminder });
    setReminders(items => moveReminder(items, id, new Date(year, month - 1, day, time.getHours(), time.getMinutes()).getTime()));
  };
  const finishTask = (task) => {
    if (task.steps) {
      // Every saved task behind this one is ticked with it.
      const changed = task.steps.filter(item => item.done === task.done);
      changed.forEach(item => stepActions(props).toggleStep({ ...item, done: task.done }));
      remember({ steps: changed.map(item => ({ ...item, done: !task.done })) });
    } else if (task.reminder) {
      remember({ reminder: task.reminder });
      setReminders(items => completeReminder(items, task.reminder.id));
    } else changeTask(task, { done: !task.done });
  };
  const undoPlan = () => {
    const last = history.at(-1);
    if (!last) return;
    setHistory(items => items.slice(0, -1));
    if (last.changes) savePlan(last.changes);
    else if (last.steps) last.steps.forEach(item => stepActions(props).toggleStep(item));
    else setReminders(items => (items.some(item => item.id === last.reminder.id) ? items.map(item => (item.id === last.reminder.id ? last.reminder : item)) : [...items, last.reminder]));
  };

  // One observation about the screen beside the advisor, from saved data.
  let hint = null;
  if (plan) {
    const move = suggestMove(plan);
    const offered = step?.id === 'list' && result;
    hint = planHint({ plan, move, step: offered ? null : step, dayName: day => dayName(day, now, { weekday: 'short', day: 'numeric', month: 'short' }) });
  } else if (!sessionLoading && work === 'schools') hint = schoolsHint({ programs, chosenSchools, essays, profile, planner });
  else if (!sessionLoading && work === 'profile') hint = profileHint({ profile, scores, cvText, programs });
  else if (!sessionLoading && essaysTab && !isPlanLocked('documents')) hint = essayHint({ essaySchool, essayText, essayReview, chosenSchools, note });
  if (offering && !note) hint = null;
  if (hint) hint = { label: essaysTab ? essayName : { plan: 'Plan', schools: 'Schools', profile: 'Profile' }[work], ...hint };
  const follow = next => setReminders(items => followChoice(items, planner, chosenSchools, next));
  const runHint = (action) => {
    if (action.type === 'next') takeStep();
    else if (action.type === 'add-school') { follow([...(chosenSchools || []), action.name]); setChosenSchools([...(chosenSchools || []), action.name]); }
    else if (action.type === 'confirm' && !busy) { follow([action.name]); confirmTargetSchools([action.name]); }
    else if (action.type === 'essay') openEssay(action.name);
    else if (action.type === 'gap') ask(`About my ${action.row.label.toLowerCase()}: `);
    else if (action.type === 'cv') setShowCvModal(true);
    else if (action.type === 'move') moveTask(action.task, action.start);
    else if (action.type === 'date') { setCandTab('plan'); setTimeout(() => [...document.querySelectorAll('[data-adddate]')].find(item => item.dataset.adddate === action.name && item.offsetParent)?.click(), 0); }
    else if (action.type === 'write') { setCandTab('documents'); setTimeout(() => document.getElementById('pp-essay')?.focus(), 0); }
    else if (action.type === 'review' && !busy) { setCandTab('documents'); analyzeEssay(); }
    else if (action.type === 'note-show') selectNote(action.index);
    else if (action.type === 'note-keep') { setEssayReview(review => withDone(review, action.index, { kind: 'kept' })); setNoteIndex(null); }
    else if (action.type === 'note-accept') {
      const result = acceptNote(essayText, noteAt(action.index));
      if (!result) return;
      setDraft(result.text);
      setEssayReview(review => withDone(review, action.index, { kind: 'accepted', at: result.at }));
      setNoteIndex(action.index);
    } else if (action.type === 'note-undo') {
      const text = undoNote(essayText, noteAt(action.index));
      if (text == null) { showToast('That passage has been edited since, so it is left as it is.'); return; }
      setDraft(text);
      setEssayReview(review => withDone(review, action.index, null));
    }
  };
  const savedAnswers = text => answeredBySaved(text, { profile, programs, chosenSchools });
  const pastText = text => {
    // A saved message from before the plan was on is not repeated to a paid candidate.
    // Read here without its button, so the sentence alone is matched.
    const said = currentPlan === 'free' ? text : String(text || '').replace(PLAN_UPGRADE_MESSAGE, '').replace(PLAN_UPGRADE_MESSAGE.split(' → ')[0], '').trim();
    return withoutAnswered(said, { profile, programs, chosenSchools });
  };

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
  if (work === 'plan') {
    screen = (
      <PlanScreen {...props} step={step} onStep={takeStep} essaysLocked={isPlanLocked('documents')} plan={plan} onMove={moveTask} onTask={changeTask} onDone={finishTask} onLimit={value => { remember({ changes: { limit: planner?.limit ?? null } }); savePlan({ limit: value }); }}
        intro={<>
          {result}
          {/* On a phone the advisor is a tab away, so the plan offer is here too. */}
          {offering && <div className="pp-phone-only">{payment}</div>}
        </>}
        onUndo={undoPlan} canUndo={history.length > 0} problem={planProblem} onOpenEssay={openEssay} onProfile={row => ask(`About my ${row.label.toLowerCase()}: `)} onSchools={() => go('schools')} onAsk={() => ask('')} />
    );
  }
  else if (work === 'schools') screen = <SchoolsScreen {...props} onAskAdvisor={() => ask('')} onOpenEssay={openEssay} onRebuild={rebuild} />;
  else if (work === 'profile') {
    screen = <ProfileScreen {...props} onAdd={row => ask(`About my ${row.label.toLowerCase()}: `)} onAddCv={() => setShowCvModal(true)} onSettings={() => go('settings')} intro={summary && <AnalysisCard summary={summary} />} />;
  } else if (essaysLocked) {
    // What the screen holds, with their own schools, before the plan is on.
    const ai = getPlan('ai');
    screen = (
      <>
        <div className="pp-head"><div><h1>Essays</h1><p><LockIcon /> Opens with the AI plan. This is what you will work on here.</p></div></div>
        {chosenSchools?.length > 0 && (
          <div className="pp-table-wrap">
            <table className="pp-table">
              <thead><tr><th>School</th><th>Your essay</th></tr></thead>
              <tbody>{chosenSchools.map(school => <tr key={school}><td data-label="School"><b>{school}</b></td><td data-label="Your essay">{essays?.[school]?.text ? 'Draft saved' : 'Not started'}</td></tr>)}</tbody>
            </table>
          </div>
        )}
        <figure className="pp-example">
          <figcaption><b>Example</b> Invented text, to show what a review looks like.</figcaption>
          <div>
            <p>In my second year at the bakery cooperative I took over the weekend rota. <mark>I improved the process a lot</mark> and the team was happier.</p>
            <p className="pp-example-note"><b>Advisor note</b>This says it got better, but not how. What changed, and how would a reader know? Add the detail only if it is true.</p>
          </div>
        </figure>
        <div className="pp-empty">
          <p><b>{`In the AI plan, ${ai.price} ${ai.priceSuffix}, ${ai.period}:`}</b></p>
          <ul>{ai.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
          {planRequest && <p role="status">{requestLine(planRequest)}</p>}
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
    <div className={`pp${onAdvisor || alone ? ' pp-asking' : ''}${alone ? ' pp-alone' : ''}`}>
      <header className="pp-top">
        <b className="pp-brand">Pathway</b>
        <nav aria-label="Main" hidden={alone}>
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
            <Advisor {...props} column hint={hint} onHint={runHint} savedAnswers={savedAnswers} history={pastText} payment={payment} result={result} firstVisit={alone} actions={{ Start: takeStep, 'See my progress': () => go('plan') }} sendIdleCheckin={work === 'plan' && who === 'advisor' ? sendIdleCheckin : undefined} openReminderId={openReminderId} setOpenReminderId={setOpenReminderId} />
          </div>
          {who === 'strategist' && chatAllowed && <Chat {...props} column strategist={strategist} />}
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
