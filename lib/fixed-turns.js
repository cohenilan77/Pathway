// Turns the app answers itself, in the browser and on the server alike.
import { GRADUATE_DEGREE_OTHER_PROMPT, GRADUATE_DEGREE_PROMPT, isGraduateDegreeQuestion, needsGraduateDegree, resolveGraduateDegreeChoice } from './candidate-stage-flow.js';
import { EXPLORE_REQUEST, PICK_QUESTION, WORK_ASK, WORK_ASK_AGAIN, careerReply, ideaChips, intakeField, intakeText, isSchoolListRequest, pickQuestion } from './candidate-facts.js';
import { degreeSwitch, switchedReply } from './degrees.js';
import { noCvStep, onNoCvPath } from './first-visit.js';
import { nextStep } from './next-step.js';
import { correctionReply } from './story-correction.js';

export const REPLY_QUESTION = 'What did they say? → Interview | Offer | Waitlist | Rejected';

function schoolAnswer(answer, state, messages) {
  if (answer === 'interview') return 'Good news. Practise it next. → I\u2019d like to do my mock interview';
  if (answer === 'offer') return 'Congratulations. Check the date you must reply by, then compare your offers.';
  if (answer === 'waitlist') return 'If the school allows it, send one short update.';
  if (answer !== 'rejected') return null;
  const next = nextStep({ ...state, chat: messages });
  return `That is one school. ${next && next.id !== 'waiting' ? `Next: ${next.title.replace(/\.$/, '')}.` : 'Tell me when another school replies.'}`;
}

// { reply, patch?, statePatch? }, or null when the message goes to the advisor.
// `patch` is profile fields; `statePatch` is everything to save on the server.
export function fixedReply(value, history = [], state = {}, { corrections = false } = {}) {
  const message = String(value || '').trim();
  const profile = state.profile;
  if (!message || !profile?.category) return null;
  const messages = history.at(-1)?.role === 'user' && history.at(-1)?.text === value ? history.slice(0, -1) : history;
  const asked = String([...messages].reverse().find(item => item?.role === 'ai' || item?.role === 'assistant')?.text || '');
  const answered = (reply, patch) => ({ reply, ...(patch && Object.keys(patch).length ? { patch, statePatch: { profile: { ...profile, ...patch } } } : { statePatch: {} }) });
  const bare = message.replace(/[.!]+$/, '').toLowerCase();

  if (corrections) {
    const corrected = correctionReply(message, messages, state);
    if (corrected) return { ...corrected, patch: corrected.statePatch.profile };
  }
  if (bare === 'a school replied') return answered(REPLY_QUESTION);
  if (asked === REPLY_QUESTION) {
    const reply = schoolAnswer(bare, state, messages);
    if (reply) return answered(reply);
  }
  if (profile.category === 'Undergraduate') return null;

  if (asked === WORK_ASK || asked === WORK_ASK_AGAIN) {
    if (message.includes('?') || isSchoolListRequest(message, asked) || degreeSwitch(message)) return null;
    if (message.split(/\s+/).length < 4) return answered(WORK_ASK_AGAIN);
    return answered('Thank you. I saved that.', { workSummary: message, ...(profile.achievementsImpact ? {} : { achievementsImpact: message }) });
  }

  if (profile.category === 'Personal Development') {
    // A tapped idea is the pick.
    const tapped = !profile.careerDirection && !asked.includes(PICK_QUESTION) && messages.some(item => item?.text === EXPLORE_REQUEST)
      && ideaChips(asked).find(idea => idea.toLowerCase() === bare);
    const career = tapped ? careerReply(PICK_QUESTION, tapped) : careerReply(asked, message);
    if (career) return answered(career.reply === PICK_QUESTION ? pickQuestion(messages) : career.reply, career.patch);
    return null;
  }

  const change = degreeSwitch(message);
  if (change) {
    const next = { ...profile, ...change };
    if (onNoCvPath({ profile, scores: state.scores, cvText: state.cvText }) && intakeField(asked)) {
      const step = noCvStep(message, messages, profile);
      return step.reply ? answered(step.reply, step.patch) : null;
    }
    const again = intakeField(asked) && !Object.keys(state.scores || {}).length ? ` ${intakeText(intakeField(asked), next)}` : '';
    // A list made for the other degree is kept, and marked as out of date.
    return answered(`${switchedReply(change)}${again}`, { ...change, ...(state.programs?.length ? { listOutdated: true } : {}) });
  }

  if (needsGraduateDegree(profile)) {
    // An older account with a list or chosen schools carries on as it was.
    const listAsked = !state.programs?.length && !state.chosenSchools?.length && !profile.programType
      && !!(profile.degree || !state.scores) && isSchoolListRequest(message, asked);
    if (isGraduateDegreeQuestion(asked)) {
      const choice = resolveGraduateDegreeChoice(message);
      if (choice?.other) return answered(choice.prompt || GRADUATE_DEGREE_OTHER_PROMPT);
      if (choice) {
        // Someone already analysed is not asked for a CV again.
        const known = Object.keys(state.scores || {}).length || state.cvText;
        return known ? answered(switchedReply(choice), { category: choice.category, degree: choice.degree }) : null;
      }
      if (listAsked || !message.includes('?')) return answered(GRADUATE_DEGREE_PROMPT);
    }
    if (listAsked) return answered(GRADUATE_DEGREE_PROMPT);
  }
  return null;
}
