// Countries a candidate has ruled out (profile.excludedCountries), and the
// school list held to them whatever the model answers.
import { markPlaces, placesNamed, statedExclusions } from './intake-reading.js';
import { readLimits } from './study-limits.js';
import { MIN_GENERATED_PROGRAMS } from './program-validation.js';
import { appendSentence } from './analysis-summary.js';

const EUROPE = ['UK', 'France', 'Germany', 'Spain', 'Italy', 'Netherlands', 'Switzerland', 'Belgium', 'Sweden', 'Denmark', 'Norway', 'Finland', 'Ireland', 'Portugal', 'Austria', 'Poland', 'Scotland',
  'Bulgaria', 'Croatia', 'Cyprus', 'Czech Republic', 'Estonia', 'Greece', 'Hungary', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Romania', 'Slovakia', 'Slovenia'];
const ASIA = ['China', 'Japan', 'South Korea', 'India', 'Singapore', 'Hong Kong'];
const REGIONS = {
  Europe: EUROPE,
  Scandinavia: ['Sweden', 'Denmark', 'Norway'],
  Asia: ASIA,
  'Southeast Asia': ['Singapore'],
  'Middle East': ['Israel', 'UAE', 'Saudi Arabia', 'Qatar', 'Turkey', 'Egypt'],
  Africa: ['South Africa', 'Kenya', 'Nigeria', 'Egypt'],
  'North America': ['USA', 'Canada', 'Mexico'],
  'Latin America': ['Mexico', 'Brazil', 'Argentina', 'Chile'],
  'South America': ['Brazil', 'Argentina', 'Chile'],
  Oceania: ['Australia', 'New Zealand'],
};
const CITY_COUNTRY = Object.fromEntries(Object.entries({
  USA: 'New York|New York City|Boston|Chicago|San Francisco|Los Angeles|Philadelphia|Seattle|Austin|Washington DC',
  Canada: 'Toronto|Vancouver|Montreal', France: 'Paris|Fontainebleau', Spain: 'Barcelona|Madrid', Italy: 'Milan',
  Germany: 'Berlin|Munich', Netherlands: 'Amsterdam|Rotterdam', Switzerland: 'Zurich|Geneva|Lausanne',
  UK: 'Edinburgh|Manchester', Ireland: 'Dublin', Sweden: 'Stockholm', Denmark: 'Copenhagen', Portugal: 'Lisbon', Austria: 'Vienna',
  UAE: 'Dubai|Abu Dhabi', Israel: 'Tel Aviv', India: 'Bangalore|Mumbai|Delhi', China: 'Shanghai|Beijing', Japan: 'Tokyo',
  'South Korea': 'Seoul', Australia: 'Sydney|Melbourne', Brazil: 'São Paulo', Mexico: 'Mexico City', 'South Africa': 'Cape Town', Kenya: 'Nairobi',
}).flatMap(([country, cities]) => cities.split('|').map((city) => [city, country])));
const COUNTRIES = new Set([...Object.values(CITY_COUNTRY), ...Object.values(REGIONS).flat(), ...EUROPE]);

// DE is Germany, except after a town in Delaware.
const DELAWARE = /\b(?:Newark|Dover|Wilmington|New Castle|Georgetown|Lewes),\s*DE\b/;
const US_STATE = /(?:,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DC|DE|FL|GA|HI|IA|ID|IL|IN|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY)\.?|\b(?:Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|Wisconsin|Wyoming))\s*$/;
const CANADIAN_PROVINCE = /,\s*(?:ON|QC|BC|AB|MB|NS)\.?\s*$/;

// The country of one campus, or '' when it cannot be told.
function campusCountry(text) {
  if (CANADIAN_PROVINCE.test(text)) return 'Canada';
  const named = placesNamed(text);
  // A country written out wins, then a city we know, then a state.
  const last = text.split(',').at(-1);
  return placesNamed(last).find((place) => COUNTRIES.has(place) && !CITY_COUNTRY[place] && !/^london$/i.test(last.trim()))
    || (US_STATE.test(text) && (!/,\s*DE\b/.test(text) || DELAWARE.test(text)) ? 'USA' : '')
    || named.map((place) => CITY_COUNTRY[place] || (COUNTRIES.has(place) ? place : '')).find(Boolean)
    || (/,\s*DE\b/.test(text) ? 'Germany' : '');
}

// Each campus with its country, or '' where it cannot be told.
function campuses(program) {
  const location = String(program?.location || '').trim();
  const named = location.split(/\s*[/;|&]\s*/).filter(Boolean);
  const fromName = () => placesNamed(program?.name).map((place) => CITY_COUNTRY[place] || place).find((place) => COUNTRIES.has(place));
  return (named.length ? named : ['']).map((campus) => ({ campus, country: campusCountry(campus) || fromName() || '' }));
}

