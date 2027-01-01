// Turns the app answers itself, in the browser and on the server alike.
import { GRADUATE_DEGREE_OTHER_PROMPT, GRADUATE_DEGREE_PROMPT, isGraduateDegreeQuestion, needsGraduateDegree, resolveGraduateDegreeChoice } from './candidate-stage-flow.js';
import { EXPLORE_REQUEST, PICK_QUESTION, WORK_ASK, WORK_ASK_AGAIN, careerReply, ideaChips, intakeField, intakeText, isIntakeQuestion, isSchoolListRequest } from './candidate-facts.js';
import { degreeSwitch, switchedReply } from './degrees.js';
import { noCvStep, onNoCvPath } from './first-visit.js';
import { nextStep } from './next-step.js';
import { withPlanner } from './planner.js';
import { listMissesPlaces, statedPlaces } from './exclusions.js';
import { placesLabel } from './school-places.js';
import { COMPARE_REQUEST, MORE_COUNTRIES, REPLIES, mayReply, replyChange, replyOf } from './school-reply.js';
import { covered, notCovered } from './undergrad/coverage.js';
import { studentProfileTurn } from './undergrad/profile-questions.js';
import { correctionReply } from './story-correction.js';
import { lastAsked, changesList, savedLine, statedWishes, wishesReply } from './stated-wishes.js';
import { missingPlaces, placeOf, spoken } from './exclusions.js';
import { isCvText } from './candidate-facts.js';
import { looksLikeUndergradSchoolListRequest } from './undergrad/school-list-intent.js';

const REPLY_CHOICES = REPLIES.map(item => item.label).join(' | ');
export const WHICH_SCHOOL = 'Which school replied?';
const saidQuestion = school => `What did ${school} say? → ${REPLY_CHOICES}`;
const askedAbout = asked => /^What did (.+) say\? →/.exec(asked)?.[1] || '';
// The school a message names: in full, or by a part only one of them has.
function namedSchool(message, schools) {
  const said = message.replace(/[.!]+$/, '').trim().toLowerCase();
  const exact = schools.find(school => school.toLowerCase() === said || school.toLowerCase() === message.trim().toLowerCase());
  if (exact) return exact;
  const part = said.length > 2 ? schools.filter(school => school.toLowerCase().includes(said)) : [];
  return part.length === 1 ? part[0] : '';
}
export const REPLY_QUESTION = 'What did they say? → Interview | Offer | Waitlist | Rejected';

function schoolAnswer(answer, state, messages, school) {
  if (answer === 'interview') return `Good news. Practise it next. → I\u2019d like to do my mock interview${school ? ` for ${school}` : ''}`;
  if (answer === 'offer') return 'Congratulations. Check the date you must reply by, then compare your offers.';
  if (answer === 'waitlist') return 'If the school allows it, send one short update.';
  if (answer !== 'rejected') return null;
  const next = nextStep({ ...state, chat: messages });
  if (next?.id === 'again') return 'I am sorry. That was the last answer, and there are other schools for you.';
  return `That is one school. ${next && next.id !== 'waiting' ? `Next: ${next.title.replace(/\.$/, '')}.` : 'Tell me when another school replies.'}`;
}

// { reply, patch?, statePatch? }, or null when the message goes to the advisor.
// `patch` is profile fields; `statePatch` is everything to save on the server.
export function fixedReply(value, history = [], state = {}, options = {}) {
  const turn = answerHere(value, history, state, options);
  const { profile } = state;
  const message = String(value || '').trim();
  if (!profile?.category || profile.category === 'Personal Development' || !message || isCvText(message)) return turn;
  const before = history.at(-1)?.role === 'user' && history.at(-1)?.text === value ? history.slice(0, -1) : history;
  const asked = lastAsked(before);
  const wishes = statedWishes(message, profile, asked);
  if (wishes && state.programs?.length && changesList(wishes, profile)) wishes.patch.listOutdated = true;
  if (turn) {
    if (!wishes || turn.planner) return turn;
    // What was said is kept and read back, whatever was being asked.
    const patch = { ...turn.patch, ...wishes.patch };
    return { ...turn, reply: `${savedLine(wishes)} ${turn.reply}`, patch, statePatch: { ...turn.statePatch, profile: { ...profile, ...turn.statePatch?.profile, ...wishes.patch } } };
  }
  const missing = missingReply(message, state);
  const reply = missing
    || (wishes?.pure && !isIntakeQuestion(asked) && !isSchoolListRequest(message, asked) && !looksLikeUndergradSchoolListRequest(message, before)
      && wishesReply(wishes, profile, { hasList: !!state.programs?.length }));
  if (!reply) return null;
  const patch = { ...(wishes?.patch || {}), ...(missing.includes('Regenerate') ? { listOutdated: true } : {}) };
  return { reply, ...(Object.keys(patch).length ? { patch } : {}), statePatch: Object.keys(patch).length ? { profile: { ...profile, ...patch } } : {} };
}

