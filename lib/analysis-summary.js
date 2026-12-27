// "Where you stand today": built only from what is saved. No AI call, nothing
// estimated, and the scorer's internal reasons are never shown.
import { getCandidateKpiDisplayItems } from './candidate-kpi-schemas.js';

export const ANALYSIS_READY_QUESTION = 'Your analysis is ready. Do you want me to recommend schools, or do you have some in mind? → Recommend my portfolio | I have schools in mind';

const STRONG = 75;
const NOTHING_STRONG = 'Nothing stands out yet. Adding results with numbers is the fastest way to change that.';

// Which of the candidate's own words back a dimension.
const QUOTES = {
  professional: ['currentRole'], leadership: ['leadershipEvidence', 'leadership'], careerProgression: ['careerProgression'],
  achievementsImpact: ['achievementsImpact', 'achievements'], academic: ['gpa', 'academic'], testScore: ['testScore'],
  narrative: ['whyMBA'], goalClarity: ['postMbaGoal', 'careerGoal'], internationalExposure: ['internationalExposure'],
  community: ['community'], research: ['research', 'researchExperience'],
};

// Shown when the scorer saved no advice of its own.
const ADVICE = {
  professional: 'Say what your role is and what you own', leadership: 'Add one example with what changed',
  careerProgression: 'Say how your role has grown', achievementsImpact: 'Add a result with a number',
  academic: 'Add your grades and studies', testScore: 'Add your score or a test plan',
  narrative: 'Say why this degree and why now', goalClarity: 'Name the role you want afterwards',
  recommenders: 'Name who will recommend you', internationalExposure: 'Add any work or study across countries',
  community: 'Add something you do outside work', research: 'Add research or project work',
};

const flat = text => String(text || '').toLowerCase().replace(/\s+/g, ' ');

// Only words the candidate can find in their own CV or messages are quoted.
function quote(key, profile, said) {
  for (const field of QUOTES[key] || []) {
    const value = profile?.[field] ?? profile?.candidateFacts?.[field];
    const text = String((Array.isArray(value) ? value[0] : value) ?? '').replace(/\s+/g, ' ').trim();
    if (!text || text === 'To decide' || /^role history/i.test(text) || /^[\d.]+$/.test(text)) continue;
    if (!flat(said).includes(flat(text))) continue;
    return text.length > 110 ? `${text.slice(0, 109).replace(/\s+\S*$/, '')}…` : text;
  }
  return '';
}

const advice = (reason) => {
  const parts = String(reason || '').split(' — ');
  const last = parts.length > 1 ? parts.at(-1).trim() : parts[0].trim();
  return last ? last.charAt(0).toUpperCase() + last.slice(1) : '';
};

export function analysisSummary({ scores, scoreDetails, tasks, completedTasks, profile, cvText, chat, plan } = {}) {
  if (!scores || !Object.keys(scores).length) return null;
  const items = getCandidateKpiDisplayItems(scores, profile || {}, undefined, scoreDetails).filter(item => item.value != null);
  if (!items.length) return null;
  const fromCv = !!String(cvText || '').trim();
  const typed = (chat || []).filter(message => message?.role === 'user').map(message => message.text).join('\n');
  const strong = items.filter(item => item.value >= STRONG).sort((a, b) => b.value - a.value).slice(0, 2)
    .map((item) => {
      const inCv = quote(item.key, profile, cvText);
      const words = inCv || quote(item.key, profile, typed);
      return { key: item.key, label: item.label, detail: words ? `${inCv ? 'From your CV' : 'From your answers'}: "${words}"` : '' };
    });
  const weak = items.filter(item => item.value < STRONG).sort((a, b) => a.value - b.value).slice(0, 2)
    .map(item => ({ key: item.key, label: item.label, detail: advice(scoreDetails?.[item.key]?.displayReason) || ADVICE[item.key] || '' }));
  const first = (Array.isArray(tasks) ? tasks : []).map(task => String(task?.text || task?.title || task).trim())
    .find(title => title && !completedTasks?.[title]) || '';
  return {
    title: 'Where you stand today',
    strong,
    nothingStrong: strong.length ? '' : NOTHING_STRONG,
    weak,
    first,
    basis: fromCv ? '' : plan && plan !== 'free' ? 'Based on your answers. A CV makes it more exact.' : 'Based on your answers.',
    caveat: 'This is guidance, not a prediction of admission.',
  };
}
