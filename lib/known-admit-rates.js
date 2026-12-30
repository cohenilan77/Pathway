// Approximate admit rates, collected by hand from what schools report. They have
// not been checked one by one, so they are shown as approximate. A rate belongs
// to one school and one degree: the undergraduate rate says nothing about an
// LL.M. or an MSc at the same university.
export const RATE_SOURCE = 'Approximate, from school reports';

const KNOWN_RATES = [
  // ── Undergrad ──────────────────────────────────────────────────────────────
  { degree: 'undergraduate', names: ['harvard university', 'harvard college'], admitRate: 3.6 },
  { degree: 'undergraduate', names: ['mit', 'massachusetts institute of technology'], admitRate: 4.0 },
  { degree: 'undergraduate', names: ['stanford university', 'stanford college'], admitRate: 3.7 },
  { degree: 'undergraduate', names: ['yale university', 'yale college'], admitRate: 4.6 },
  { degree: 'undergraduate', names: ['princeton university'], admitRate: 4.6 },
  { degree: 'undergraduate', names: ['columbia university', 'columbia college'], admitRate: 3.9 },
  { degree: 'undergraduate', names: ['brown university'], admitRate: 5.1 },
  { degree: 'undergraduate', names: ['dartmouth college', 'dartmouth university'], admitRate: 5.8 },
  { degree: 'undergraduate', names: ['cornell university'], admitRate: 8.7 },
  { degree: 'undergraduate', names: ['university of pennsylvania', 'upenn', 'penn'], admitRate: 7.7 },
  { degree: 'undergraduate', names: ['duke university'], admitRate: 6.9 },
  { degree: 'undergraduate', names: ['vanderbilt university'], admitRate: 6.6 },
  { degree: 'undergraduate', names: ['northwestern university', 'northwestern college'], admitRate: 6.8 },
  { degree: 'undergraduate', names: ['caltech', 'california institute of technology'], admitRate: 3.9 },
  { degree: 'undergraduate', names: ['rice university'], admitRate: 8.5 },
  { degree: 'undergraduate', names: ['university of notre dame', 'notre dame'], admitRate: 12.2 },
  { degree: 'undergraduate', names: ['georgetown university'], admitRate: 12.5 },
  { degree: 'undergraduate', names: ['ucla', 'university of california los angeles', 'university of california, los angeles'], admitRate: 8.6 },
  { degree: 'undergraduate', names: ['uc berkeley', 'university of california berkeley', 'university of california, berkeley'], admitRate: 11.3 },
  { degree: 'undergraduate', names: ['usc', 'university of southern california'], admitRate: 11.5 },
  { degree: 'undergraduate', names: ['nyu', 'new york university'], admitRate: 12.2 },
  { degree: 'undergraduate', names: ['boston university'], admitRate: 18.0 },
  { degree: 'undergraduate', names: ['northeastern university'], admitRate: 7.0 },
  { degree: 'undergraduate', names: ['emory university'], admitRate: 11.6 },
  { degree: 'undergraduate', names: ['tulane university'], admitRate: 11.5 },
  { degree: 'undergraduate', names: ['carnegie mellon university', 'cmu'], admitRate: 11.0 },
  { degree: 'undergraduate', names: ['wake forest university'], admitRate: 23.0 },
  { degree: 'undergraduate', names: ['tufts university'], admitRate: 9.6 },
  { degree: 'undergraduate', names: ['university of michigan', 'university of michigan ann arbor', 'umich'], admitRate: 17.7 },
  { degree: 'undergraduate', names: ['university of virginia', 'uva'], admitRate: 19.0 },
  { degree: 'undergraduate', names: ['unc chapel hill', 'university of north carolina', 'university of north carolina at chapel hill'], admitRate: 17.5 },
  { degree: 'undergraduate', names: ['georgia tech', 'georgia institute of technology'], admitRate: 17.0 },
  { degree: 'undergraduate', names: ['university of texas at austin', 'ut austin'], admitRate: 26.5 },
  { degree: 'undergraduate', names: ['university of florida', 'uf'], admitRate: 24.8 },
  { degree: 'undergraduate', names: ['penn state', 'penn state university', 'pennsylvania state university', 'penn state university park'], admitRate: 42.0 },
  { degree: 'undergraduate', names: ['purdue university'], admitRate: 53.0 },
  { degree: 'undergraduate', names: ['ohio state university', 'osu'], admitRate: 53.0 },
  { degree: 'undergraduate', names: ['boston college'], admitRate: 19.0 },
  { degree: 'undergraduate', names: ['william & mary', 'college of william and mary', "college of william & mary"], admitRate: 37.0 },

  // ── UK Undergrad ────────────────────────────────────────────────────────────
  { degree: 'undergraduate', names: ['university of oxford', 'oxford university', 'oxford college'], admitRate: 17.5 },
  { degree: 'undergraduate', names: ['university of cambridge', 'cambridge university', 'cambridge college'], admitRate: 21.0 },
  { degree: 'undergraduate', names: ['imperial college london', 'imperial college'], admitRate: 14.3 },
  { degree: 'undergraduate', names: ['london school of economics', 'lse'], admitRate: 8.0 },
  { degree: 'undergraduate', names: ['university college london', 'ucl'], admitRate: 23.0 },
  { degree: 'undergraduate', names: ["king's college london", 'kcl'], admitRate: 35.0 },
  { degree: 'undergraduate', names: ['university of edinburgh', 'edinburgh university'], admitRate: 28.0 },
  { degree: 'undergraduate', names: ['university of manchester', 'manchester university'], admitRate: 44.0 },
  { degree: 'undergraduate', names: ['university of bristol', 'bristol university'], admitRate: 40.0 },
  { degree: 'undergraduate', names: ['university of warwick', 'warwick university'], admitRate: 30.0 },
  { degree: 'undergraduate', names: ['university of glasgow', 'glasgow university'], admitRate: 52.0 },

  // ── MBA ─────────────────────────────────────────────────────────────────────
  { degree: 'mba', names: ['harvard business school', 'hbs', 'harvard'], admitRate: 12.0 },
  { degree: 'mba', names: ['stanford graduate school of business', 'stanford gsb', 'stanford'], admitRate: 7.0 },
  { degree: 'mba', names: ['wharton', 'wharton school'], admitRate: 20.0 },
  { degree: 'mba', names: ['chicago booth', 'booth school of business', 'booth'], admitRate: 24.0 },
  { degree: 'mba', names: ['kellogg school', 'kellogg', 'northwestern kellogg'], admitRate: 25.0 },
  { degree: 'mba', names: ['columbia business school', 'columbia'], admitRate: 16.0 },
  { degree: 'mba', names: ['mit sloan', 'sloan school of management', 'sloan'], admitRate: 16.0 },
  { degree: 'mba', names: ['haas school of business', 'berkeley haas', 'haas'], admitRate: 14.0 },
  { degree: 'mba', names: ['yale school of management', 'yale som', 'yale'], admitRate: 17.0 },
  { degree: 'mba', names: ['tuck school', 'dartmouth tuck', 'tuck'], admitRate: 22.0 },
  { degree: 'mba', names: ['ross school of business', 'michigan ross', 'ross'], admitRate: 20.0 },
  { degree: 'mba', names: ['fuqua school', 'duke fuqua', 'fuqua'], admitRate: 22.0 },
  { degree: 'mba', names: ['darden school', 'virginia darden', 'darden'], admitRate: 26.0 },
  { degree: 'mba', names: ['stern school of business', 'nyu stern', 'stern'], admitRate: 18.0 },
  { degree: 'mba', names: ['anderson school', 'ucla anderson', 'anderson'], admitRate: 24.0 },
  { degree: 'mba', names: ['marshall school of business', 'usc marshall', 'marshall'], admitRate: 21.0 },
  { degree: 'mba', names: ['tepper school', 'carnegie mellon tepper', 'tepper'], admitRate: 23.0 },
  { degree: 'mba', names: ['london business school', 'lbs mba'], admitRate: 22.0 },
  { degree: 'mba', names: ['insead'], admitRate: 25.0 },
  { degree: 'mba', names: ['iese business school'], admitRate: 24.0 },
  { degree: 'mba', names: ['ie business school', 'ie mba'], admitRate: 30.0 },
  { degree: 'mba', names: ['hec paris mba', 'hec paris business', 'hec mba'], admitRate: 12.0 },
  { degree: 'mba', names: ['oxford said', 'oxford mba', 'saïd business school'], admitRate: 22.0 },
  { degree: 'mba', names: ['cambridge judge', 'judge business school', 'cambridge mba'], admitRate: 18.0 },
  { degree: 'mba', names: ['imperial business school', 'imperial mba'], admitRate: 30.0 },

  // ── Law ─────────────────────────────────────────────────────────────────────
  { degree: 'jd', names: ['yale law school', 'yale law'], admitRate: 6.9 },
  { degree: 'jd', names: ['harvard law school', 'harvard law'], admitRate: 7.7 },
  { degree: 'jd', names: ['stanford law school', 'stanford law'], admitRate: 4.1 },
  { degree: 'jd', names: ['columbia law school', 'columbia law'], admitRate: 10.7 },
  { degree: 'jd', names: ['nyu school of law', 'nyu law'], admitRate: 13.6 },
  { degree: 'jd', names: ['university of chicago law', 'chicago law'], admitRate: 14.5 },
  { degree: 'jd', names: ['penn carey law', 'university of pennsylvania law', 'penn law'], admitRate: 11.1 },
  { degree: 'jd', names: ['duke school of law', 'duke law'], admitRate: 17.4 },
  { degree: 'jd', names: ['northwestern pritzker law', 'northwestern law'], admitRate: 16.9 },
  { degree: 'jd', names: ['georgetown law', 'georgetown university law'], admitRate: 16.8 },
  { degree: 'jd', names: ['virginia school of law', 'uva law', 'university of virginia law'], admitRate: 17.9 },
  { degree: 'jd', names: ['cornell law school', 'cornell law'], admitRate: 18.3 },
  { degree: 'jd', names: ['vanderbilt law', 'vanderbilt university law'], admitRate: 26.1 },
  { degree: 'jd', names: ['ucla school of law', 'ucla law'], admitRate: 18.8 },
  { degree: 'jd', names: ['michigan law', 'university of michigan law'], admitRate: 22.3 },
  { degree: 'jd', names: ['ut austin school of law', 'texas law', 'university of texas law'], admitRate: 21.4 },
  { degree: 'jd', names: ['emory law', 'emory university school of law'], admitRate: 29.0 },
  { degree: 'jd', names: ['boston university school of law', 'bu law'], admitRate: 33.0 },
  { degree: 'jd', names: ['fordham law', 'fordham university school of law'], admitRate: 36.0 },
  { degree: 'jd', names: ['george washington law', 'gwu law'], admitRate: 33.0 },
  { degree: 'jd', names: ['notre dame law', 'notre dame law school'], admitRate: 25.0 },
  { degree: 'jd', names: ['wake forest law', 'wake forest university school of law'], admitRate: 42.0 },

  // ── Medical Schools ─────────────────────────────────────────────────────────
  { degree: 'md', names: ['harvard medical school', 'hms'], admitRate: 3.3 },
  { degree: 'md', names: ['johns hopkins school of medicine', 'johns hopkins medicine'], admitRate: 3.3 },
  { degree: 'md', names: ['stanford school of medicine', 'stanford medicine md'], admitRate: 2.2 },
  { degree: 'md', names: ['yale school of medicine', 'yale medicine md'], admitRate: 3.5 },
  { degree: 'md', names: ['columbia vagelos', 'columbia college of physicians', 'columbia medicine md'], admitRate: 3.4 },
  { degree: 'md', names: ['perelman school of medicine', 'penn medicine md', 'upenn medicine'], admitRate: 3.6 },
  { degree: 'md', names: ['ucsf school of medicine', 'ucsf medicine'], admitRate: 2.7 },
  { degree: 'md', names: ['duke school of medicine', 'duke medicine md'], admitRate: 3.0 },
  { degree: 'md', names: ['washington university school of medicine', 'washu medicine'], admitRate: 3.0 },
  { degree: 'md', names: ['northwestern feinberg', 'feinberg school of medicine'], admitRate: 4.0 },
];

