// Reads a short reply to an intake question. The rule: keep only what is clear,
// otherwise ask again. A reply is never turned into a guess.

import { readLimits } from './study-limits.js';

// Recognised places. Anything else is not stored as a destination.
const COUNTRIES = [
  ['USA', String.raw`usa|u\.s\.a\.?|u\.s\.?|united states(?: of america)?|america|stateside|the states|states|the us`],
  ['UK', String.raw`uk|u\.k\.?|united kingdom|england|britain|great britain|london`],
  ['Europe', String.raw`europe|eu`],
  ['Canada', 'canada'], ['France', 'france'], ['Germany', 'germany'], ['Spain', 'spain'], ['Italy', 'italy'],
  ['Netherlands', String.raw`(?:the )?netherlands|holland`], ['Switzerland', 'switzerland'], ['Belgium', 'belgium'],
  ['Sweden', 'sweden'], ['Denmark', 'denmark'], ['Norway', 'norway'], ['Finland', 'finland'], ['Ireland', 'ireland'],
  ['Portugal', 'portugal'], ['Austria', 'austria'], ['Poland', 'poland'], ['Bulgaria', 'bulgaria'], ['Croatia', 'croatia'], ['Cyprus', 'cyprus'],
  ['Czech Republic', 'czech republic|czechia'], ['Estonia', 'estonia'], ['Greece', 'greece'], ['Hungary', 'hungary'], ['Latvia', 'latvia'],
  ['Lithuania', 'lithuania'], ['Luxembourg', 'luxembourg'], ['Malta', 'malta'], ['Romania', 'romania'], ['Slovakia', 'slovakia'], ['Slovenia', 'slovenia'], ['Israel', 'israel'], ['India', 'india'],
  ['China', 'china'], ['Japan', 'japan'], ['South Korea', String.raw`south korea|korea`], ['Singapore', 'singapore'],
  ['Hong Kong', String.raw`hong ?kong`], ['UAE', String.raw`uae|united arab emirates`], ['Australia', 'australia'],
  ['New Zealand', 'new zealand'], ['Brazil', 'brazil'], ['Mexico', 'mexico'], ['Argentina', 'argentina'],
  ['Chile', 'chile'], ['South Africa', 'south africa'], ['Kenya', 'kenya'], ['Nigeria', 'nigeria'], ['Egypt', 'egypt'],
  ['Turkey', 'turkey'], ['Saudi Arabia', 'saudi arabia'], ['Qatar', 'qatar'], ['Scotland', 'scotland'],
];
const REGIONS = ['Asia', 'Africa', 'Latin America', 'South America', 'North America', 'Middle East', 'Scandinavia', 'Oceania', 'Southeast Asia'];
const CITIES = ['New York City', 'New York', 'Boston', 'Chicago', 'San Francisco', 'Los Angeles', 'Philadelphia', 'Seattle', 'Austin',
  'Washington DC', 'Toronto', 'Vancouver', 'Montreal', 'Paris', 'Fontainebleau', 'Barcelona', 'Madrid', 'Milan', 'Berlin', 'Munich',
  'Amsterdam', 'Rotterdam', 'Zurich', 'Geneva', 'Lausanne', 'Edinburgh', 'Manchester', 'Dublin', 'Stockholm', 'Copenhagen', 'Lisbon',
  'Vienna', 'Dubai', 'Abu Dhabi', 'Tel Aviv', 'Bangalore', 'Mumbai', 'Delhi', 'Shanghai', 'Beijing', 'Tokyo', 'Seoul', 'Sydney', 'Melbourne',
  'São Paulo', 'Mexico City', 'Cape Town', 'Nairobi'];

const PLACES = [
  ...COUNTRIES,
  ...REGIONS.map(name => [name, name]),
  ...CITIES.map(name => [name, name]),
  ['New York', 'nyc'],
].flatMap(([name, aliases]) => aliases.split('|').map(alias => [name, alias]))
  .sort((a, b) => b[1].length - a[1].length);
const PLACE_PATTERN = new RegExp(`(?<![\\p{L}])(?:${PLACES.map(([, alias]) => `(${alias})`).join('|')})(?![\\p{L}])`, 'giu');