const covers = (place, { campus, country }) => place === country
  || !!REGIONS[place]?.includes(country) || (!!CITY_COUNTRY[place] && placesNamed(campus).includes(place));

// Whether a school has at least one campus that is known to be allowed.
function allowed(program, excluded) {
  return campuses(program).some((at) => at.country && !excluded.some((ruled) => covers(ruled, at)));
}

// The places the candidate said they want to study in. None when anywhere will do.
export function statedPlaces(profile) {
  // School students keep theirs under `countries`.
  const saved = [profile?.targetCountries, ...(profile?.category === 'Undergraduate' ? [profile.countries] : []), profile?.destination, profile?.candidateFacts?.targetCountries]
    .find((value) => [value || []].flat().join('').trim());
  const text = [saved || []].flat().join(', ');
  if (/^(?:global|anywhere)\b/i.test(text)) return [];
  return [...new Set(placesNamed(text))];
}

// 'inside', 'outside', or 'unknown' when the school's location cannot be told.
export function placeOf(program, places) {
  const at = campuses(program);
  if (at.some((campus) => campus.country && places.some((place) => covers(place, campus)))) return 'inside';
  return at.some((campus) => campus.country) ? 'outside' : 'unknown';
}

// A list with no school where the candidate wants to study has not answered them.
export function listMissesPlaces(programs, profile) {
  const places = statedPlaces(profile);
  return !!places.length && !!programs?.length && !programs.some((program) => placeOf(program, places) === 'inside');
}

// The places asked for that no school on the list is in.
export function placesWithout(programs, profile) {
  return programs?.length ? statedPlaces(profile).filter((place) => !programs.some((program) => placeOf(program, [place]) === 'inside')) : [];
}

export function allowedPrograms(programs, excluded) {
  if (!Array.isArray(programs) || !excluded?.length) return programs;
  return programs.filter((program) => allowed(program, excluded));
}

// The list the candidate has ruled out. Older saves only hold the readable text.
export function excludedFrom(profile) {
  const saved = profile?.excludedCountries ?? profile?.candidateFacts?.excludedCountries;
  if (Array.isArray(saved)) return saved;
  const text = String(profile?.destination || '').match(/^Anywhere except (.+)$/);
  return text ? text[1].split(/,\s*/) : undefined;
}

