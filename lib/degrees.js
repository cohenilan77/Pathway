// One table for what differs between degrees: the test, the main document, who
// vouches, the goal choices and the opening question. Pure, so the browser uses it.
import { R1_QUESTION } from './selection-continuity.js';

const opener = want => `Tell me about the moment that made you want ${want}.`;
const row = (name, test, doc, people, want, chips) => ({ name, test, doc, people, want, chips, opener: want ? opener(want) : '' });
const MBA_CHIPS = ['Consulting', 'Product or tech', 'Finance or investing', 'My own company'];

const TABLE = {
  mba: row('MBA', 'GMAT/GRE', 'Essays', 'Recommenders', 'an MBA', MBA_CHIPS),
  emba: row('Executive MBA', 'GMAT/EA', 'Essays', 'Recommenders and sponsor', 'an Executive MBA', ['Bigger leadership role', 'New industry', 'My own company', 'General management']),
  llm: row('LLM', 'TOEFL/IELTS', 'Personal statement', 'Referees', 'an LLM', ['Law firm', 'In-house counsel', 'Government or NGO', 'Academia']),
  jd: row('JD', 'LSAT', 'Personal statement', 'Recommenders', 'to study law', ['Law firm', 'Public interest', 'Government', 'In-house counsel']),
  masters: row("master's", 'GRE', 'Statement of purpose', 'Referees', "a master's", ['A job in my field', 'Change fields', 'Research or a PhD', 'My own company']),
  mpp: row('MPP', 'GRE', 'Statement of purpose', 'Referees', "a public policy master's", ['Government', 'NGO or international', 'Consulting', 'Politics']),
  md: row('MD', 'MCAT', 'Personal statement', 'Recommenders', 'to study medicine', ['Clinical doctor', 'Medical research', 'Public health', 'Not sure yet']),
  phd: { ...row('PhD', 'GRE', 'Research proposal', 'Supervisor and referees', 'a PhD', ['University research', 'Industry research', 'Policy', 'Not sure yet']), opener: R1_QUESTION },
  undergrad: row('university', 'SAT/ACT', 'Essays', 'Recommenders', '', []),
  career: row('career direction', '', '', '', '', MBA_CHIPS),
  // Nothing chosen yet: no test is named.
  none: row('', '', 'Essays', 'Recommenders', '', MBA_CHIPS),
};

// Every goal choice on offer, so a tapped one is always read as an answer.
export const GOAL_CHIPS = [...new Set(Object.values(TABLE).flatMap(item => item.chips))].filter(chip => chip !== 'Not sure yet');

const PATTERNS = [
  ['phd', /\bph\.?\s?d\b|doctora|\bdphil\b/i],
  ['emba', /\bexecutive\s+mba\b|\bemba\b/i],
  ['mba', /\bmba\b/i],
  ['llm', /\bll\.?\s?m\b|\bmaster of laws\b/i],
  ['jd', /\bj\.?d\b|\bjuris doctor|\blaw (?:school|degree)\b/i],
  ['mpp', /\bmpp\b|\bmpa\b|\bpublic (?:policy|administration)\b/i],
  ['md', /\bm\.?d\b|\bmedicine\b|\bmedical school\b/i],
];

export function degreeKey(profile) {
  const p = profile || {};
  const category = String(p.category || '').trim();
  if (category === 'Undergraduate') return 'undergrad';
  if (category === 'Personal Development') return 'career';
  if (category === 'Postgraduate / Doctoral') return 'phd';
  const said = [p.degree, p.programType, p.program].map(value => String(value || '').trim())
    .filter(value => value && !/^(?:graduate|other|not sure.*)$/i.test(value)).join(' ');
  const found = PATTERNS.find(([, pattern]) => pattern.test(said || category))?.[0];
  if (found) return found;
  return said || category ? 'masters' : 'none';
}

export function degreeInfo(profile) {
  const key = degreeKey(profile);
  const info = TABLE[key];
  // "an MSc" and "an MA" keep their own names.
  const named = key === 'masters' && /^(?:msc|ma)$/i.test(String(profile?.degree || '').trim()) ? String(profile.degree).trim() : null;
  return { ...info, ...(named ? { name: named } : {}), chips: [...info.chips] };
}

// "I want to do a PhD instead": the new category and degree, or null.
const SWITCH_NAMES = [
  ['PhD', String.raw`ph\.?\s?d|doctorate`], ['Executive MBA', 'executive mba|emba'], ['MBA', 'mba'], ['LLM', String.raw`ll\.?m`],
  ['JD', String.raw`j\.?d|law degree`], ['MPP', 'mpp'], ['MD', 'md'], ['MSc', 'msc'], ['MA', 'ma'], ["Master's", "master['’]?s(?: degree)?"],
];
const SWITCH_VERB = String.raw`\b(?:do|doing|study|studying|get|pursue|apply(?:ing)? (?:for|to)|switch(?: me)? to|change (?:it |my degree )?to|go for|rather)\s+(?:do\s+)?(?:an?\s+)?`;

export function degreeSwitch(value) {
  const text = String(value || '').trim();
  if (!text || text.length > 150 || text.includes('?')) return null;
  if (!/\binstead\b|\brather\b|^actually\b|\bswitch\b|\bchange\b/i.test(text) || /\binstead of\b|\bnot\b|n['’]t\b/i.test(text)) return null;
  const degree = SWITCH_NAMES.find(([, pattern]) => new RegExp(`${SWITCH_VERB}(?:${pattern})(?![a-z])`, 'i').test(text))?.[0];
  if (!degree) return null;
  return { category: degree === 'PhD' ? 'Postgraduate / Doctoral' : 'Graduate', degree };
}

export const switchedReply = change => `Done, we'll work on your ${change.degree}.`;
