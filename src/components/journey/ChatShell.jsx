/*
 * The menu and chat layout: the menu on the left, one centred chat, and the
 * other screens in the same frame. Presentation around the existing screens and
 * handlers; CandidatePortal keeps the rules about plans.
 */
import React, { useEffect, useState } from 'react';
import Advisor from '../candidate/Advisor.jsx';
import CandidateBell from '../candidate/CandidateBell.jsx';
import ErrorBoundary from '../shared/ErrorBoundary.jsx';
import PlanRequest from './PlanRequest.jsx';
import StoryCard from './StoryCard.jsx';
import { savedStory } from './StoryPage.jsx';
import { CONFIRM_STORY, changeStoryText, correctionText, isStoryMessage, storyFromText } from '../../../lib/story-card.js';
import EssaySheet from './EssaySheet.jsx';
import { EssaySheetContext, JourneyContext } from './shellContext.js';
import WorkCard from './WorkCard.jsx';
import { essayNotes } from '../../../lib/essay-notes.js';
import { shortNames } from '../../../lib/platform-view.js';
import ResultCard from './ResultCard.jsx';
import { LockIcon } from '../platform/icons.jsx';
import { emptySearches } from '../../../lib/exclusions.js';
import { analysisSummary, isExploring } from '../../../lib/analysis-summary.js';
import { GOAL_STEPS, goalState } from '../../../lib/goal.js';
import { planRank, requestLine, storyOpening, waitingRequest } from '../../../lib/next-step.js';
import { FIRST_TASK } from '../../../lib/story.js';
import { schoolDates } from '../../../lib/planner.js';
import { firstWorkQuestion } from '../../../lib/first-visit.js';
import { answeredBySaved } from '../../../lib/platform-hints.js';
import { PLAN_UPGRADE_MESSAGE, planName } from '../../../lib/plan-catalog.js';
import { LANGUAGES } from '../../constants.js';
import { isSchoolListRequest } from '../../../lib/candidate-facts.js';
import { PROGRAM_GENERATION_FAILURE_REPLY } from '../../../lib/program-validation.js';
import { getTrackConfig } from '../../trackConfig.js';
import { newSessionKeeps, newSessionText } from '../../lib/new-session.js';
import { hasPack } from '../../i18n/translate.js';
import { usePageLanguage } from '../../i18n/usePageLanguage.js';
import './journey.css';

const Logo = () => (
  <span className="pj-brand">
    <span className="pj-tile"><svg width="14" height="14" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2 9.5 6 2.5 10 9.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
    Pathway
  </span>
);

