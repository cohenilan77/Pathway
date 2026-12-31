// What a school asks for this year, read from its own pages. Each fact is kept
// only when its quote stands on an official page that was opened just now.
import { DATA_ONLY, FINDER, ask } from './ask.js';
import { getStore } from '../store.js';
import { clip, isIn, list } from './text.js';

const KEEP_SECONDS = 30 * 86400;
// Schools whose site does not end in .edu or .ac.
const OWN_SITES = ['ethz.ch', 'epfl.ch', 'unisg.ch', 'uzh.ch', 'imd.org', 'tum.de', 'lmu.de', 'uni-mannheim.de', 'uni-heidelberg.de', 'hu-berlin.de', 'fu-berlin.de', 'tu-berlin.de', 'rwth-aachen.de', 'frankfurt-school.de', 'esmt.berlin', 'hertie-school.org',
  'unibocconi.it', 'unibocconi.eu', 'sdabocconi.it', 'polimi.it', 'unibo.it', 'rsm.nl', 'eur.nl', 'uva.nl', 'uu.nl', 'tudelft.nl', 'universiteitleiden.nl', 'maastrichtuniversity.nl', 'tilburguniversity.edu', 'kuleuven.be', 'vlerick.com',
  'sciencespo.fr', 'polytechnique.fr', 'sorbonne-universite.fr', 'universite-paris-saclay.fr', 'ku.dk', 'dtu.dk', 'cbs.dk', 'kth.se', 'lu.se', 'hhs.se', 'uu.se', 'ki.se', 'uio.no', 'nhh.no', 'aalto.fi', 'helsinki.fi', 'tcd.ie', 'ucd.ie', 'univie.ac.at', 'wu.ac.at',
  'utoronto.ca', 'mcgill.ca', 'ubc.ca', 'queensu.ca', 'uwo.ca', 'ivey.ca', 'yorku.ca', 'uwaterloo.ca', 'ualberta.ca', 'umontreal.ca', 'hec.ca', 'upf.edu', 'uc3m.es', 'novasbe.pt', 'catolicalisbon.pt'];
const host = (url) => { try { const at = new URL(url); return at.protocol === 'https:' ? at.hostname.toLowerCase() : ''; } catch { return ''; } };
export const isOfficial = (url) => {
  const name = host(url);
  return !!name && (/\.(?:edu|ac)(?:\.[a-z]{2})?$/.test(name) || OWN_SITES.some(site => name === site || name.endsWith(`.${site}`)));
};

