// "Where you stand today": built only from what is saved. No AI call, nothing
// estimated, and the scorer's internal reasons are never shown.
import { getCandidateKpiDisplayItems } from './candidate-kpi-schemas.js';
import { WANT_QUESTION } from './career-path.js';

export const ANALYSIS_READY_QUESTION = 'Your analysis is ready. Do you want me to recommend schools, or do you have some in mind? → Recommend my portfolio | I have schools in mind';

// Someone looking for work has no schools to choose: the result leads to a job.
export const EXPLORE_READY_MESSAGE = `Your analysis is ready. ${WANT_QUESTION}`;
export const isExploring = profile => profile?.category === 'Personal Development';

// A reply's choices run from the arrow to its end, so anything added later has
// to go in front of them or it becomes part of the last choice.
export function appendSentence(reply, sentence) {
  const text = String(reply || '').trimEnd();
  const arrow = text.lastIndexOf('→');
  if (arrow < 0 || !text.slice(arrow).includes('|')) return `${text}\n\n${sentence}`.trim();
  const start = text.lastIndexOf('\n', arrow) + 1;
  const line = text.slice(start, arrow).trimEnd();
  return `${text.slice(0, start)}${line}${line ? '\n\n' : ''}${sentence}\n${text.slice(arrow)}`.trim();
}

const ASKS_ABOUT_SCHOOLS = /specific schools|want recommendations|some in mind|schools in mind/i;
// Someone who already has a list is not asked about schools again for a new CV:
// the next step is the one after the list.
export const ANALYSIS_UPDATED_MESSAGE = 'Your analysis is updated. Your schools are kept.';
export function keptSchoolsReply(response, state = {}) {
  if (!state.programs?.length && !state.chosenSchools?.length) return response;
  if (!ASKS_ABOUT_SCHOOLS.test(response?.message || response?.raw || '')) return response;
  const blocks = String(response.raw || '').match(/<([A-Z_]+)>[\s\S]*?<\/\1>/g) || [];
  return { ...response, message: ANALYSIS_UPDATED_MESSAGE, raw: `${blocks.join('')}${ANALYSIS_UPDATED_MESSAGE}` };
}
// Added only to a reply that neither asks it already nor offers other choices.
export function withSchoolQuestion(reply) {
  const text = String(reply || '');
  if (ASKS_ABOUT_SCHOOLS.test(text) || /→[^\n]*\|/.test(text) || text.includes(EXPLORE_READY_MESSAGE)) return text;
  return appendSentence(text, 'Do you already have specific schools, or do you want recommendations?');
}

const STRONG = 75;
const NOTHING_STRONG = 'Nothing stands out yet. Adding results with numbers is the fastest way to change that.';

// Which of the candidate's own words back a dimension.
const QUOTES = {
  professional: ['quantifiedImpact', 'achievements', 'achievementsImpact', 'currentRole'], leadership: ['leadershipEvidence', 'leadership'], careerProgression: ['careerProgression', 'promotions'],
  achievementsImpact: ['achievementsImpact', 'achievements', 'quantifiedImpact'], academic: ['gpa', 'academic'], testScore: ['testScore'],
  narrative: ['whyMBA'], goalClarity: ['postMbaGoal', 'careerGoal'], internationalExposure: ['internationalExposure'],
  community: ['community'], research: ['research', 'researchExperience'], publications: ['publications', 'thesis'], recommenders: ['recommenders'], englishTest: ['ielts', 'toefl'],
};