export default function ChatShell(props) {
  const { candTab, navItems, isPlanLocked, onNav, currentPlan, name, initials, greeting, title, children, onHelp, onSignOut,
    send, setInput, chat, setChat, profile, setProfile, scores, programs, chosenSchools, cvText, insights, sessionLoading, busy,
    work, setWork, attachCv, stopWork, retryWork, restartWork, essayWork, reviewInChat, stopReview, essayReviews, essays, essayText, essaySchool, selectEssaySchool, startStory, setShowContactModal, setCandTab, planRequest, setPlanRequest, authUser, authToken, planner, language, setLanguage, resetSession } = props;
  usePageLanguage(language);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [progressOpen, setProgress] = useState(false);
  const [stepsOpen, setSteps] = useState(false);
  const [askPlan, setAskPlan] = useState(0);
  // The essay sheet, and where the chat was when it opened.
  const [sheet, setSheet] = useState(null);
  const onAdvisor = candTab === 'advisor' || candTab === 'studentProfile';

  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') { setDrawer(false); setMenu(false); setProgress(false); setSteps(false); setSheet(value => (value ? { ...value, closing: true } : value)); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const goal = sessionLoading ? null : goalState({ ...props, plan: currentPlan });
  const focusInput = () => setTimeout(() => document.getElementById('pp-input')?.focus(), 0);
  const showList = () => document.querySelector('.pj-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const schools = () => (programs?.length ? showList() : send('Recommend my portfolio'));

  // The one next action, done the way the rest of the product does it.
  const take = (step) => {
    setSteps(false);
    if (step.id === 'notes') { openEssays(step.school); return; }
    if (step.id === 'storyCheck') { if (!onAdvisor) setCandTab('advisor'); setTimeout(() => document.querySelector('.pj-story')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); return; }
    // What happens in the chat is done there.
    if (!onAdvisor && (step.request || step.story || step.message || step.cv || ['advisor', 'schools', 'plan'].includes(step.tab))) setCandTab('advisor');
    // With no schools chosen there is no plan card in the chat to open.
    if (step.request === 'ai' && chosenSchools?.length) { openPlan(); return; }
    if (step.request) { setShowContactModal(step.request); return; }
    if (step.story) { startStory(); focusInput(); return; }
    if (step.message) { send(step.message); return; }
    if (step.tab === 'schools') { showList(); return; }
    if (step.tab === 'advisor') { send('What do you still need from me?'); return; }
    if (step.doc === 'editor') { openEssays(); return; }
    if (step.tab === 'plan') { send(`Help me with this step: ${step.title}. Give me one small thing I can do first.`); return; }
    setCandTab(step.tab);
  };

  const lastAi = [...(chat || [])].reverse().find(message => message.role === 'ai')?.text;
  const openPlan = () => {
    setProfile(prev => ({ ...(prev || {}), paymentDismissed: null }));
    setAskPlan(value => value + 1);
    setTimeout(() => document.querySelector('.pj-plan-card, .pp-plan-offer')?.scrollIntoView({ block: 'nearest' }), 60);
  };
  const locked = isPlanLocked('documents');
  const openEssays = (school) => {
    const log = document.querySelector('.pj .pp-log');
    if (school && !locked && school !== essaySchool) selectEssaySchool(school);
    setSheet({ opener: document.activeElement, top: log?.scrollTop, atEnd: !!log && log.scrollHeight - log.scrollTop - log.clientHeight < 40 });
  };
  const closeEssays = () => setSheet(value => (value ? { ...value, closing: true } : value));
  // Back to the same place in the chat, with the focus where it was.
  useEffect(() => {
    if (!sheet?.closing) return;
    for (const node of document.querySelectorAll('.pj-main > [inert]')) node.removeAttribute('inert');
    const log = document.querySelector('.pj .pp-log');
    if (log) log.scrollTop = sheet.atEnd ? log.scrollHeight : sheet.top;
    if (sheet.opener !== document.body && sheet.opener?.isConnected) sheet.opener.focus({ preventScroll: true });
    else document.getElementById('pp-input')?.focus({ preventScroll: true });
    setSheet(null);
  }, [sheet?.closing]);
  // Nothing under the sheet can be reached while it is open.
  useEffect(() => {
    for (const node of document.querySelectorAll('.pj-main > .pj-top, .pj-main > .pj-chat, .pj-main > .pj-screen')) node.toggleAttribute('inert', !!sheet);
  }, [!!sheet, candTab]);

  // What the feedback found, where it was announced in the chat.
  const essayCard = (message) => {
    const found = Object.entries(essayReviews || {}).find(([, review]) => `essay-${review?.askedAt}` === message.sourceMessageId);
    if (!found) return null;
    const [school, review] = found;
    const notes = essayNotes(review, school === (essaySchool || '') ? essayText : essays?.[school]?.text);
    const open = notes.filter(note => !note.done).length;
    const count = `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}${open && open < notes.length ? `, ${open} to look at` : ''}`;
    return (
      <section className="pj-essay-card" aria-label="Essay feedback">
        <p><b>{`Feedback on your ${school ? `${shortNames([school])[school]} ` : ''}essay: ${count}`}</b></p>
        {review.verdict && <p dir="auto">{review.verdict}</p>}
        <button type="button" className={`pj-btn${open && goal?.action?.school === school ? ' pj-primary' : ''}`} onClick={() => openEssays(school)}>
          {open && goal?.action?.school === school ? goal.action.title : 'Open draft'}
        </button>
      </section>
    );
  };
  const essayStatus = essayWork && !sheet
    ? <div className="pj-essay-wait"><WorkCard work={{ kind: 'essay', ...essayWork }} onRetry={reviewInChat} onRestart={() => reviewInChat({ again: true })} onStop={stopReview} onSignIn={onSignOut} onContact={() => setShowContactModal(true)} />
      <button type="button" className="pj-link" onClick={() => openEssays(essayWork.school)}>Open draft</button></div>
    : null;

  // The first date field still empty on the school card.
  const addDates = () => { showList(); document.querySelector('.pj-date button[data-adddate]')?.click(); };

  const summary = analysisSummary({ scores, scoreDetails: insights?.scoreDetails, profile, cvText, chat, plan: currentPlan });
  // While the list is being built, or has just failed, that card has the only button.
  const listBusy = (work && isSchoolListRequest(work.text || '')) || lastAi?.includes(PROGRAM_GENERATION_FAILURE_REPLY);
  const renderResult = () => (summary && !chosenSchools?.length ? (
    <ResultCard summary={summary} cvText={cvText} notice={hasPack(language) ? null : profile?.notice}
      onSchools={programs?.length || listBusy || isExploring(profile) || emptySearches(chat, profile) ? null : schools}
      onHave={programs?.length || isExploring(profile) ? null : () => send('I have schools in mind')}
      onWrong={() => { setInput(correctionText(language)); focusInput(); }} />
  ) : null);

  // A free candidate who has chosen schools sees what comes next and its price,
  // and after asking, that the request is in.
  const paywall = lastAi?.includes(PLAN_UPGRADE_MESSAGE);
  const offer = !sessionLoading && currentPlan === 'free' && chosenSchools?.length && (paywall || planRequest || askPlan);
  const dates = schoolDates(planner);
  const payment = !offer ? null
    : !planRequest && profile?.paymentDismissed === chat.length
      ? <div className="pj-later"><p className="pp-note">Your work is saved.</p><button type="button" className="pj-link" onClick={openPlan}>See the AI plan</button></div>
      : <PlanRequest key={askPlan} startOpen={askPlan > 0} schools={chosenSchools} mba={String(profile?.degree || '').toUpperCase() === 'MBA'} request={planRequest}
          token={authToken} name={profile?.name || authUser?.name} email={authUser?.email || profile?.email} program={profile?.degree}
          missingDates={chosenSchools.filter(school => !dates[school]).length} onChoose={props.instantPlans ? props.choosePlan : undefined} onSent={setPlanRequest} onDates={addDates} onCompare={() => onNav('settings')}
          onLater={() => setProfile(prev => ({ ...(prev || {}), paymentDismissed: chat.length }))} />;

  // Once the story has been asked for, a button for it would only repeat the message.
  const cardShown = goal?.action?.id === 'notes' && [...(chat || [])].reverse().find(message => message.role === 'ai')?.sourceMessageId === `essay-${essayReviews?.[goal.action.school]?.askedAt}`;
  // While a story question is open there is nothing to start. The first task
  // after the plan begins has no question of its own, so it gets the button.
  const storyOpen = goal?.action?.story && !storyOpening(chat, profile) && !String(lastAi || '').includes(FIRST_TASK);
  const nextAction = storyOpen || cardShown ? null : goal?.action;

  const askQuestions = () => {
    stopWork();
    setWork(null);
    setProfile(prev => ({ ...(prev || {}), noCv: true, firstVisit: true, pendingWork: null }));
    setChat(prev => [...prev, { role: 'ai', channel: 'web', text: firstWorkQuestion() }]);
  };

  // The story stands where it was last sent. Earlier versions are one line.
  const storyAt = (chat || []).reduce((found, message, index) => (message?.role === 'ai' && (isStoryMessage(message.text) || storyFromText(message.text)) ? index : found), -1);
  const storyMessage = storyAt < 0 ? null : chat[storyAt];
  const changeStory = () => { setInput(changeStoryText(language)); focusInput(); };
  const confirmStory = () => send(CONFIRM_STORY, { action: 'confirm_strategy' });
  const storyCard = (message) => {
    const written = storyFromText(message.text);
    if (!written && !isStoryMessage(message.text)) return null;
    if (message.text !== storyMessage?.text) return <p className="pj-story-old">An earlier version of your story.</p>;
    const saved = savedStory(props);
    const view = saved || (written && { ...written, confirmed: !!props.narrativeText });
    return view ? <StoryCard view={view} busy={busy} onConfirm={confirmStory} onChange={changeStory} /> : null;
  };

  const journey = {
    storyCard,
    hasResult: !!summary, saveStatus: props.saveStatus, fileName: props.cvFile?.name, loading: sessionLoading, work, goal, nextAction, take, renderResult, askQuestions, attach: attachCv, stop: stopWork, retry: retryWork, restart: restartWork,
    progressOpen, closeProgress: () => setProgress(false), signIn: onSignOut, contact: () => setShowContactModal(true), openEssays, essaysLocked: locked, essayCard, essayStatus,
  };

  const savedAnswers = text => answeredBySaved(text, { profile, programs, chosenSchools });
  // Earlier questions stay, so each answer in the chat still has its question.
  const pastText = text => (currentPlan === 'free' ? text : String(text || '').replace(PLAN_UPGRADE_MESSAGE, '').replace(PLAN_UPGRADE_MESSAGE.split(' → ')[0], '').trim());

  // The phone menu holds the focus while it is open and gives it back.
  useEffect(() => {
    if (!drawer) return undefined;
    const side = document.getElementById('pj-side');
    const main = document.querySelector('.pj-main');
    main.setAttribute('inert', '');
    const timer = setTimeout(() => side.querySelector('button')?.focus(), 60);
    const onKey = event => {
      if (event.key !== 'Tab') return;
      const items = [...side.querySelectorAll('button, a[href]')].filter(item => item.offsetParent && !item.disabled);
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge || !side.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? items.at(-1) : items[0])?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      main.removeAttribute('inert');
      document.querySelector('.pj-burger')?.focus();
    };
  }, [drawer]);
  // Closing the Progress panel returns to its button.
  useEffect(() => {
    if (!progressOpen) return undefined;
    return () => document.querySelector('.pj-progress-open')?.focus();
  }, [progressOpen]);

  const go = (key) => { setDrawer(false); setMenu(false); setSheet(null); onNav(key); };
  const requested = !!waitingRequest(planRequest, currentPlan);
  const waiting = waitingRequest(planRequest, currentPlan);
  // What was asked for reads as asked for, not as still to be bought.
  const lockName = key => (waiting && planRank(waiting.plan) >= planRank(key === 'chat' ? 'ai_strategy' : 'ai') ? 'Requested' : key === 'chat' ? 'AI + Strategy' : 'AI plan');

  return (
    <div className="pj" data-drawer={drawer || undefined}>
      <div className="pj-scrim pj-menu-scrim" onClick={() => setDrawer(false)} />
      <nav className="pj-side" aria-label="Main menu" id="pj-side">
        <Logo />
        <ul>
          {navItems.map(item => {
            const current = candTab === item.key || (item.key === 'advisor' && onAdvisor) || (item.key === 'workspace' && ['analysis', 'story', 'documents', 'documentDepository', 'scholarships'].includes(candTab));
            const locked = isPlanLocked(item.key);
            return (
              <li key={item.key}>
                <button type="button" aria-current={current ? 'page' : undefined} data-locked={locked || undefined} onClick={() => go(item.key)}>
                  {item.icon}
                  <span>{item.label}</span>
                  {item.key === 'chat' && props.unreadReplies > 0 && <em aria-label={`${props.unreadReplies} unread`}>{props.unreadReplies}</em>}
                  {locked && <small><LockIcon />{lockName(item.key)}</small>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="pj-plan">
          <b>{`${planName(currentPlan)} plan`}{requested && <span>Request sent</span>}</b>
          {currentPlan !== 'ai_strategy' && <button type="button" className="pj-link" onClick={() => go('settings')}>See plans</button>}
        </div>
      </nav>

      <div className="pj-main">
        <header className="pj-top">
          <button type="button" className="pj-burger" aria-label="Menu" aria-expanded={drawer} aria-controls="pj-side" onClick={() => setDrawer(true)}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
          <h1>{onAdvisor ? <><span className="pj-desk">{greeting}</span><span className="pj-phone">Advisor</span></> : title}</h1>
          {onAdvisor && profile?.category && <button type="button" className="pj-btn pj-progress-open" onClick={() => setProgress(true)}>Progress</button>}
          <CandidateBell
            alerts={[
              // The bell names the same next step as the goal line.
              ...(requested ? [{ id: `plan-request-${planRequest.createdAt}`, title: 'Plan request sent', message: requestLine(planRequest) }] : []),
              ...(goal?.action && profile?.category ? [{ id: `next-step-${goal.action.id}`, title: 'Your next step', message: `${goal.action.title}. Step ${goal.current} of ${GOAL_STEPS.length}.` }] : []),
              ...(props.candidateAlerts || []).filter(alert => !String(alert.id).startsWith('tasks-open-')),
            ]} storageKey={props.bellKey} reminders={props.reminders} setReminders={props.setReminders}
            coachReminders={props.coachReminders} onAcknowledge={props.acknowledgeReminder}
            onOpenReminder={(id) => { props.setOpenReminderId(id); onNav('advisor'); }} now={props.now}
          />
          <div className="pj-account">
            <button type="button" className="pj-avatar" aria-label="Account menu" aria-expanded={menu} onClick={() => { setMenu(value => !value); setConfirmNew(false); }}>{initials}</button>
            {menu && (
              <>
                <div className="pj-away" onClick={() => setMenu(false)} />
                <div className="pj-menu">
                  <p><b translate="no">{name}</b><span>{`${planName(currentPlan)} plan`}</span></p>
                  <button type="button" onClick={() => go('settings')}>Settings and billing</button>
                  <button type="button" onClick={() => { setMenu(false); onHelp(); }}>Help</button>
                  <label>Language<select translate="no" value={language} onChange={event => setLanguage(event.target.value)}>{LANGUAGES.map(item => <option key={item}>{item}</option>)}</select></label>
                  {confirmNew
                    ? <div className="pj-confirm"><span>{newSessionText(newSessionKeeps({ plan: currentPlan, scores: props.scores, trackKey: getTrackConfig(profile || {}).key }))}</span><div className="pj-row"><button type="button" className="pj-btn pj-primary" onClick={() => { setMenu(false); resetSession({ confirmed: true }); }}>Start new</button><button type="button" className="pj-link" onClick={() => setConfirmNew(false)}>Cancel</button></div></div>
                    : <button type="button" onClick={() => setConfirmNew(true)}>New session</button>}
                  <button type="button" onClick={() => { setMenu(false); onSignOut(); }}>Sign out</button>
                </div>
              </>
            )}
          </div>
        </header>

        {onAdvisor ? (
          <main className="pj-chat">
            {sessionLoading && <div className="pj-goal pj-goal-wait" aria-hidden="true" />}
            {goal && (
              <div className="pj-goal">
                <button type="button" aria-expanded={stepsOpen} onClick={() => setSteps(value => !value)}>
                  <b>{goal.title}</b><span>{goal.now}</span>
                  <i aria-hidden="true">{GOAL_STEPS.map((label, index) => <u key={label} data-done={index + 1 < goal.current || undefined} data-current={index + 1 === goal.current || undefined} />)}</i>
                </button>
                {stepsOpen && (
                  <ol>
                    {goal.steps.map(step => <li key={step.label} data-done={step.done || undefined} aria-current={step.current ? 'step' : undefined}><span>{step.label}</span><small>{step.done ? 'Done' : step.current ? 'Now' : 'Next'}</small></li>)}
                  </ol>
                )}
              </div>
            )}
            <ErrorBoundary resetKey={candTab}>
              <Advisor {...props} column journey={journey} payment={payment} savedAnswers={savedAnswers} history={pastText}
                actions={{ 'Upload my CV': () => document.querySelector('.pj input[type=file]')?.click() }} firstVisit={!!profile?.firstVisit && !scores} />
            </ErrorBoundary>
          </main>
        ) : <main className="pj-screen"><EssaySheetContext.Provider value={openEssays}><JourneyContext.Provider value={{ goal, take }}>{children}</JourneyContext.Provider></EssaySheetContext.Provider></main>}
        {sheet && <EssaySheet {...props} locked={locked} onClose={closeEssays} onPlan={() => { setSheet(null); if (!onAdvisor) setCandTab('advisor'); openPlan(); }} />}
      </div>
    </div>
  );
}