const PLACES = [
  ['mba', /\bmba\b/], ['jd', /\b(?:jd|juris doctor)\b/], ['md', /\b(?:md|doctor of medicine)\b/],
  ['phd', /\bph ?d\b|\bdoctora|\bdphil\b/], ['llm', /\bll ?m\b|\bmaster of laws?\b/],
  ['undergraduate', /\bundergraduate\b|\bbachelor/],
  ['masters', /\b(?:msc|ms|ma|meng|mphil|mpp|mpa|mfa|mdes|mps|mim|mfin|masters?)\b/],
];
const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// The degree a text names. An executive or part-time MBA is not the full-time one.
export function degreeInText(text) {
  const said = plain(text);
  if (/\b(?:emba|executive mba|part time mba|online mba)\b/.test(said)) return 'emba';
  return PLACES.find(([, pattern]) => pattern.test(said))?.[0] || null;
}

const EXTRA = /\b(?:the|mba|jd|juris doctor|md|full time|two year|2 year|program|programme|undergraduate|admissions)\b/g;
const core = value => plain(value).replace(EXTRA, ' ').replace(/\s+/g, ' ').trim();
// "Harvard" for Harvard University. Not where the short name fits two colleges.
const TWO = new Set(['boston', 'washington', 'imperial']);
const short = name => name.replace(/ (?:university|college)$/, '');
const TABLE = KNOWN_RATES.map((entry) => {
  const names = entry.names.map(core);
  const brief = entry.degree === 'undergraduate' ? names.map(short).filter(name => !TWO.has(name)) : [];
  return { ...entry, names: new Set([...names, ...brief]) };
});
// "Harvard University - Computer Science" is Harvard. "Purdue - Fort Wayne" is
// another campus, so only a subject is dropped.
const SUBJECT = /\b(?:science|sciences|engineering|computing|computer|economics|business|finance|management|arts?|humanities|biology|chemistry|physics|math(?:s|ematics)?|statistics|data|psychology|history|english|literature|philosophy|politics|political|policy|government|international relations|sociology|anthropology|architecture|design|music|film|theat(?:er|re)|nursing|neuroscience|pre-?med|pre-?law|law|medicine|undeclared|undecided|bachelor|bsc?|ba|undergraduate|major)\b/i;
// Only the last part, and only while it is a subject: the campus stays.
const withoutSubject = (value) => {
  let text = String(value || '').trim();
  for (let turn = 0; turn < 4; turn += 1) {
    const last = text.match(/^(.+?)\s*\(([^()]*)\)$/) || text.match(/^(.+)(?:\s[-–—|]\s|[,:]\s*)([^,:]*?)$/);
    if (!last || !SUBJECT.test(last[2])) break;
    text = last[1].trim();
  }
  return text;
};
// What stands in brackets is dropped when it says nothing new, "(MIT)" or
// "(USA)", and kept when it names another campus.
const IDLE = /^\s*(?:[A-Z]{2,6}|U\.?S\.?A?\.?|UK|England|Scotland|United States|United Kingdom)\s*$/;
const plainCollege = value => withoutSubject(String(value || '').replace(/\(([^)]*)\)/g, (all, inside) => (IDLE.test(inside) ? ' ' : all)).replace(/\s+/g, ' '));

