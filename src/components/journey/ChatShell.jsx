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
import SchoolBubbles from './SchoolBubbles.jsx';
import SchoolPanel from './SchoolPanel.jsx';
import DashboardScreen from './DashboardScreen.jsx';
import { BUBBLES } from '../../lib/platformShell.js';
import { bubbleNames as shortBubbles, schoolBubbles } from '../../../lib/school-progress.js';
import { answerNote, essayNotes, withDone, isDecline } from '../../../lib/essay-notes.js';
import { shortNames } from '../../../lib/platform-view.js';
import { degreeInfo } from '../../../lib/degrees.js';
import ResultCard from './ResultCard.jsx';
import CareerCard, { PasteAd, followUpAt } from './CareerCards.jsx';
import { AssistWait } from './AssistWait.jsx';
import CvLines from './CvLines.jsx';
import { useAssist } from './useAssist.js';
import { JOBS, ROLES_START, STUDY_INSTEAD, TITLE_QUESTION, appKey, applications, linkedInSearch, noKey } from '../../../lib/career-path.js';
import { addReminder } from '../../../lib/reminders.js';
import { LockIcon } from '../platform/icons.jsx';
import { emptySearches } from '../../../lib/exclusions.js';
import { analysisSummary, isExploring } from '../../../lib/analysis-summary.js';
import { goalState } from '../../../lib/goal.js';
import { UNDERGRAD_LIST_REQUEST, planRank, requestLine, storyOpening, waitingRequest } from '../../../lib/next-step.js';
import { PLAN_UPGRADE_MESSAGE_UNDERGRAD } from '../../../lib/undergrad-free-tier.js';
import { undergradGradeNumber } from '../../../lib/undergrad-profile.js';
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
import { startStudentQuestions } from '../../../lib/undergrad/profile-questions.js';
import { usePageLanguage } from '../../i18n/usePageLanguage.js';
import './journey.css';
import './bubbles.css';
import './screens.css';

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
  const [workRows, setWorkRows] = useState(null); // null: open when the page is inside it
  const [menu, setMenu] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [progressOpen, setProgress] = useState(false);
  const [stepsOpen, setSteps] = useState(false);
  const [askPlan, setAskPlan] = useState(0);
  // The essay sheet, and where the chat was when it opened.
  const [sheet, setSheet] = useState(null);
  // The school open beside the chat.
  const [panel, setPanel] = useState(null);
  const onAdvisor = candTab === 'advisor' || candTab === 'studentProfile';
  const undergrad = profile?.category === 'Undergraduate';
  // Two or more years from applying: schools are ideas, without dates or essays.
  const early = undergrad && undergradGradeNumber(profile) !== null && undergradGradeNumber(profile) <= 10;

  // Escape closes what is on top, one thing at a time.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (!BUBBLES || drawer || menu || progressOpen || stepsOpen) { setDrawer(false); setMenu(false); setProgress(false); setSteps(false); if (!BUBBLES) setSheet(value => (value ? { ...value, closing: true } : value)); return; }
      // The bell and the date editor close themselves first.
      if (document.querySelector('.pa-bellbox [aria-expanded=true]')) return;
      const editor = event.target.closest?.('.pj-row-date .pp-date');
      if (editor) { editor.querySelector('[data-close]')?.click(); setTimeout(() => document.querySelector('.pj-row-date button')?.focus(), 0); return; }
      if (panel) { document.querySelector('.pj-bubbles button[aria-expanded=true]')?.focus(); setPanel(null); }
      setSheet(value => (value ? { ...value, closing: true } : value));
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [drawer, menu, progressOpen, stepsOpen, panel]);

  // Back or Forward shows the tab as it was, with nothing left open over it.
  useEffect(() => {
    const close = () => { setDrawer(false); setMenu(false); setSheet(null); setPanel(null); setProgress(false); };
    window.addEventListener('popstate', close);
    return () => window.removeEventListener('popstate', close);
  }, []);

  const goal = sessionLoading ? null : goalState({ ...props, plan: currentPlan });
  const focusInput = () => setTimeout(() => document.getElementById('pp-input')?.focus(), 0);
  const showList = () => document.querySelector('.pj-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const schools = () => (programs?.length ? showList() : send(undergrad ? UNDERGRAD_LIST_REQUEST : 'Recommend my portfolio'));

  // Jobs, applications, CV lines and school facts.
  const looking = isExploring(profile);
  const assist = useAssist({ token: authToken, sessionId: props.sessionId, profile, language, planner, savePlanner: props.savePlanner, refreshSession: props.refreshSession, chat, setChat, loading: sessionLoading, career: looking });
  const [pasting, setPasting] = useState(false);
  const keep = changes => props.savePlanner(changes).catch(problem => props.showToast(problem.message));
  const talk = (said, reply) => setChat(prev => [...prev, ...(said ? [{ role: 'user', channel: 'web', text: said }] : []), ...(reply ? [{ role: 'ai', channel: 'web', text: reply }] : [])]);
  const lastRole = planner?.[JOBS]?.role || [...(chat || [])].reverse().map(message => /^I am looking for open (.+) jobs\.$/.exec(message.text || '')?.[1]).find(Boolean) || '';
  const findJobs = (role) => { assist.clear(); talk(`Find open jobs: ${role}`, `I am looking for open ${role} jobs.`); };
  const careerOn = {
    find: findJobs,
    none: () => { assist.clear(); setPasting(false); talk('None of these', TITLE_QUESTION); focusInput(); },
    study: () => { assist.clear(); send(STUDY_INSTEAD); },
    hidden: key => !!planner?.[noKey(key)],
    no: key => keep({ [noKey(key)]: 1 }),
    paste: () => { assist.clear(); setPasting(true); },
    prepare: (job) => {
      const made = planner?.[appKey(job.key)];
      if (made) { assist.show('app', made.at); return; }
      talk(`Prepare my application: ${job.title}, ${job.company}`);
      assist.run('prepare', { key: job.key });
    },
    applied: app => keep({ [appKey(app.key)]: { ...app, applied: Date.now() } }),
    remind: (app, yes) => {
      if (yes) props.setReminders(items => addReminder(items, { title: `Follow up with ${app.company || 'the employer'}${app.title ? ` about ${app.title}` : ''}`, kind: 'task', ref: `job:${app.key}`, dueAt: followUpAt(Date.now()) }));
      keep({ [appKey(app.key)]: { ...app, remind: !!yes } });
    },
  };
  const careerActions = looking ? {
    'Search on LinkedIn': () => window.open(linkedInSearch(lastRole, profile?.careerPlace), '_blank', 'noopener'),
    'Try another role': () => { careerOn.none(); }, 'Paste a job ad': careerOn.paste,
    'Try again': () => (lastRole ? findJobs(lastRole) : careerOn.none()),
  } : {};
  const careerCard = (message) => { const card = looking ? assist.cardOf(message) : null; return card ? <CareerCard card={card} assist={assist} on={careerOn} /> : null; };
  const assistStatus = pasting
    ? <PasteAd busy={assist.work?.status === 'running'} onClose={() => setPasting(false)} onSend={(ad) => { setPasting(false); talk('Prepare my application from this job ad'); assist.run('prepare', { ad }); }} />
    : ['roles', 'jobs', 'prepare'].includes(assist.work?.action) && !(assist.work.action === 'jobs' && assist.work.status === 'nothing')
      ? <AssistWait work={assist.work} onRetry={assist.retry} onStop={assist.stop} onClose={assist.clear} onPlans={() => { assist.clear(); go('settings'); }}>
          {assist.work.action !== 'roles' && <button type="button" className="pj-link" onClick={careerOn.paste}>Paste a job ad</button>}
          {assist.work.action === 'jobs' && lastRole && <a className="pj-link" href={linkedInSearch(lastRole, profile?.careerPlace)} target="_blank" rel="noopener noreferrer">Search on LinkedIn</a>}
        </AssistWait> : null;

  // The one next action, done the way the rest of the product does it.
  const take = (step) => {
    setSteps(false);
    if (step.id === 'notes') { openEssays(step.school); return; }
    if (step.change) { changeSchools(); return; }
    if (step.id === 'storyCheck') { if (!onAdvisor) setCandTab('advisor'); setTimeout(() => document.querySelector('.pj-story')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); return; }
    // What happens in the chat is done there.
    const interview = step.doc === 'interview';
    if (!onAdvisor && (step.story || step.message || step.cv || step.ask || step.panel || interview || ['advisor', 'schools', 'plan'].includes(step.tab))) setCandTab('advisor');
    // A plan is only turned on from a card that shows its price.
    if (step.request) { openPlan(); return; }
    if (step.card) { if (!onAdvisor) setCandTab('advisor'); assist.show(...step.card); return; }
    if (step.ask === ROLES_START && lastAi?.trim() === ROLES_START) { assist.run('roles'); return; }
    if (step.ask) { setChat(prev => (prev.filter(message => message.role === 'ai').at(-1)?.text === step.ask ? prev : [...prev, { role: 'ai', channel: 'web', text: step.ask }])); focusInput(); return; }
    if (step.panel) { setSheet(null); if (BUBBLES) setPanel(step.panel); else showList(); return; }
    if (interview) {
      const school = step.school || chosenSchools?.find(name => !props.interviews?.[name]) || chosenSchools?.[0];
      send(school ? `I'd like to do my mock interview for ${school}.` : "I'd like to do my mock interview.");
      return;
    }
    if (step.story) { startStory(); focusInput(); return; }
    if (step.message) { send(step.message); return; }
    if (step.tab === 'schools') { showList(); return; }
    if (step.tab === 'advisor') { send('What do you still need from me?'); return; }
    if (step.doc === 'editor') { openEssays(step.school); return; }
    if (step.cv) { props.setShowCvModal?.(true); return; }
    if (step.tab === 'plan') { send(`Help me with this step: ${step.title}. Give me one small thing I can do first.`); return; }
    setCandTab(step.tab);
  };

  const lastAi = [...(chat || [])].reverse().find(message => message.role === 'ai')?.text;
  const openPlan = () => {
    // With no schools chosen the chat has no plan card, so the plans page opens.
    if (!(chosenSchools?.length || undergrad)) { go('settings'); return; }
    if (!onAdvisor) setCandTab('advisor');
    setProfile(prev => ({ ...(prev || {}), paymentDismissed: null }));
    setAskPlan(value => value + 1);
    setTimeout(() => document.querySelector('.pj-plan-card, .pp-plan-offer')?.scrollIntoView({ block: 'nearest' }), 60);
  };
  const locked = isPlanLocked('documents');
  const openEssays = (school) => {
    const log = document.querySelector('.pj .pp-log');
    if (school && !locked && school !== essaySchool) selectEssaySchool(school);
    // The essay opens beside the chat, so the chat is what stands next to it.
    if (BUBBLES) { setPanel(null); if (!onAdvisor) setCandTab('advisor'); }
    setSheet({ opener: document.activeElement, top: log?.scrollTop, atEnd: !!log && log.scrollHeight - log.scrollTop - log.clientHeight < 40 });
  };
  const closeEssays = () => setSheet(value => (value ? { ...value, closing: true } : value));
  // Back to the same place in the chat, with the focus where it was.
  useEffect(() => {
    if (!sheet?.closing) return;
    for (const node of document.querySelectorAll('.pj-main > [inert]')) node.removeAttribute('inert');
    const log = document.querySelector('.pj .pp-log');
    // Beside the chat it was in use all along, so it stays where it is.
    if (log && !BUBBLES) log.scrollTop = sheet.atEnd ? log.scrollHeight : sheet.top;
    if (sheet.opener !== document.body && sheet.opener?.isConnected) sheet.opener.focus({ preventScroll: true });
    else document.getElementById('pp-input')?.focus({ preventScroll: true });
    setSheet(null);
  }, [sheet?.closing]);
  // Nothing under the sheet can be reached while it is open.
  useEffect(() => {
    if (BUBBLES) return;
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
        <p><b>{`Feedback on your ${school ? `${shortNames([school])[school]} ` : ''}${degreeInfo(profile).doc === 'Essays' ? 'essay' : 'draft'}: ${count}`}</b></p>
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

  const summary = undergrad ? null : analysisSummary({ scores, scoreDetails: insights?.scoreDetails, profile, cvText, chat, plan: currentPlan });
  // While the list is being built, or has just failed, that card has the only button.
  const listBusy = (work && isSchoolListRequest(work.text || '')) || lastAi?.includes(PROGRAM_GENERATION_FAILURE_REPLY);
  const cvLines = BUBBLES && !undergrad && String(cvText || '').trim() ? <CvLines assist={assist} planner={planner} savePlanner={props.savePlanner} onPlans={() => { assist.clear(); openPlan(); }} /> : null;
  const renderResult = () => (summary && !chosenSchools?.length ? (
    <ResultCard summary={summary} cvText={cvText} lines={cvLines} notice={hasPack(language) ? null : profile?.notice}
      onSchools={programs?.length || listBusy || isExploring(profile) || emptySearches(chat, profile) ? null : schools}
      onHave={programs?.length || isExploring(profile) ? null : () => send('I have schools in mind')}
      onWrong={() => { setInput(correctionText(language)); focusInput(); }} />
  ) : null);

  // A free candidate who has chosen schools sees what comes next and its price,
  // and after asking, that the request is in.
  const planText = undergrad ? PLAN_UPGRADE_MESSAGE_UNDERGRAD : PLAN_UPGRADE_MESSAGE;
  const paywall = lastAi?.includes(planText);
  const offer = !sessionLoading && currentPlan === 'free' && (chosenSchools?.length || undergrad) && (paywall || planRequest || askPlan);
  const dates = schoolDates(planner);
  // Put off once, it stays put off until it is asked for again.
  const putOff = !planRequest && !paywall && profile?.paymentDismissed != null && profile.paymentDismissed !== chat.length;
  const payment = !offer || putOff ? null
    : !planRequest && profile?.paymentDismissed === chat.length
      ? <div className="pj-later"><p className="pp-note">Your work is saved.</p><button type="button" className="pj-link" onClick={openPlan}>See the AI plan</button></div>
      : <PlanRequest key={askPlan} startOpen={askPlan > 0} undergrad={undergrad} early={early} schools={chosenSchools || []} mba={String(profile?.degree || '').toUpperCase() === 'MBA'} request={planRequest}
          token={authToken} name={profile?.name || authUser?.name} email={authUser?.email || profile?.email} program={profile?.degree}
          missingDates={early ? 0 : (chosenSchools || []).filter(school => !dates[school]).length} onChoose={props.instantPlans ? props.choosePlan : undefined} onSent={setPlanRequest} onDates={addDates} onCompare={() => onNav('settings')}
          onLater={() => setProfile(prev => ({ ...(prev || {}), paymentDismissed: chat.length }))} />;

  // Once the story has been asked for, a button for it would only repeat the message.
  const cardShown = goal?.action?.id === 'notes' && [...(chat || [])].reverse().find(message => message.role === 'ai')?.sourceMessageId === `essay-${essayReviews?.[goal.action.school]?.askedAt}`;
  // While a story question is open there is nothing to start. The first task
  // after the plan begins has no question of its own, so it gets the button.
  const storyOpen = goal?.action?.story && !storyOpening(chat, profile) && !String(lastAi || '').includes(FIRST_TASK);


  const askQuestions = () => {
    stopWork();
    setWork(null);
    if (undergrad) {
      const { reply, patch } = startStudentQuestions(profile || {}, { programs, chosenSchools });
      setProfile(prev => ({ ...(prev || {}), ...patch, pendingWork: null }));
      setChat(prev => [...prev, { role: 'ai', channel: 'web', text: reply }]);
      return;
    }
    setProfile(prev => ({ ...(prev || {}), noCv: true, firstVisit: true, pendingWork: null }));
    setChat(prev => [...prev, { role: 'ai', channel: 'web', text: firstWorkQuestion(profile) }]);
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

  // Older pages and windows take the shared skin while this look is on screen.
  useEffect(() => {
    if (!BUBBLES) return undefined;
    document.documentElement.classList.add('pp-skinned', 'pp-bubbly');
    return () => document.documentElement.classList.remove('pp-skinned', 'pp-bubbly');
  }, []);

  // Work beside the chat.
  const bubbles = BUBBLES && !sessionLoading && !early ? schoolBubbles(chosenSchools, props) : [];
  const bubbleNames = shortBubbles(chosenSchools || []);
  const panelItem = panel && bubbles.find(item => item.school === panel);
  const openSchool = (school) => {
    setSheet(null);
    if (!onAdvisor) setCandTab('advisor');
    setPanel(value => (value === school && !sheet ? null : school));
  };
  const closePanel = () => { setPanel(null); focusInput(); };
  // On a phone the panel makes room for what was just asked for in the chat.
  const inChat = (then) => {
    if (window.matchMedia('(max-width:999px)').matches) setPanel(null);
    setTimeout(then, 140);
  };
  const changeSchools = () => { setPanel(null); onNav(undergrad ? 'universities' : 'advisor'); setTimeout(() => { document.querySelector('.pj-list [data-change]')?.click(); setTimeout(showList, 40); }, 240); };
  const docked = !!(BUBBLES && (sheet || panelItem));
  const essayItem = bubbles.find(item => item.school === (essaySchool || ''));
  const colour = (sheet ? essayItem : panelItem)?.colour || bubbles[0]?.colour || 'pink';
  // The chat gets narrower or shorter: its latest message stays in view.
  useEffect(() => {
    if (!BUBBLES) return undefined;
    const timer = setTimeout(() => { const log = document.querySelector('.pj .pp-log'); if (log) log.scrollTop = log.scrollHeight; }, 60);
    return () => clearTimeout(timer);
  }, [docked]);

  // A note answered in the chat. The question is the last message, so it is
  // still the one being answered after a reload.
  // Asking the advisor something first keeps it waiting; anything else ends it.
  const noteAt = (chat || []).findLastIndex(message => /^(?:note|essay)-/.test(message?.sourceMessageId || ''));
  const since = noteAt < 0 ? [] : chat.slice(noteAt + 1);
  const waits = since.at(-1)?.role !== 'user' && since.every(message => message.role !== 'user' || /[?？]\s*$/.test(message.text || ''));
  const asked = BUBBLES && !locked && noteAt >= 0 && waits && /^note-(\d+)-(\d+)-/.exec(chat[noteAt].sourceMessageId);
  const askedSchool = asked ? Object.keys(essayReviews || {}).find(name => String(essayReviews[name]?.askedAt || essayReviews[name]?.reviewedAt || 0) === asked[1]
    // A school taken off the list takes its question with it.
    && (!name || !chosenSchools?.length || chosenSchools.includes(name) || (sheet && name === essaySchool))) : undefined;
  // It stays tied to its own school, whichever essay is open now.
  const askedHere = askedSchool === (essaySchool || '');
  const askedText = askedHere ? essayText : essays?.[askedSchool]?.text || '';
  const askedNote = askedSchool === undefined ? null : essayNotes(essayReviews[askedSchool], askedText).find(note => note.index === Number(asked[2]) && !note.done);
  const noteReply = text => ({ role: 'ai', channel: 'web', text, sourceMessageId: `note-reply-${Date.now()}` });
  // Opened once the answer is in the saved drafts, never from an older copy.
  const [showEssay, setShowEssay] = useState(null);
  useEffect(() => {
    if (showEssay == null) return;
    setShowEssay(null);
    openEssays(showEssay);
  }, [showEssay]);
  const says = (text, extra) => setChat(prev => [...prev, { role: 'ai', channel: 'web', text, ...extra }]);
  const askNote = (note) => {
    const review = essayReviews?.[essaySchool || ''];
    const about = String(note.ask || '').trim();
    const said = String(note.issue || note.suggestion || '').trim();
    const question = /\?$/.test(about) ? about : 'What would you say there? Tell me like you would tell a friend.';
    says(`${said}${/[.!?]$/.test(said) || !said ? '' : '.'} ${question}`.trim(), { sourceMessageId: `note-${review?.askedAt || review?.reviewedAt || 0}-${note.index}-${Date.now()}` });
    focusInput();
  };
  // Their own words, unchanged. A question back to the advisor is not an answer.
  const takeAnswer = (text) => {
    if (!askedNote || /[?？]\s*$/.test(text)) return false;
    const said = { role: 'user', channel: 'web', text: String(text).trim(), at: Date.now(), sourceMessageId: `note-said-${Date.now()}` };
    if (isDecline(text)) {
      setChat(prev => [...prev, said, noteReply('Okay. Your essay stays as it is.')]);
      setInput('');
      return true;
    }
    const result = answerNote(askedText, askedNote, text);
    if (!result) return false;
    if (askedHere) props.setEssayText(result.text);
    if (askedSchool) props.setEssays(prev => ({ ...prev, [askedSchool]: { ...(prev[askedSchool] || {}), ...(askedHere ? { question: props.essayQuestion } : {}), text: result.text } }));
    props.setEssayReviews(prev => ({ ...prev, [askedSchool]: withDone(prev[askedSchool], askedNote.index, { kind: 'answered', at: result.at, text: result.added, after: result.after }) }));
    setChat(prev => [...prev, said, noteReply('It is in your essay, in your words. Read it once in place and change anything you like.')]);
    setInput('');
    if (!sheet || !askedHere) setShowEssay(askedSchool);
    return true;
  };
  // While a note waits for its answer, that is the next thing to do.
  const nextAction = storyOpen || cardShown || askedNote ? null : goal?.action;
  const composeNote = askedNote ? (
    <p className="pj-into" role="status" data-colour={bubbles.find(item => item.school === askedSchool)?.colour}><span>{askedSchool ? `Your next message goes into your ${bubbleNames[askedSchool] || askedSchool} essay.` : 'Your next message goes into your essay.'}</span><button type="button" onClick={() => setChat(prev => [...prev, noteReply('Okay. Your essay stays as it is.')])}>Cancel</button></p>
  ) : null;

  // "My tests" under a question opens that page. False where the plan has none.
  const page = (option) => {
    if (option === 'My schools' && isPlanLocked('universities')) { schools(); return true; }
    const key = { 'My activities': 'activities', 'My tests': 'testing', 'My schools': 'universities', 'My essays': 'essays' }[option];
    if (!BUBBLES || !undergrad || !key || isPlanLocked(key)) return false;
    if (key === 'essays') openEssays(); else onNav(key);
    return true;
  };
  const journey = {
    composeNote, takeAnswer, careerCard, assistStatus, assistKey: `${pasting}${assist.work?.action || ''}${assist.work?.status || ''}`,
    // An application already sent leaves nothing to do on its card.
    cardOpen: (message) => { const card = looking ? assist.cardOf(message) : null; return !!card && (!card.data.applied || card.data.remind === undefined); },
    storyCard,
    hasResult: !!summary || (undergrad && !!programs?.length), planText, schoolsHere: isPlanLocked('universities'), page, open: key => onNav(key), saveStatus: props.saveStatus, fileName: props.cvFile?.name, loading: sessionLoading, work, goal, nextAction, take, renderResult, askQuestions, attach: attachCv, stop: stopWork, retry: retryWork, restart: restartWork,
    progressOpen, closeProgress: () => setProgress(false), signIn: onSignOut, contact: () => setShowContactModal(true), openEssays, essaysLocked: locked, essayCard, essayStatus,
  };

  const savedAnswers = text => answeredBySaved(text, { profile, programs, chosenSchools });
  // Earlier questions stay, so each answer in the chat still has its question.
  const pastText = text => (currentPlan === 'free' ? text : String(text || '').replace(planText, '').replace(PLAN_UPGRADE_MESSAGE, '').replace(PLAN_UPGRADE_MESSAGE.split(' → ')[0], '').trim());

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
    return () => document.querySelector('.pj-progress-open, .pjb .pj-burger')?.focus();
  }, [progressOpen]);

  const go = (key, called) => { setDrawer(false); setMenu(false); setSheet(null); setPanel(null); onNav(key, called); };
  const workLocked = isPlanLocked('workspace');
  const exploring = isExploring(profile);
  const icon = key => navItems.find(item => item.key === key)?.icon;
  const line = d => <svg viewBox="0 0 24 24" aria-hidden="true" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d={d} /></svg>;
  // The menu in the student's words. Schools and essays open beside the chat.
  const progressItem = { key: 'progress', label: 'My progress', icon: line('M5 20v-6M12 20V5M19 20v-9'), run: () => { go('advisor'); setProgress(true); } };
  const essaysItem = { key: 'essays', label: 'Essays', icon: line('M4 20l1-4L16 5l3 3L8 19zM14 7l3 3'), lock: workLocked, run: () => { setDrawer(false); openEssays(); } };
  const capIcon = line('M3 9.5 12 5l9 4.5-9 4.5zM7 12v4.5c3 2 7 2 10 0V12');
  const dashboardItem = { key: 'dashboard', label: 'Dashboard', icon: icon('dashboard') };
  const menuItems = !BUBBLES ? navItems : undergrad ? [
    dashboardItem,
    { key: 'studentProfile', label: 'Advisor', icon: icon('studentProfile') || icon('advisor') },
    { key: 'ugRoadmap', label: 'My plan', icon: line('M5 6h2M5 12h2M5 18h2M11 6h8M11 12h8M11 18h8'), on: ['calendar', 'activities', 'testing'] },
    { key: 'universities', label: 'My schools', icon: capIcon, ...(isPlanLocked('universities') ? { lock: false, run: () => { go('studentProfile'); setTimeout(schools, 60); } } : {}), on: ['workspace', 'analysis', 'universityList', 'applications', 'scholarships'] },
    ...(early ? [] : [essaysItem]),
    { key: 'documentDepository', label: 'Files', icon: line('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'), on: ['documents'] },
    ...navItems.filter(item => ['community', 'chat'].includes(item.key)),
  ] : [
    dashboardItem,
    { key: 'advisor', label: 'Advisor', icon: icon('advisor') },
    ...(chosenSchools?.length ? [{ key: 'schools', label: 'My schools', icon: capIcon, run: () => { setDrawer(false); setSheet(null); if (!onAdvisor) setCandTab('advisor'); setPanel(bubbles[0]?.school); } }] : []),
    ...(exploring || !profile?.category ? [] : [essaysItem]),
    { key: 'analysis', label: 'My story', icon: line('M6 4h9l4 4v12H6zM9 12h7M9 16h5'), lock: workLocked, on: ['analysis', 'story', 'documents', 'scholarships'], run: () => (savedStory(props) && !workLocked ? go('story') : go('workspace', 'My story')) },
    { key: 'documentDepository', label: 'Files', icon: line('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'), lock: workLocked },
    ...(profile?.category ? [progressItem] : []),
    ...navItems.filter(item => ['community', 'chat'].includes(item.key)),
  ];
  const isCurrent = item => candTab === item.key || (['advisor', 'studentProfile'].includes(item.key) && onAdvisor) || (item.key === 'workspace' && ['analysis', 'story', 'documents', 'documentDepository', 'scholarships'].includes(candTab)) || !!item.on?.includes(candTab);
  // A few main rows; the student's own work sits under Workspace. Settings is
  // in the account menu.
  const isMain = item => ['dashboard', 'advisor', 'studentProfile', 'community', 'chat'].includes(item.key);
  const workItems = BUBBLES ? menuItems.filter(item => !isMain(item)) : [];
  const workCurrent = workItems.some(isCurrent);
  const workOpen = workRows ?? workCurrent;
  const requested = !!waitingRequest(planRequest, currentPlan);
  const waiting = waitingRequest(planRequest, currentPlan);
  // What was asked for reads as asked for, not as still to be bought.
  const lockName = key => (waiting && planRank(waiting.plan) >= planRank(key === 'chat' ? 'ai_strategy' : 'ai') ? 'Requested' : key === 'chat' ? 'AI + Strategy' : 'AI plan');

  const isFirst = key => ['dashboard', 'advisor', 'studentProfile'].includes(key);
  const menuRow = (item) => {
    const current = isCurrent(item);
    const locked = item.lock ?? (!item.run && isPlanLocked(item.key));
    return (
      <li key={item.key}>
        <button type="button" aria-current={current ? 'page' : undefined} data-locked={locked || undefined} onClick={item.run || (() => go(item.key, BUBBLES ? item.label : undefined))}>
          {item.icon}
          <span>{item.label}</span>
          {item.key === 'chat' && props.unreadReplies > 0 && <em aria-label={`${props.unreadReplies} unread`}>{props.unreadReplies}</em>}
          {locked && <small><LockIcon />{lockName(item.key)}</small>}
        </button>
      </li>
    );
  };

  return (
    <div className={BUBBLES ? 'pj pjb' : 'pj'} data-drawer={drawer || undefined} data-colour={BUBBLES ? colour : undefined} data-docked={docked || undefined}>
      <div className="pj-scrim pj-menu-scrim" onClick={() => setDrawer(false)} />
      <nav className="pj-side" aria-label="Main menu" id="pj-side">
        <Logo />
        <ul>
          {!BUBBLES ? menuItems.map(menuRow) : <>
            {menuItems.filter(item => isMain(item) && isFirst(item.key)).map(menuRow)}
            <li>
              <button type="button" className="pj-group" aria-expanded={workOpen} aria-controls="pj-work" data-current={(workCurrent && !workOpen) || undefined} onClick={() => setWorkRows(!workOpen)}>
                {line('M4 5h16v14H4zM4 10h16M9 5v5')}
                <span>Workspace</span>
                <svg className="pj-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
              </button>
              <ul id="pj-work" hidden={!workOpen}>{workItems.map(menuRow)}</ul>
            </li>
            {menuItems.filter(item => isMain(item) && !isFirst(item.key)).map(menuRow)}
          </>}
        </ul>
        <div className="pj-plan">
          <b>{`${planName(currentPlan)} plan`}{requested && <span>Request sent</span>}</b>
          {currentPlan !== 'ai_strategy' && <button type="button" className="pj-link" onClick={() => go('settings')}>See plans</button>}
        </div>
      </nav>

      <div className="pj-main">
        <header className="pj-top">
          <button type="button" className="pj-burger" aria-label="Menu" aria-expanded={drawer} aria-controls="pj-side" onClick={() => { setWorkRows(null); setDrawer(true); }}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
          <h1>{onAdvisor && BUBBLES ? <span translate="no">Pathway</span> : onAdvisor ? <><span className="pj-desk">{greeting}</span><span className="pj-phone">Advisor</span></> : (BUBBLES && menuItems.find(isCurrent)?.label) || title}</h1>
          {BUBBLES && <SchoolBubbles items={bubbles} names={bubbleNames} open={sheet ? essaySchool : panelItem?.school} onOpen={openSchool} />}
          {!BUBBLES && onAdvisor && profile?.category && <button type="button" className="pj-btn pj-progress-open" onClick={() => setProgress(true)}>Progress</button>}
          <CandidateBell
            alerts={[
              // The bell names the same next step as the goal line.
              ...(requested ? [{ id: `plan-request-${planRequest.createdAt}`, title: 'Plan request sent', message: requestLine(planRequest) }] : []),
              ...(goal?.action && profile?.category ? [{ id: `next-step-${goal.action.id}`, title: 'Your next step', message: `${goal.action.title}. Step ${goal.current} of ${goal.steps.length}.` }] : []),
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
            {goal && !(BUBBLES && bubbles.length) && (
              <div className="pj-goal">
                <button type="button" aria-expanded={stepsOpen} onClick={() => setSteps(value => !value)}>
                  <b>{goal.title}</b><span>{goal.now}</span>
                  <i aria-hidden="true">{goal.steps.map(({ label }, index) => <u key={label} data-done={index + 1 < goal.current || undefined} data-current={index + 1 === goal.current || undefined} />)}</i>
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
                actions={{ 'Upload my CV': () => document.querySelector('.pj input[type=file]')?.click(), ...careerActions }} firstVisit={!!profile?.firstVisit && !scores} />
            </ErrorBoundary>
          </main>
        ) : <main className="pj-screen"><EssaySheetContext.Provider value={openEssays}><JourneyContext.Provider value={{ goal, take, colours: Object.fromEntries(bubbles.map(item => [item.school, item.colour])), names: bubbleNames }}>{BUBBLES && candTab === 'dashboard'
          ? <ErrorBoundary resetKey={candTab}><DashboardScreen goal={goal} take={take} onChat={() => go('advisor')} profile={profile} scores={scores} schools={bubbles} names={bubbleNames} onSchool={openSchool} lines={cvLines} applications={looking ? applications(planner) : []} onApplication={app => { setCandTab('advisor'); assist.show('app', app.at); }} /></ErrorBoundary>
          : children}</JourneyContext.Provider></EssaySheetContext.Provider></main>}
        {panelItem && !sheet && (
          <SchoolPanel profile={profile} item={panelItem} name={bubbleNames[panelItem.school]} fileName={props.cvFile?.name} locked={locked} planner={planner} savePlanner={props.savePlanner}
            reminders={props.reminders} setReminders={props.setReminders} showToast={props.showToast} onClose={closePanel}
            onCv={() => document.querySelector('.pj input[type=file]')?.click()} onEssay={() => openEssays(panelItem.school)}
            onTest={() => { setPanel(null); onNav('testing'); }} onPlan={() => inChat(openPlan)} onStory={() => { if (storyMessage) inChat(() => document.querySelector('.pj-story')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); else { startStory(); inChat(focusInput); } }}
            onChange={changeSchools} assist={early ? null : assist} onQuestion={(school, question) => { openEssays(school); setTimeout(() => props.setEssayQuestion([question.text, question.words].filter(Boolean).join(' ')), 0); }} />
        )}
        {sheet && <EssaySheet {...props} dock={BUBBLES} colour={colour} dockName={bubbleNames[essaySchool] || essaySchool} dockDays={essayItem && !essayItem.sent && essayItem.days >= 0 ? essayItem.days : null}
          onAnswer={BUBBLES ? askNote : undefined} onBack={BUBBLES && essayItem ? () => { setSheet(null); setPanel(essaySchool); } : undefined} locked={locked} onClose={closeEssays} onPlan={() => { setSheet(null); openPlan(); }} />}
      </div>
    </div>
  );
}