// What their words must show before a dimension counts as a strength. A job
// title alone shows none of them.
const EVIDENCE = {
  professional: /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\+?\s*(?:years?|yrs?|months?)\b|\b(?:19|20)\d\d\b|\b(?:built|launched|delivered|managed|led|designed|ran|own(?:ed)?|responsible|increased|reduced|cut|saved|grew|improved|won|closed)\b/i,
  leadership: /\b(?:led|lead(?:ing)? (?:a|the|an|our)|manag(?:ed|ing) (?:a |the |an |our )?(?:\d+|team|people|group|project)|mentor|supervis|headed|head of|founded|co-founded|captain|chaired|team of|direct reports|organi[sz]ed)\b/i,
  careerProgression: /\b(?:promot\w+|from .{2,40} to |became|moved up|advanced (?:to|from)|stepped up)/i,
  achievementsImpact: /\d|\b(?:increased|reduced|cut|saved|grew|doubled|tripled|launched|built|delivered|improved|won|closed|created)\b/i,
  academic: /\b(?:gpa|grade|degree|b\.?sc|b\.?a|bachelor|master|university|college|first[- ]class|honou?rs|distinction|dean)\b|\d(?:\.\d+)?\s*\/\s*(?:4|5|10|100)/i,
  testScore: /\b(?:gmat|gre|ea|toefl|ielts|lsat|sat|act)\b\D{0,20}\d|\d{3}/i,
  narrative: /\b(?:because|so that|in order to|want|need|plan|aim|hope|to (?:become|move|build|lead|start|learn))\b/i,
  goalClarity: /\S+/,
  internationalExposure: /\b(?:abroad|international|overseas|global|countr(?:y|ies)|exchange|relocat|languages?|fluent|across (?:europe|asia|africa|markets))/i,
  community: /\b(?:volunt|community|mentor|charity|non-?profit|club|society|fundrais|coach)/i,
  publications: /\b(?:publi|thesis|paper|poster|journal|article|conference|dissertation)/i,
  recommenders: /\b(?:knows? my work well|professor|supervis|manager|advis[oe]r|director)/i,
  englishTest: /\b(?:ielts|toefl)\b\D{0,20}\d/i,
  research: /\b(?:research|thesis|dissertation|paper|publish|publication|lab|study of)/i,
};

// The card's own names for the dimensions.
export const PART_NAMES = {
  professional: 'Work experience', leadership: 'Leadership', careerProgression: 'Growth in your role', achievementsImpact: 'Results',
  testScore: 'Test score', academic: 'Studies', narrative: 'Why this degree', goalClarity: 'Your goal', recommenders: 'Recommenders',
  internationalExposure: 'International experience', community: 'Outside work', research: 'Research', publications: 'Publications', englishTest: 'English test', potential: 'Room to grow', uniqueness: 'What sets you apart',
};

const WHY = {
  professional: 'Schools look for work you can point to.', leadership: 'Schools look for people who can lead others.',
  careerProgression: 'It shows others have trusted you with more.', achievementsImpact: 'Results you can show are hard to argue with.',
  testScore: 'It shows you can handle the coursework.', academic: 'It shows you can handle the coursework.',
  narrative: 'Your essays can be built on it.', goalClarity: 'Schools want to know where you are heading.',
  recommenders: 'Someone else can back up your application.', internationalExposure: 'You will study with people from many countries.',
  community: 'It shows what you give beyond your job.', research: 'It shows you can work on an open question.',
  publications: 'Others can read what you have done.', englishTest: 'It shows you can study in English.', facultyFit: 'Supervisors look for work close to theirs.',
  potential: 'Schools admit where you can get to, too.', uniqueness: 'It helps a reader remember you.',
};

// Shown when the scorer saved no advice of its own.
const ADVICE = {
  professional: 'Say what your role is and what you own', leadership: 'Add one example with what changed',
  careerProgression: 'Say how your role has grown', achievementsImpact: 'Add a result with a number',
  academic: 'Add your grades and studies', testScore: 'Add your score, or the date your test is booked',
  narrative: 'Say why this degree and why now', goalClarity: 'Name the role you want afterwards',
  recommenders: 'Name who will recommend you', internationalExposure: 'Add any work or study across countries',
  community: 'Add something you do outside work', research: 'Add research or project work',
  publications: 'Add a thesis, paper or poster', englishTest: 'Add your score, or say it is not needed',
};

const flat = text => String(text || '').toLowerCase().replace(/\s+/g, ' ').replace(/[.!\s]+$/, '');

// Only words the candidate can find in their own CV or messages are quoted.
// A sentence with a number in it says the most, so it comes first.
function quotes(key, profile, said) {
  const where = flat(said);
  return (QUOTES[key] || []).flatMap(field => [profile?.[field] ?? profile?.candidateFacts?.[field]].flat())
    .map(value => (typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\s+/g, ' ').trim() : ''))
    .filter(text => text && text !== 'To decide' && !/^role history/i.test(text) && !/^[\d.]+$/.test(text) && where.includes(flat(text)))
    .sort((a, b) => Number(/\d/.test(b)) - Number(/\d/.test(a)));
}

// The whole line where it fits, otherwise up to the end of a word.
const short = text => (text.length > 220 ? `${text.slice(0, 219).replace(/\s+\S*$/, '')}…` : text);

