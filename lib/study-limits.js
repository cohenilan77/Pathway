// What someone says about how they can study: the most they can pay, how long,
// when to start, and the kind of campus. Each is kept in its own field and only
// when it is said plainly. A question, or a line about a job, sets nothing.
const SYMBOL = { '€': 'EUR', $: 'USD', '£': 'GBP', '₪': 'ILS' };
const WORD = [[/^(?:€|eur|euros?)$/i, 'EUR'], [/^(?:\$|usd|dollars?)$/i, 'USD'], [/^(?:£|gbp|pounds?)$/i, 'GBP'], [/^(?:₪|ils|nis|shekels?)$/i, 'ILS']];
const currencyOf = value => WORD.find(([pattern]) => pattern.test(value || ''))?.[1] || '';

// A line about work: its money, years and dates are not a limit on study.
const WORK = /\b(?:managed|managing|manage|led|lead|ran|oversaw|grew|raised|saved|cut|reduced|revenue|sales|clients?|team|departments?|salary|earn\w*|worked|working|job|joined|employer|experience|since|founded|launched|volunteer\w*|tutor\w*|taught|teach\w*|helped)\b/i;
// "I don't need aid", "not a small campus": what is refused is not a wish.
const REFUSED = /\b(?:don't|do not|doesn't|does not|didn't|not|no|never|without|against)\b[^,;.]{0,30}$/i;
// Money owed or won, and study already done, say nothing about the next program.
const OTHER_MONEY = /\b(?:debts?|loans?|owe|owed|prizes?|awards?|won|rent|grants?|flights?|visas?|laptop|clubs?)\b/i;
// "MIT costs around $85,000 a year" is a fact about a school.
const PRICE_FACT = /\b(?!(?:total|overall|all|my|the|our|max|maximum|whole)\b)\w+ costs? (?:about |around |over |only )?[€$£₪]?\s?\d/i;
const STUDIED = /\b(?:did|done|completed|finished|graduated|already|studied|was|took|have a|hold a)\b/i;
const MONEY = String.raw`(€|\$|£|₪|(?:eur|usd|gbp|ils)\b)?\s?(\d{1,3}(?:[., ]\d{3})+|\d{2,6})\s?(k\b|thousand\b)?\s?(?![\d.,]*\d|\s?(?:m|bn|million|billion|%)\b)(€|\$|£|₪|(?:euros?|eur|dollars?|usd|pounds?|gbp|shekels?|nis|ils)\b)?`;
const COST = String.raw`(?:(?:(?:my|the|a|total|overall|whole|max(?:imum)?|tuition)\s+)*(?:costs?|budget|tuition|fees?|price)\s*(?:is|are|of|should be|must be|has to be|to be|:)?\s*)`;
const CAP = String.raw`(?:(?:can't|cannot|can not|couldn't|don't want to|do not want to|won't)\s+(?:pay|spend|afford)\s+(?:more than|over|above)|(?:i|we|my (?:family|parents))\s+(?:can|could)\s+(?:only\s+)?(?:pay|afford|spend|do|manage)(?:\s+(?:only|about|around|up to|at most|a maximum of))*|(?:can|could)\s+(?:only\s+)?(?:pay|afford|spend)(?:\s+(?:only|about|around|up to|at most))*|under|below|up to|at most|less than|no more than|not more than|within|max(?:imum)?(?: of)?|about|around)`;
const PER_YEAR = String.raw`(?:\s*(?:a|per|each|every|\/)\s*(?:year|yr|annum)\b|\s*(?:yearly|annually)\b)`;
const ALL_IN = String.raw`(?:\s*(?:in total|total|all in|altogether|overall|for (?:everything|the whole (?:program(?:me)?|degree|course)))\b)`;
const AFTER = String.raw`(?:\s*(?:or less|max(?:imum)?|at most|tops)\b)`;
const BUDGET = new RegExp(String.raw`(${COST})?(${CAP})?\s*${MONEY}(${PER_YEAR})?(${ALL_IN})?(${AFTER})?(${PER_YEAR})?(${ALL_IN})?(\s+budget\b)?`, 'gi');
const BARE_MONEY = new RegExp(String.raw`(?<=^\s*|[,;]\s*(?:and\s+)?)${MONEY}(${PER_YEAR})?(${ALL_IN})?(?=\s*(?:[,;.]|$))`, 'gi');
// "About" alone is no limit: "about $3,000" needs the word budget or pay beside
// it, or a wish and "a year": "we need aid, about $25,000 a year".
const LOOSE = /^(?:about|around)$/i;

const NUMBERS = { one: 1, two: 2, three: 3, four: 4, a: 1, single: 1 };
const PROGRAM = String.raw`(?:program(?:me)?s?|mbas?|masters?(?:'s)?|degrees?|courses?)`;
const YEARS = new RegExp(String.raw`\b(?:(?:only|max(?:imum)?|a|an|at most|ideally)\s+)*(one|two|three|four|single|[1-4](?:\.5)?)[\s-]*years?(?:[\s-]+(?:long|full[\s-]time|part[\s-]time))*(?:\s+${PROGRAM}\b)`, 'gi');
const MONTHS = new RegExp(String.raw`\b(?:(?:only|max(?:imum)?|a|an|at most|ideally)\s+)*(\d{1,2})[\s-]*months?(?:[\s-]+(?:long|full[\s-]time|part[\s-]time))*(?:\s+${PROGRAM}\b)`, 'gi');
// "Europe, one year, under 90k": in a list of wishes the word program is not needed.
const BARE_YEARS = /(?<=^\s*|[,;]\s*|\band\s+)(?:(?:only|max(?:imum)?|at most|ideally|a)\s+)*(one|two|three|four|[1-4])[\s-]years?(?:\s+(?:only|max(?:imum)?|long))?(?=\s*(?:[,;.]|$|and\b))/gi;

const MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December';
const START = new RegExp(String.raw`\b(?:(?:i (?:want|plan|hope|would like) to\s+)?(?:start(?:ing)?|begin(?:ning)?|enter(?:ing)?)(?:\s+(?:in|from|by))?\s+(?:the\s+)?(?:(fall|autumn|spring|summer|winter|${MONTH})(?:\s+of)?\s+)?(20(?:2[6-9]|3\d))|(?:for\s+)?(fall|autumn|spring|summer|winter|${MONTH})\s+(20(?:2[6-9]|3\d))\s+(?:start|entry|intake))\b`, 'gi');
const SPECIALISM = /\b(?:i (?:want|would like|'d like|hope|plan) to\s+)?speciali[sz](?:e|ing|ation)\s+in\s+([\p{L}&' -]{3,40}?)(?=\s*(?:[,;.]|$|\band (?:i|we)\b))/giu;
const WISH = /\b(?:want|prefer|like|love|only|looking for|ideally|need|must|should)\b/i;
const SMALL = /\b(small(?:er)?|large|big(?:ger)?|medium(?:[\s-]sized)?)\s+(?:campus(?:es)?|colleges?|universit(?:y|ies)|schools?)(?!\s+(?:club|team|project|band|paper))\b/gi;
const AID = /\b(?:(?:i|we)\s+)?(?:need|want|require|with|that (?:give|offer|have)|giv(?:e|ing)|offer(?:ing)?)\s+(?:a\s+|some\s+|good\s+|lots of\s+)*(?:financial aid|aid|scholarships?)\b/gi;

const capital = text => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
const SIGN = Object.fromEntries(Object.entries(SYMBOL).map(([sign, code]) => [code, sign]));
const LENGTH = { 1: 'one year', 1.5: 'a year and a half', 2: 'two years', 3: 'three years', 4: 'four years' };

export function budgetText(budget) {
  if (!budget?.amount) return '';
  const amount = `${SIGN[budget.currency] || ''}${Number(budget.amount).toLocaleString('en-US')}`;
  return `up to ${amount}${budget.per === 'year' ? ' a year' : budget.per === 'total' ? ' in total' : ''}`;
}
// Marks a school that came from the checked data and not from an AI.
export const CATALOG_TAG = 'school_catalog';

export const lengthText = years => (years ? LENGTH[years] || `${Math.round(years * 12)} months` : '');

// { patch, said, rest }: the fields, each in a few words, and what is left over.
export function readLimits(value, { undergrad = false } = {}) {
  const text = String(value || '').replace(/[’‘]/g, "'");
  const none = { patch: {}, said: [], rest: text };
  if (!text.trim() || text.length > 400 || /[?？؟]/.test(text)) return none;
  const patch = {};
  const said = [];
  const listed = /[,;]|\band\b|[.!]\s/i.test(text) && !WORK.test(text);
  const parts = text.split(/(?<=[.!;\n])\s+/).map((part) => {
    if (WORK.test(part)) return part;
    let rest = part;
    // Runs `keep` unless the words just before refuse it.
    const wanted = keep => (...found) => {
      const at = found.findLastIndex(item => typeof item === 'number');
      return REFUSED.test(found[at + 1].slice(0, found[at])) ? found[0] : keep(...found);
    };
    if (!OTHER_MONEY.test(part) && (WISH.test(part) || !PRICE_FACT.test(part))) rest = rest.replace(BUDGET, wanted((match, cost, cap, before, figure, thousand, after, year1, total1, less, year2, total2, named) => {
      const currency = currencyOf(before) || currencyOf(after);
      const amount = Number(figure.replace(/[., ]/g, '')) * (thousand ? 1000 : 1);
      const wish = (year1 || year2) && amount >= 2000 && (WISH.test(part) || /^\s*(?:about|around)\b/i.test(part));
      const limited = cost || less || named || (cap && (!LOOSE.test(cap.trim()) || wish));
      if (!currency || !limited || amount < 500 || amount > 500000) return match;
      const per = year1 || year2 ? 'year' : total1 || total2 || /\b(?:total|overall|whole)\b/i.test(cost || '') ? 'total' : null;
      patch.studyBudget = { amount, currency, per };
      return ' ';
    }));
    const years = wanted((match, count) => { patch.programYears = NUMBERS[count.toLowerCase()] || Number(count); return ' '; });
    if (!STUDIED.test(part)) rest = rest.replace(YEARS, years).replace(MONTHS, wanted((match, count) => {
      if (count < 6 || count > 48) return match;
      patch.programYears = Math.round((count / 12) * 100) / 100;
      return ' ';
    }));
    if (listed && !STUDIED.test(part)) rest = rest.replace(BARE_YEARS, years);
    rest = rest.replace(START, (match, season, year, season2, year2) => {
      patch.startTerm = [season || season2, year || year2].filter(Boolean).map(item => (/^\d/.test(item) ? item : capital(item))).join(' ');
      return ' ';
    });
    rest = rest.replace(SPECIALISM, (match, subject) => { patch.specialism = subject.trim(); return ' '; });
    if (undergrad && (WISH.test(part) || /[,;]/.test(part))) {
      rest = rest.replace(SMALL, wanted((match, size) => { patch.sizeTier = /^small/i.test(size) ? 'small' : /^medium/i.test(size) ? 'medium' : 'large'; return ' '; }));
    }
    if (undergrad) rest = rest.replace(AID, wanted(() => { patch.affordabilityPreference = 'Affordability / financial aid'; return ' '; }));
    return rest;
  });
  // "Europe, one year, €90k": an amount alone between commas is the budget when
  // another wish stands beside it, or it says a year or in total.
  if (listed && !patch.studyBudget && !OTHER_MONEY.test(text)) {
    parts.forEach((part, index) => {
      parts[index] = part.replace(BARE_MONEY, (match, before, figure, thousand, after, year, total) => {
        const currency = currencyOf(before) || currencyOf(after);
        const amount = Number(figure.replace(/[., ]/g, '')) * (thousand ? 1000 : 1);
        if (patch.studyBudget || !currency || amount < 500 || amount > 500000 || !(year || total || Object.keys(patch).length)) return match;
        patch.studyBudget = { amount, currency, per: year ? 'year' : total ? 'total' : null };
        return ' ';
      });
    });
  }
  if (patch.programYears) said.push(lengthText(patch.programYears));
  if (patch.studyBudget) said.push(budgetText(patch.studyBudget));
  if (patch.startTerm) said.push(`start in ${patch.startTerm}`);
  if (patch.specialism) said.push(patch.specialism);
  if (patch.sizeTier) said.push(`${patch.sizeTier} campus`);
  if (patch.affordabilityPreference) said.push('financial aid');
  return said.length ? { patch, said, rest: parts.join(' ') } : none;
}

// The limits saved so far, in a few words.
export function savedLimits(profile = {}) {
  return [lengthText(profile.programYears), budgetText(profile.studyBudget), profile.startTerm && `start in ${profile.startTerm}`, profile.specialism].filter(Boolean);
}