const ANY = /(?<![\p{L}])(?:(?:anywhere|everywhere)(?: in the world)?|(?:don['’]?t|do not) mind (?:where|which country)|worldwide|global(?:ly)?|open to (?:any|all)(?:where| countr\w+| location\w*| region\w*)?)(?![\p{L}])|^\s*open[\s.!]*$/giu;
// A school named after its city is a school, not a destination.
const SCHOOL_NAME = /(?:\p{Lu}[\p{L}'’-]*\s+){0,3}(?:Business School|University(?: of \p{Lu}\p{L}+)?|College|School of \p{Lu}\p{L}+)/gu;

// Words that turn a named place into something other than a plain choice.
const MARKER = String.raw`\b(?:but not|rather than|instead of|apart from|except for|except|excluding|other than|outside of|outside|besides|anywhere but|over|not|no|never|can['’]?t|cannot|won['’]?t|don['’]?t)\b`;
const BETWEEN = String.raw`(?:\s+(?:want|wanting|looking|keen|planning|to|go|going|relocate|move|study|live|do|be|in|the|definitely|really))*`;
const CHAIN = String.raw`§\d+(?:\s+(?:or|and|nor)(?:\s+the)?\s+§\d+)*`;

// The only words allowed around a place for the reply to count as plain.
const PLAIN = new Set(`i we i'm im am would i'd like love want wish hope plan planning to study studying in at the a an or and either both
ideally probably maybe possibly mostly preferably somewhere open be is are it ideal great good best nice better my our first second choice
option options prefer preferred preference looking consider considering apply applying target targeting think so also then please for me
definitely honestly mainly really area region city mainland around of but reasons family personal just yes ok okay could can will go going
move moving relocate relocating there if possible only by far most particularly especially one two top do fine actually`.split(/\s+/));

// "No wait, Europe": the interjection is not a refusal of what follows.
const INTERJECTION = /^\s*(?:(?:no|oh)[\s,]+)?(?:wait|sorry|actually)\b[\s,.!]*/i;
const SCHOOLS = String.raw`(?:schools?|programs?|programmes?|universit(?:y|ies))`;
const PLACE_LIST = String.raw`§\d+(?:\s*(?:,\s*(?:or\b|and\b)?|\bor\b|\band\b|\bnor\b)\s*(?:the\s+)?§\d+)*`;
// "The UK is not an option" says the same as "not the UK".
const RULED_AFTER = new RegExp(String.raw`(?:\bthe\s+)?(${PLACE_LIST})(?:\s+${SCHOOLS})?\s+(?:is|are)\s+(?:not (?:an option|for me|possible)|off the table|out(?!\s+of))(?:\s+(?:now|for me))*`, 'gi');

// Replaces each recognised place with §n; `named` holds them in order.
export function markPlaces(value) {
  const named = [];
  const text = ` ${String(value || '').replace(/’/g, "'")} `
    .replace(SCHOOL_NAME, ' school ')
    // "US" is the country; "us" on its own is a word.
    .replace(/(?<![\p{L}.])US(?![\p{L}])/gu, 'USA')
    .replace(PLACE_PATTERN, (match, ...groups) => {
      const index = groups.findIndex((group, at) => at < PLACES.length && group !== undefined);
      named.push(PLACES[index][0]);
      return `§${named.length - 1}`;
    });
  return { text, named };
}

// The recognised places in a piece of text, school names included.
export const placesNamed = (value) => [...String(value || '').replace(/(?<![\p{L}.])US(?![\p{L}])/gu, 'USA').matchAll(PLACE_PATTERN)]
  .map(match => PLACES[match.slice(1).findIndex(group => group !== undefined)][0]);

// A reply longer than this is never a short intake answer.
export const MAX_REPLY_CHARS = 600;

// The places a reply settles on. `clear` is false when the reply leaves any
// doubt; `mentioned` lists what it named, to offer back as choices; `excluded`
// is what it ruled out.
export function readPlaces(value) {
  if (String(value || '').length > MAX_REPLY_CHARS) return { places: [], mentioned: [], clear: false, excluded: [] };
  let anywhere = false;
  // A budget or a length said along with the place is not doubt about the place.
  const marked = markPlaces(readLimits(value, { undergrad: true }).rest);
  const { named } = marked;
  let text = marked.text.replace(INTERJECTION, ' ').replace(RULED_AFTER, ' not $1')
    .replace(ANY, () => { anywhere = true; return ' ANY '; });
  const mentioned = [...new Set(named)];
  const unclear = { places: [], mentioned, clear: false, excluded: [] };

  // "Asia is my first choice: Singapore or Hong Kong" chooses the two cities.
  const headings = new Set([...text.matchAll(/§(\d+)[^§:]*:(?=.*§)/g)].map(match => Number(match[1])));
  text = text.replace(/(prefer\w*[^§]*§\d+)\s+to\s+(?=(?:the\s+)?§)/i, '$1 over ');
  text = text.replace(/ANY\s+(?=(?:but|except|apart from|other than|outside|besides)\b)/i, () => 'ANY ');
  text = text.replace(/ANY\s+but\b/i, 'ANY except');

  const excluded = [];
  let doubt = false;
  const ruledOut = new RegExp(`${MARKER}(${BETWEEN}\\s+(${CHAIN}))?`, 'i');
  for (let found = ruledOut.exec(text); found; found = ruledOut.exec(text)) {
    const rest = text.slice(found.index + found[0].length);
    // A marker with no place after it, or a list that runs on past a comma.
    if (!found[2] || /^\s*,\s*(?:or\s+|and\s+)?(?:the\s+)?§\d+(?!\d)(?!\s*(?:is|would|will|instead|only)\b)/.test(rest)) doubt = true;
    else excluded.push(...found[2].match(/\d+/g).map(Number));
    text = `${text.slice(0, found.index)} ; ${rest}`;
  }

  const out = new Set(excluded.map(index => named[index]));
  const kept = named.map((name, index) => ({ name, index }))
    .filter(({ index }) => !excluded.includes(index) && !headings.has(index));
  if (doubt || kept.some(({ name }) => out.has(name))) return unclear;

  const studyIn = !out.size && kept.length > 0
    && kept.length === (text.match(new RegExp(`\\bstud(?:y|ying) in(?: the)? ${CHAIN}`, 'gi')) || []).join(' ').split('§').length - 1;
  const stray = (text.replace(/§\d+|ANY/g, ' ').match(/\p{L}+(?:'\p{L}+)?/gu) || [])
    // Initials of a school ("INSEAD or LBS") say nothing about where.
    .filter(word => !/^[A-Z]{3,}$/.test(word) && !PLAIN.has(word.toLowerCase()));
  if (!studyIn && stray.length) return unclear;

  let places = [...new Set(kept.map(item => item.name))];
  if (anywhere && !places.length) places = out.size ? [`Anywhere except ${[...out].join(', ')}`] : ['Global'];
  else if (anywhere && !out.size && !/ANY\s+in\s/.test(text)) places = ['Global', ...places];
  return { places, mentioned, clear: places.length > 0, excluded: places.length ? [...out] : [] };
}

// A whole sentence that refuses somewhere: "No US schools please", "Leave out
// the UK". Anything longer or looser is left alone.
const REFUSAL = String.raw`(?:anywhere (?:but|except)|(?:nothing|none) (?:in|from)|(?:i(?:'m| am) )?not (?:applying|going) to|`
  + String.raw`(?:i )?(?:don't|do not|dont) (?:want|include|show)(?: me)?(?: to (?:study|go|be))?(?: in)?|`
  + String.raw`(?:i(?:'ve| have) )?decided against|no|not|without|exclude|excluding|except|avoid|remove|drop|skip|leave out|rule out)`;
const EXCLUSION = new RegExp(String.raw`^\s*(?:(?:actually|oh|also|and|but|so|sorry|please|ok(?:ay)?|definitely|thanks|yes)[\s,]+)*`
  + String.raw`${REFUSAL}(?:\s+(?:any|the|more))*(?:\s+${SCHOOLS}(?:\s+(?:in|from))?)?(?:\s+the)?\s+(${PLACE_LIST})(?:\s+${SCHOOLS})?`
  + String.raw`(?:[\s,]+(?:please|thanks|for me|anymore|at all|though|either|now|from (?:my|the) list))*\s*$`, 'i');

// The places a message plainly rules out, at any point. A question rules out nothing.
export function statedExclusions(value) {
  const said = String(value || '').replace(/’/g, "'").replace(/\bAmerican\b/g, 'America').replace(/\bBritish\b/g, 'UK');
  if (said.length > 200 || said.includes('?') || /^\s*(?:why|what|how|is|are|can|could|does|would|should|if|do(?!\s+not))\b/i.test(said)) return [];
  const { text, named } = markPlaces(said);
  // London stands for the UK as a destination, but refusing it refuses less.
  if (/\blondon\b/i.test(said)) return [];
  const clauses = text.replace(RULED_AFTER, ' not $1').split(/[.!;\n]+/);
  return [...new Set(clauses.flatMap((clause) => clause.match(EXCLUSION)?.[1].match(/\d+/g) || [])
    .map((index) => named[Number(index)]))];
}

// A question, or an instruction about this chat or the candidate's documents and
// school list. A goal that merely mentions "help" or a CV is not one.
// Bounded so that reading time grows in line with the length of the message.
const OPENING = String.raw`(?:^|[.,;!\n])[^\S\n]*(?:(?:please|pls|just|first|so|ok(?:ay)?)[\s,]+){0,4}`;
const MATERIALS = String.raw`(?:my|the|your|these|those) (?:cv|resume|résumé|essays?|school list|list|schools|questions?|options|recommendations|profile|chat)\b(?!-)`;
const REQUEST = new RegExp([
  String.raw`\b(?:can|could|would|will) (?:you|u|we)\b`,
  OPENING + String.raw`(?:help|tell|show|give|send|remind|walk|teach) (?:me|us)\b`,
  OPENING + String.raw`(?:explain|clarify|repeat|rephrase|shorten)\b`,
  String.raw`\bplease (?:help|tell|show|give|explain|review|check|write|rewrite|edit|fix|improve|recommend|stop|wait)\b`,
  OPENING + String.raw`(?:why|what|how) (?:do|does|did|should|would|can|could|about|is|are|am)\b`,
  OPENING + String.raw`let['’]?s\b`,
  String.raw`\b(?:i (?:want|need)|i would like|i['’]d like) (?:(?:some |your |a bit of )?help\b|you to\b)`,
  OPENING + String.raw`(?:(?:i (?:want|need)|i would like|i['’]d like|i would rather|i['’]d rather|can i|let me)(?: to)? )?`
    + String.raw`(?:talk|discuss|start|work|focus|review|check|look|see|show|rewrite|improve|edit|fix|write|draft|go over|upload|read|help)\b[^.!?]{0,30}?\b` + MATERIALS,
  String.raw`^(?:my |the )?(?:cv|resume|résumé|essays?)(?:[\s,]+please)?[.!]*$`,
].join('|'), 'i');

export const isRequestText = (value) => /[?？؟]/.test(String(value || '')) || REQUEST.test(String(value || ''));

const HOLDING_BACK = new RegExp(String.raw`^(?:(?:u[hm]+|h+m+|well|honestly|really|oh|so|ok(?:ay)?)[\s,.!]+)*(?:`
  + String.raw`good question|that(?:'s| is) a (?:good|great|tough|hard) question|let me (?:think|check|see|get back)|`
  + String.raw`(?:i(?:'m| am) )?(?:(?:still|really|quite) )*(?:not (?:(?:really|entirely|quite|so|too|totally|very) )?(?:sure|certain)|unsure|undecided|deciding|figuring|thinking)|no (?:idea|clue)|i have no\b|`
  + String.raw`i (?:don't|do not|dont) (?:really )?know|(?:i )?haven't|(?:(?:it|that) )?depends|ask me|is it (?:ok|okay|fine)|`
  + String.raw`(?:(?:it(?:'s| is)) )?(?:hard|difficult|tough) to say|whatever\b|i was hoping you\b|you tell me\b|`
  + String.raw`i(?:'ll| will) (?:answer|think|get back|decide|come back)|answer (?:it |this )?later)`, 'i');
// Words that, with nothing else, say nothing about a goal.
const EMPTY_TALK = new Set(`i i'm im me my you it that this is a an the to of hmm um uh well honestly nah nope no yes yeah yep ok okay sure not
idea clue know think thinking let see later answer question good great interesting whatever ask wait moment minute sec give skip pass one
thanks thank mean what hard tough maybe dunno idk yet decided really nothing anything something don't dont can next now here there bit more
time about on have need am will do does so be get back come confused cool nice fine both either same whichever all none any them above
please sorry hi hello hey and or with for just definitely exactly right totally works sounds done go ahead continue again already`.split(/\s+/));

// "I want to build a company": a plan, never an example of something done or a
// person who could recommend them.
const PLANS = /^(?:(?:well|actually|honestly|so|ok(?:ay)?)[\s,]+)*(?:i (?:really )?(?:want|would like|would love|hope|plan|aim|intend)|i(?:'m| am) (?:planning|hoping)|i'd (?:like|love)|my (?:goal|dream|plan|ambition) is) to\b/i;
export const statesPlan = (value) => PLANS.test(String(value || '').replace(/’/g, "'").trim()) && !/\b(?:ask|recommend\w*|reference)\b/i.test(value);

// "nah", "let me think", a bare place: nothing here to keep as an answer.
export function isNonAnswer(value) {
  const text = String(value || '').replace(/’/g, "'").trim();
  if (HOLDING_BACK.test(text)) return true;
  const words = readLimits(text, { undergrad: true }).rest.replace(PLACE_PATTERN, ' ').replace(/\bUS\b/g, ' ').match(/[\p{L}\p{N}]+(?:'\p{L}+)?/gu) || [];
  return words.every(word => EMPTY_TALK.has(word.toLowerCase()));
}

// Only a budget, a length, a start date or places: nothing else is in the reply.
const AROUND = /^(?:and|or|the|a|an|in|for|with|only|just|i|we|want|need|would|like|please|also|now|my|is|it|but|so|that|said|ok|okay|yes|have|to|be|should|must|study|then)$/i;
export function limitsOnly(value) {
  const { said, rest } = readLimits(value, { undergrad: true });
  if (!said.length) return false;
  return (markPlaces(rest).text.replace(/§\d+/g, ' ').match(/[\p{L}\d']+/gu) || []).every(word => AROUND.test(word));
}