const PERMITTED = String.raw`(?:fine|ok|okay|good|great|possible|an option|back on)`;
// Which excluded places a message plainly allows again. Anything doubtful, a
// negation or a question about them, leaves them excluded.
export function liftedExclusions(message, excluded = []) {
  const value = String(message || '').trim();
  if (!excluded.length || value.length > 160 || /\b(?:not|no|never|don['’]?t|can['’]?t|won['’]?t|except|excluding|but|without|instead|rather)\b/i.test(value)
    || /^(?:is|are|would|should|what|how|why|do|does|if)\b/i.test(value)) return [];
  const { text, named } = markPlaces(value);
  const allows = [
    String.raw`§(\d+)(?:\s+(?:schools?|programs?))?\s+(?:is|are|would be|sounds?|works?)\s*(?:also\s+)?(?:now\s+)?(?:${PERMITTED}|too|as well)?(?=\s*(?:too|now|after all|as well|then|actually)?\s*[.!,]*\s*$)`,
    String.raw`\b(?:include|add|consider|allow|open to|(?:fine|happy|ok|okay) with)\s+(?:the\s+)?(?:schools?\s+in\s+(?:the\s+)?)?§(\d+)`,
  ].flatMap((pattern) => [...text.matchAll(new RegExp(pattern, 'gi'))].map((match) => named[Number(match[1])]));
  return excluded.filter((ruled) => allows.includes(ruled));
}

// What a message changes: the ruled-out list and the readable destination.
// Null when it changes nothing.
export function exclusionChange(message, profile) {
  const before = excludedFrom(profile) || [];
  const stated = statedExclusions(message);
  const lifted = liftedExclusions(message, before);
  const excluded = [...new Set([...before, ...stated])].filter((place) => !lifted.includes(place));
  if (excluded.join() === before.join()) return null;
  const change = { excludedCountries: excluded };
  const current = [profile?.targetCountries || profile?.destination || []].flat().join(', ');
  if (current) {
    let places = /^(?:Global$|Anywhere except )/.test(current) ? []
      : [...new Set([...current.split(/,\s*/).filter((place) => !stated.includes(place)), ...lifted])];
    if (!places.length) places = [excluded.length ? `Anywhere except ${excluded.join(', ')}` : 'Global'];
    Object.assign(change, { targetCountries: places, destination: places.join(', ') });
  }
  return change;
}

// Words that may take a place out. Not every one does, so it is asked.
const REMOVAL = /\b(?:no|not|never|can't|cannot|won't|don't|without|remove|drop|skip|exclude|excluding|except|avoid|forget|scrap|delete|cross(?:ed)? off|cross \S+ off|leave out|leave [^.;!?]{1,30} out|too expensive|rule[d]? out|off the table|off my list|against|any ?more|no longer|is out|are out|instead of|rather than)\b/i;
const NOT_REMOVAL = /\b(?:don't mind|not only|not just|why not|no problem|(?:won't|wouldn't|not) (?:rule out|exclude|drop|remove)|works|is fine|are fine)\b/i;
const YES = 'Yes, leave out ';

// The removal word has to be about the place: "drop the UK", "the US is out".
// "In Nairobi someone could not afford it" is a story, and keeps every country.
const RULES_OUT = [
  /(?<!\b(?:could|did|was|were|had|has|is|does|are) )\b(?:no|not|never|can't|cannot|won't|don't|without|remove|drop|skip|exclude|excluding|except|avoid|forget|scrap|delete|cross|leave out|ruled? out|against|no longer|instead of|rather than)\b[^.;!?§]{0,45}§\d+/i,
  /§\d+(?:\s+(?:schools?|programs?|universities))?\s+(?:(?:is|are)\s+)?(?:now\s+|just\s+|too\s+|also\s+)*(?:out\b|off\b|expensive|impossible|not (?:for me|possible|an option)|no longer)/i,
  /§\d+\s+(?:is|are)\s+(?:a\s+)?(?:hard\s+|definite\s+)?no\b(?!\s+\w)/i,
  /\b(?:leave|keep|take|cross)\s+(?:the\s+)?§\d+(?:\s+(?:schools?|programs?))?\s+(?:out|off)\b/i,
  /§\d+[^.;!?]{0,60}\b(?:drop|scrap|remove|skip|forget|leave|cross|take) (?:it|those|them|that)\b/i,
];
// Asking why a place is missing is the opposite of ruling it out.
const MISSES = /\b(?:why|where)\b.{0,80}\b(?:no|not|none|without|missing|only|are the|is the)\b|\bthere (?:are|is)(?:n't| no| not)\b|\b(?:no|not|none|any|missing)\b.{0,60}\b(?:here|shown|listed|on (?:this|the|my) list|in (?:this|the|my) list)\b|\bi (?:said|asked for|told you|wanted|chose|picked)\b.{0,60}\b(?:too|also|as well|but|why)\b|\b(?:don't|can't|can not|do not|cannot) see\b/i;
const TAKES_OUT = /\b(?:remove|drop|skip|exclude|scrap|delete|cross|leave out|rule out|forget)\b/i;

// The places a message says are missing from what it was shown.
export function missingPlaces(message) {
  const value = String(message || '').replace(/’/g, "'").trim();
  if (!value || value.length > 200 || TAKES_OUT.test(value) || !MISSES.test(value)) return [];
  return [...new Set(markPlaces(value).named)].map(place => CITY_COUNTRY[place] || place).filter(place => COUNTRIES.has(place) || REGIONS[place]);
}

// The one question to ask when a message may rule a country out but does not
// say so plainly, or '' when there is nothing to ask.
export function removalQuestion(message, excluded = []) {
  const value = String(message || '').replace(/’/g, "'").replace(/\bAmerican\b/g, 'America').replace(/\bBritish\b/g, 'UK').trim();
  if (!value || value.length > 160 || statedExclusions(value).length || !REMOVAL.test(value) || NOT_REMOVAL.test(value)) return '';
  // "No more than 90,000 euros" rules out a price, not the country beside it.
  const marked = markPlaces(readLimits(value, { undergrad: true }).rest);
  if (missingPlaces(value).length || !RULES_OUT.some(pattern => pattern.test(marked.text))) return '';
  const places = [...new Set(marked.named)]
    .map(place => CITY_COUNTRY[place] || place)
    .filter(place => (COUNTRIES.has(place) || REGIONS[place]) && !(excluded || []).includes(place));
  if (!places.length) return '';
  const said = places.map(place => (WITH_THE.has(place) ? `the ${place === 'USA' ? 'US' : place}` : place));
  return `Should I leave out schools in ${said.join(' or ')}? → ${YES}${said.join(' and ')} | No, keep them`;
}

export function keepReply(message, asked) {
  return String(asked || '').includes(`→ ${YES}`) && /^no\b/i.test(String(message || '').trim()) ? 'Noted, they stay in.' : '';
}

// The answer when a change cannot go to the advisor: the free analysis is used.
export function exclusionReply({ excludedCountries }, { hasList }) {
  const noted = excludedCountries.length ? `Noted, I will leave out ${spoken(excludedCountries)}.` : 'Noted, no country is left out now.';
  return hasList
    ? `${noted} Your current list was made before this change. A new list needs a paid plan. → See plans`
    : `${noted} Your free school list is ready to build. Should I start it now? → Recommend my portfolio | I have schools in mind | See plans`;
}

const WITH_THE = new Set(['USA', 'UK', 'UAE', 'Netherlands', 'Middle East']);
export const spoken = (excluded) => excluded.map((place) => (WITH_THE.has(place) ? `the ${place === 'USA' ? 'US' : place}` : place)).join(' or ');

const NONE_LEFT = 'which you asked me to leave out, so I am not showing them';

// How many searches, since the countries were ruled out, left no school to show.
export const emptySearches = (chat, profile) => (excludedFrom(profile)?.length
  ? (chat || []).filter(item => item?.role === 'ai' && String(item.text || '').includes(NONE_LEFT)).length : 0);

// One more search is offered, as a button. After it, what to change is said.
function notice(removed, kept, excluded, history) {
  const again = history.some(item => item?.role === 'ai' && String(item.text || '').includes(NONE_LEFT));
  if (!kept && again) return `I searched again and every school was still in ${spoken(excluded)}, ${NONE_LEFT}. Tell me a country you want, or name schools of your own. → I have schools in mind`;
  if (!kept) return `Every school on that list was in ${spoken(excluded)}, ${NONE_LEFT}. → Search again`;
  return `I left out ${removed} ${removed === 1 ? 'school' : 'schools'} in ${spoken(excluded)}, as you asked. Only ${kept} ${kept === 1 ? 'school' : 'schools'} on this list are elsewhere. To add more, name schools of your own.`;
}

const PROGRAMS_BLOCK = /<PROGRAMS>([\s\S]*?)<\/PROGRAMS>/i;
const CHOSEN_BLOCK = /<CHOSEN_SCHOOLS>([\s\S]*?)<\/CHOSEN_SCHOOLS>/i;
const BLOCKS = /<([A-Z_]+)>[\s\S]*?<\/\1>/g;
const parse = (match) => {
  try { const value = JSON.parse(match?.[1]); return Array.isArray(value) ? value : null; } catch { return null; }
};

// Applies the exclusion to an advisor reply: its list, its saved copy and what
// it says. Schools the candidate names in this message stay, as their choice.
export function honourExclusions(response, { excluded, message = '', saved, history = [] } = {}) {
  if (!excluded?.length || !response) return response;
  const raw = String(response.raw || response.message || '');
  const listed = response.statePatch?.programs || parse(raw.match(PROGRAMS_BLOCK)) || saved;
  if (!Array.isArray(listed)) return response;
  const asked = String(message).toLowerCase();
  const keep = (programs) => programs.filter((program) => allowed(program, excluded)
    || (program?.name && asked.includes(String(program.name).toLowerCase())));
  const kept = keep(listed);
  const removed = listed.length - kept.length;
  if (!removed) return response;

  const names = new Set(listed.filter((program) => !kept.includes(program)).map((program) => String(program?.name)));
  const list = kept.length ? kept : keep(Array.isArray(saved) ? saved : []);
  const statePatch = { ...(response.statePatch || {}), programs: list };
  let next = PROGRAMS_BLOCK.test(raw) ? raw.replace(PROGRAMS_BLOCK, () => (kept.length ? `<PROGRAMS>${JSON.stringify(kept)}</PROGRAMS>` : '')) : raw;
  const chosen = (statePatch.chosenSchools || parse(next.match(CHOSEN_BLOCK)))?.filter((name) => !names.has(String(name)));
  if (chosen) {
    if (statePatch.chosenSchools) statePatch.chosenSchools = chosen;
    if (!chosen.length) delete statePatch.chosenSchools;
    next = next.replace(CHOSEN_BLOCK, () => (chosen.length ? `<CHOSEN_SCHOOLS>${JSON.stringify(chosen)}</CHOSEN_SCHOOLS>` : ''));
  }
  if (kept.length < MIN_GENERATED_PROGRAMS) {
    const plain = notice(removed, kept.length, excluded, history);
    // With nothing left, the model's "your list is ready" would be untrue.
    next = kept.length ? appendSentence(next, plain) : `${(next.match(BLOCKS) || []).join('')}${plain}`;
  }
  return { ...response, raw: next, message: next, statePatch };
}