// The rate of exactly this school for exactly this degree, or null. `degree` is
// what the student is applying for, when the name itself does not say it.
export function lookupAdmitRate(schoolName, degree = null) {
  if (!schoolName) return null;
  const wanted = degreeInText(schoolName) || degree;
  const text = String(schoolName);
  const names = new Set([core(text), core(plainCollege(text))]);
  if (wanted !== 'undergraduate') names.add(core(text.replace(/\([^)]*\)/g, ' ')));
  // A school inside a university: "University of Pennsylvania (Wharton)".
  if (wanted !== 'undergraduate') for (const part of text.split(/[(),:]|\s[-–—|]\s/)) names.add(core(part));
  names.delete('');
  const found = TABLE.find(entry => (!wanted || entry.degree === wanted) && entry.names.size && [...names].some(name => entry.names.has(name)));
  return found ? { admitRate: found.admitRate, admitRateSource: RATE_SOURCE } : null;
}

// Every name this college goes by, so "Penn State" finds "Penn State University".
export function collegeNames(name) {
  const own = core(name);
  const bare = core(plainCollege(name));
  const known = key => key && TABLE.find(entry => entry.degree === 'undergraduate' && entry.names.has(key))?.names;
  return known(own) || known(bare) || new Set([own, bare].filter(Boolean));
}
export const isCollege = (name, names) => names.has(core(name));

export { KNOWN_RATES };