// The scorer's advice is used only where it says what to do. A note about how
// the score was reached is not advice.
const NOTE = /no evidence recorded|scored conservatively|follow up|caps this|no (immediate )?action needed/i;
const advice = (reason) => {
  const text = String(reason || '');
  if (NOTE.test(text)) return '';
  const last = text.split(' — ').at(-1).replace(/ so (that )?this can be scored( accurately)?/i, '').trim();
  return last ? last.charAt(0).toUpperCase() + last.slice(1) : '';
};

// A goal they have named is acknowledged, and only the missing part asked for.
const questionGiven = chat => (chat || []).some((message, index) => message?.role === 'user' && String(message.text || '').trim()
  && !/^(?:not sure|i don.?t know|skip)/i.test(message.text.trim()) && chat[index - 1]?.role !== 'user' && /research question/i.test(chat[index - 1]?.text || ''));
const goalGiven = (profile, chat) => {
  const goal = String(profile?.postMbaGoal || '').replace(/\s+/g, ' ').replace(/[.!\s]+$/, '').trim();
  if (!goal || goal === 'To decide' || goal.length > 60) return '';
  // A PhD goal is not a job title.
  return /ph\.?d|doctora/i.test(`${profile.degree || ''} ${profile.category || ''}`)
    ? questionGiven(chat) ? 'Say why your research question matters to the field.' : `You said "${goal}". Say which research question you want to work on.`
    : `You said "${goal}". Add the role and the sector you want.`;
};

export function analysisSummary({ scores, scoreDetails, profile, cvText, chat, plan } = {}) {
  if (!scores || !Object.keys(scores).length) return null;
  const all = getCandidateKpiDisplayItems(scores, profile || {}, undefined, scoreDetails);
  const items = all.filter(item => item.value != null);
  const fromCv = !!String(cvText || '').trim();
  // Answers given without a CV make a thin result, which still says what is missing.
  // Research applications start with little that can be scored from a CV.
  const thin = (!fromCv && !!profile?.noCv) || /ph\.?d|doctora/i.test(`${profile?.degree || ''} ${profile?.category || ''}`);
  if (!items.length && !thin) return null;
  const typed = (chat || []).filter(message => message?.role === 'user').map(message => message.text).join('\n');
  const used = [];
  const fresh = text => !used.some(other => other.includes(flat(text)) || flat(text).includes(other));
  const strong = items.filter(item => item.value >= STRONG).sort((a, b) => b.value - a.value)
    .map((item) => {
      const shows = text => fresh(text) && !!EVIDENCE[item.key]?.test(text);
      const inCv = quotes(item.key, profile, cvText).find(shows);
      // A promotion named in the CV is evidence even when no field holds it.
      const line = !inCv && item.key === 'careerProgression' && String(cvText || '').split('\n').map(text => text.replace(/^[\s\-•*]+/, '').trim()).find(text => /\bpromot/i.test(text) && fresh(text));
      const words = inCv || line || quotes(item.key, profile, typed).find(shows);
      if (words) used.push(flat(words));
      return { key: item.key, label: PART_NAMES[item.key] || item.label, why: WHY[item.key] || '', detail: words ? `${inCv || line ? 'From your CV' : 'From your answers'}: "${short(words)}"` : '' };
    })
    // Without their own words for it, it is not shown.
    .filter(item => item.detail).slice(0, 2);
  const unscored = thin ? all.filter(item => item.value == null && ADVICE[item.key]) : [];
  const weak = [...items.filter(item => item.value < STRONG).sort((a, b) => a.value - b.value), ...unscored].slice(0, 2)
    .map(item => ({ key: item.key, label: PART_NAMES[item.key] || item.label, detail: (item.key === 'testScore' && ADVICE.testScore) || (item.key === 'goalClarity' && goalGiven(profile, chat)) || advice(scoreDetails?.[item.key]?.displayReason) || ADVICE[item.key] || '' }));
  return {
    title: 'Where you stand today',
    strong,
    nothingStrong: strong.length ? '' : NOTHING_STRONG,
    weak,
    basis: fromCv ? '' : plan && plan !== 'free' ? 'Based on your answers. A CV makes it more exact.' : 'Based on your answers.',
    caveat: isExploring(profile) ? 'This comes from what you told us, so you can correct it.' : 'This is guidance, not a prediction of admission.',
  };
}