// Someone asks where the schools in a country are. The list for school students
// is fixed, so what it does not hold is said, and the country is kept.
function missingReply(message, state) {
  if (state.profile?.category !== 'Undergraduate' || !state.programs?.length) return '';
  const asked = missingPlaces(message);
  const inside = place => state.programs.filter(program => placeOf(program, [place]) === 'inside').length;
  const places = asked.filter(place => !inside(place));
  if (asked.length && !places.length) return `Your list has ${asked.map(place => `${inside(place)} in ${spoken([place])}`).join(' and ')}. Tap See all to see them.`;
  if (!places.length) return '';
  const unheld = places.filter(place => !covered(place));
  const keep = `You are right, and I keep ${spoken(places).replace(/ or /g, ' and ')} in your plan.`;
  return `${keep}${unheld.length ? ` ${notCovered(unheld)}` : ''}${unheld.length < places.length ? ' A new list will look there. \u2192 Regenerate my school list' : ''}`;
}

function answerHere(value, history = [], state = {}, { corrections = false } = {}) {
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
  if (bare === 'a school replied') {
    const schools = mayReply(state.chosenSchools, state.planner);
    if (!schools.length) return answered(REPLY_QUESTION);
    return answered(schools.length === 1 ? saidQuestion(schools[0]) : `${WHICH_SCHOOL} → ${schools.join(' | ')}`);
  }
  if (asked === MORE_COUNTRIES && !message.includes('?')) {
    const patch = { targetCountries: message.replace(/[.!]+$/, '') };
    const places = statedPlaces({ ...profile, ...patch });
    if (places.length) {
      return listMissesPlaces(state.programs, { ...profile, ...patch }) ? answered(`I will look in ${placesLabel(places)}. Your new list comes next.`, patch)
        : answered('Those schools are on your list already. Name another country.');
    }
  }
  if (bare === COMPARE_REQUEST) {
    const offers = (state.chosenSchools || []).filter(school => replyOf(state.planner, school) === 'offer');
    if (offers.length > 1) return answered(`Put these side by side: ${offers.join(', ')}. Compare the cost after scholarships, the date you must reply by, what you want to do next, and where you will live. Tell me what each school offered.`);
  }
  if (asked.startsWith(WHICH_SCHOOL)) {
    const school = namedSchool(message, state.chosenSchools || []);
    if (school) return answered(saidQuestion(school));
  }
  const about = askedAbout(asked);
  if (about && (state.chosenSchools || []).includes(about) && REPLIES.some(item => item.id === bare)) {
    const planner = replyChange(state.planner, about, bare);
    const reply = schoolAnswer(bare, { ...state, planner: withPlanner(state.planner, planner) }, messages, about);
    return { reply, planner, school: about, statePatch: { planner } };
  }
  if (asked === REPLY_QUESTION) {
    const reply = schoolAnswer(bare, state, messages);
    if (reply) return answered(reply);
  }
  if (profile.category === 'Undergraduate') return studentProfileTurn(message, asked, state);

  if (asked === WORK_ASK || asked === WORK_ASK_AGAIN) {
    if (message.includes('?') || isSchoolListRequest(message, asked) || degreeSwitch(message)) return null;
    if (message.split(/\s+/).length < 4) return answered(WORK_ASK_AGAIN);
    return answered('Thank you. I saved that.', { workSummary: message, ...(profile.achievementsImpact ? {} : { achievementsImpact: message }) });
  }

  if (profile.category === 'Personal Development') {
    // A tapped idea is the pick.
    const tapped = !profile.careerDirection && !asked.includes(PICK_QUESTION) && messages.some(item => item?.text === EXPLORE_REQUEST)
      && ideaChips(asked).find(idea => idea.toLowerCase() === bare);
    const career = tapped ? careerReply(PICK_QUESTION, tapped, profile) : careerReply(asked, message, profile);
    if (career) return answered(career.reply, career.patch);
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
