import { PLAN_UPGRADE_MESSAGE } from './plan-catalog.js';
import { justSwitchedOn } from './next-step.js';

function firstName(user, profile) {
  return String(profile?.name || user?.name || '').trim().split(/\s+/)[0] || 'there';
}

function hasList(value) {
  return Array.isArray(value) && value.length > 0;
}

// The last thing on screen is still an unanswered question. Bring the candidate
// back to that question instead of burying it under a general welcome.
export function hasPendingQuestion(chat) {
  const last = (Array.isArray(chat) ? chat : []).filter(message => message?.role === 'user' || message?.role === 'ai').at(-1);
  return last?.role === 'ai' && /\?|→/.test(last.text || '');
}

export function buildReturningCandidateMessage({ user, profile, scores, programs, chosenSchools, narrative, cvText, essays, interviews, chat, undergrad, step, plan } = {}) {
  // The advisor's first message for the new plan is the greeting.
  if (step && justSwitchedOn(profile, plan)) return null;
  // `step` comes from the platform shell, where a paywall is not a question.
  const paywall = !!step && String(chat?.at(-1)?.text || '').includes(PLAN_UPGRADE_MESSAGE);
  if (!paywall && hasPendingQuestion(chat)) return null;
  const name = firstName(user, profile);
  const category = profile?.category;

  // Undergraduate has its own coaching-tone welcome-back — never the grad
  // "generate your university list / program portfolio" pipeline prompts.
  if (category === 'Undergraduate') {
    const recap = undergrad?.lastSessionSummary?.text;
    if (recap) {
      const focus = String(undergrad?.nextStep || '').trim();
      const focusLine = focus
        ? `Today, let's ${focus.charAt(0).toLowerCase()}${focus.slice(1)}.`
        : `Want to pick up where we left off?`;
      return `Welcome back, ${name}! 👋 Last time: ${recap} ${focusLine} → Let's do it | Catch me up | Something changed`;
    }
    // No saved session summary yet. A brand-new student (no real chat history)
    // goes to onboarding; a returning one gets a warm, low-pressure opener
    // pointed at building their profile — not a school-list push.
    if ((chat?.length || 0) <= 2) return null;
    return `Welcome back, ${name}! 👋 Good to see you again — want to take one more step on your profile? → What should I focus on? | Continue building my profile`;
  }

  const returning = !!profile && ((chat?.length || 0) > 2 || !!scores || hasList(programs));
  if (!returning) return null;

  const welcome = `Welcome back, ${name}.`;

  // Nothing to start while a request waits for an answer.
  if (step?.id === 'requested') return `${welcome} ${step.title}. ${step.why} → See my progress`;
  if (step) return `${welcome} This week: ${step.title}. → Start | See my progress`;

  if (!scores) {
    return `${welcome} Your next step is completing your profile analysis. → Continue my profile | Upload my CV | Review what is missing`;
  }

  if (category === 'Personal Development') {
    if (!narrative) return `${welcome} Your next step is clarifying your development strategy. → Continue my strategy | Review my goals`;
    if (!cvText) return `${welcome} Your strategy is set; the next step is strengthening your CV. → Work on my CV | Review my strategy`;
    return `${welcome} Let’s continue with the highest priority action in your plan. → Show my next task | Review my progress`;
  }

  if (!hasList(programs)) {
    const label = category === 'Undergraduate' ? 'university list' : 'program portfolio';
    return `${welcome} Your next step is generating your ${label}. → Generate my school list | Review my profile`;
  }
  if (!hasList(chosenSchools)) {
    return `${welcome} Your list is ready; the next step is choosing your target schools. → Review my list | Choose target schools`;
  }
  if (!narrative) {
    return `${welcome} Your target schools are saved; next we’ll shape your Narrative and Strategy. → Continue my narrative | Review my targets`;
  }
  if (!cvText) {
    return `${welcome} Your strategy is underway; the next step is CV optimization. → Work on my CV | Review my strategy`;
  }
  if (!essays || Object.keys(essays).length === 0) {
    return `${welcome} Your CV stage is ready; the next step is essays. → Start my essays | Review my CV`;
  }
  if (!interviews || Object.keys(interviews).length === 0) {
    return `${welcome} Your essays are underway; the next step is interview preparation. → Practice an interview | Review my essays`;
  }
  return `${welcome} Let’s continue with your highest priority open action. → Show my next task | Review my progress`;
}