const VAGUE = new Set('university school college business institute the and mba program programme master masters msc llm phd state graduate management law science sciences technology degree international'.split(' '));
const telling = school => (String(school).toLowerCase().match(/[\p{L}]{3,}/gu) || []).filter(word => !VAGUE.has(word));
const DEGREE = /\([^)]*\)|\b(?:e?mba|msc|ms|ma|mim|mfin|mpp|mpa|meng|llm|jd|phd|dphil|bsc|ba|undergraduate|master['’]?s?(?: (?:of|in) .*)?)\b/gi;
const plain = text => ` ${String(text || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
// Whether a page belongs to this school: every telling word of its name, whole,
// or the name as written where one word is all that tells it apart.
export function aboutSchool(school, page) {
  const name = plain(String(school).replace(DEGREE, ' '));
  const wanted = telling(name);
  const text = plain(`${page.title} ${page.text}`);
  if (wanted.length < 2 && name.trim().split(' ').length > wanted.length) return text.includes(name);
  const site = host(page.url).split('.');
  return wanted.every(word => text.includes(` ${word} `) || site.includes(word));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// Whether the quote itself says this day and month, and whether it says the year.
export function dateIn(date, quote) {
  const match = /^(20\d\d)-(\d\d)-(\d\d)$/.exec(String(date || ''));
  if (!match || Number.isNaN(Date.parse(date))) return null;
  const [, year, month, day] = match;
  const text = String(quote || '').toLowerCase();
  const d = `0?${Number(day)}`;
  const m = `0?${Number(month)}`;
  const name = `${MONTHS[Number(month) - 1]}[a-z]*\\.?`;
  // The day and the month stand together, so "Round 1, January 5" is not 1 January.
  const words = new RegExp(`(?:${name}\\s+${d}(?:st|nd|rd|th)?(?!\\d)|(?<!\\d)${d}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${name})(?:,?\\s*(20\\d\\d)(?!\\d))?`).exec(text);
  const digits = words ? null : new RegExp(`(?<!\\d)(?:(20\\d\\d)[/.-]${m}[/.-]${d}|(?:${m}[/.-]${d}|${d}[/.-]${m})(?:[/.-](20\\d\\d))?)(?!\\d)`).exec(text);
  if (!words && !digits) return null;
  // Only a year written with the day counts: "Class of 2029" is not the deadline's.
  const said = words ? words[1] : digits[1] || digits[2];
  return said ? { date: `${said}-${month}-${day}`, year: true } : { date, year: false };
}

const pagesIn = blocks => blocks.filter(block => block.type === 'web_fetch_tool_result' && block.content?.type === 'web_fetch_result').map(block => ({
  url: String(block.content.url || ''), title: String(block.content.content?.title || ''), text: block.content.content?.source?.type === 'text' ? String(block.content.content.source.data || '') : '',
}));

export function checkedFacts(json, pages, school) {
  const good = pages.filter(page => isOfficial(page.url) && aboutSchool(school, page));
  const at = item => good.find(page => isIn(item.quote, page.text))?.url;
  const keep = (items, shape) => list(items).flatMap((item) => { const url = at(item); const made = url && shape(item); return made ? [{ ...made, url }] : []; });
  const seen = new Set();
  return {
    deadlines: keep(json?.deadlines, (item) => {
      const found = dateIn(item.date, item.quote);
      if (!found || seen.has(`${item.label}${item.date}`)) return null;
      seen.add(`${item.label}${item.date}`);
      return { label: clip(item.label, 80), date: found.date, sure: found.year, quote: clip(item.quote, 240) };
    }).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6),
    essays: keep(json?.essays, item => (isIn(item.quote, item.quote) ? { text: clip(item.quote, 700), words: /\d/.test(item.words || '') && good.some(page => isIn(item.quote, page.text) && isIn(item.words, page.text)) ? clip(item.words, 40) : '' } : null)).slice(0, 5),
    tests: keep(json?.tests, item => ({ text: clip(item.quote, 300) })).slice(0, 2),
    fee: keep(json?.fee, item => (/\d/.test(item.quote) ? { text: clip(item.quote, 200) } : null)).slice(0, 1),
  };
}
export const anyFact = facts => !!facts && ['deadlines', 'essays', 'tests', 'fee'].some(key => facts[key]?.length);

const slug = text => String(text).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 120);
const cacheKey = (school, degree) => `school-facts:v1:${slug(school)}:${slug(degree)}`;
export const cachedFacts = (school, degree) => getStore().get(cacheKey(school, degree)).catch(() => null);

export async function lookUpFacts({ user, school, degree, now = new Date() }) {
  const { json, blocks } = await ask({
    user, feature: 'school_facts', model: FINDER, maxTokens: 3000,
    system: `You collect what one school asks from applicants. Search for the school's own official pages, open them with web_fetch, and copy from them. Never use other sites and never answer from memory. ${DATA_ONLY}
Then answer only with JSON: {"deadlines":[{"label":"Round 1","date":"YYYY-MM-DD","quote":"copied exactly from the page, with the date in it"}],"essays":[{"quote":"the essay question copied exactly","words":"word limit as written, or empty"}],"tests":[{"quote":"one sentence copied exactly on which tests are needed"}],"fee":[{"quote":"one phrase copied exactly with the application fee"}]}
Leave a list empty when the pages you opened do not say it. Prefer the coming intake.`,
    content: `School: ${school}\nDegree: ${degree}\nToday: ${now.toISOString().slice(0, 10)}`,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }, { type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 4, max_content_tokens: 9000 }],
  });
  const facts = checkedFacts(json, pagesIn(blocks), school);
  if (!anyFact(facts)) return null;
  const saved = { ...facts, checkedAt: now.getTime() };
  await getStore().set(cacheKey(school, degree), saved, { ex: KEEP_SECONDS }).catch(() => {});
  return saved;
}
