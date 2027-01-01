// Reads a program out of a page address: "/courses/msc-data-science" is the MSc
// Data Science. Anything that does not plainly name a degree and a subject is
// dropped, because a wrong program is worse than a missing one.
import { fieldsOf } from '../../lib/catalog/fields.js';

const M = 'm', B = 'b', D = 'd';
const TOKEN = { msc: [M, 'MSc'], 'm-sc': [M, 'MSc'], meng: [M, 'MEng'], mphil: [M, 'MPhil'], mres: [M, 'MRes'], llm: [M, 'LLM'], 'll-m': [M, 'LLM'], mba: [M, 'MBA'], emba: [M, 'Executive MBA'], ma: [M, 'MA'], mpa: [M, 'MPA'], mpp: [M, 'MPP'], mph: [M, 'MPH'], mfa: [M, 'MFA'], mmus: [M, 'MMus'], mfin: [M, 'MFin'], mim: [M, 'MiM'], mst: [M, 'MSt'], mlitt: [M, 'MLitt'], march: [M, 'MArch'],
  mmath: [B, 'MMath'], mphys: [B, 'MPhys'], mchem: [B, 'MChem'], msci: [B, 'MSci'], bsc: [B, 'BSc'], 'b-sc': [B, 'BSc'], beng: [B, 'BEng'], 'b-eng': [B, 'BEng'], ba: [B, 'BA'], bba: [B, 'BBA'], llb: [B, 'LLB'], bmus: [B, 'BMus'], bfa: [B, 'BFA'], barch: [B, 'BArch'],
  phd: [D, 'PhD'], dphil: [D, 'DPhil'], dba: [D, 'DBA'], edd: [D, 'EdD'], engd: [D, 'EngD'],
  master: [M, "Master's"], masters: [M, "Master's"], mestrado: [M, "Master's"], bachelor: [B, "Bachelor's"], bachelors: [B, "Bachelor's"], grado: [B, "Bachelor's"], grau: [B, "Bachelor's"], licenciatura: [B, "Bachelor's"], doctorado: [D, 'PhD'], doctorate: [D, 'PhD'], doctoral: [D, 'PhD'], doutoramento: [D, 'PhD'] };
const PHRASE = [[/^(?:master|masters|master-s)-of-science(?:-msc)?-(?:in-)?/, 'msc'], [/^(?:master|masters)-of-arts(?:-ma)?-(?:in-)?/, 'ma'], [/^master-of-laws?(?:-llm)?-?(?:in-)?/, 'llm'], [/^master-(?:of|in)-business-administration/, 'mba'], [/^bachelor-of-science(?:-bsc)?-(?:in-)?/, 'bsc'], [/^bachelor-of-arts(?:-ba)?-(?:in-)?/, 'ba'], [/^bachelor-of-engineering(?:-beng)?-(?:in-)?/, 'beng'], [/^master-universitari[oa]?-(?:en|in)-/, 'master'],
  [/^(?:masters?|master-s)-(?:degree-|programme-|program-)?(?:in|of|en|em)-/, 'master'], [/^(?:bachelors?|bachelor-s)-(?:degree-|programme-|program-)?(?:in|of|en|em)-/, 'bachelor'], [/^(?:grado|grau)-(?:en|de|d)-/, 'grado'], [/^doctorado-en-/, 'phd'], [/^(?:licenciatura|mestrado|doutoramento)-(?:em|en)-/, null],
  [/-master-of-science(?:-msc|-m-sc)?$/, 'msc'], [/-master-of-arts(?:-ma|-m-a)?$/, 'ma'], [/-bachelor-of-science(?:-bsc|-b-sc)?$/, 'bsc'], [/-bachelor-of-arts(?:-ba|-b-a)?$/, 'ba'], [/-(?:m-sc)$/, 'msc'], [/-(?:b-sc)$/, 'bsc'], [/-(?:b-a)$/, 'ba'], [/-(?:m-a)$/, 'ma'], [/-(?:ll-m)$/, 'llm'], [/^(?:m-sc)-/, 'msc'], [/^(?:b-sc)-/, 'bsc']];
const TAIL = /-(?:hons|honours|full-?time|part-?time|distance|online|distance-learning|taught|degree|degrees|programme|program|course|en|eng|english|\d{1,6}|[a-z]\d{2,6}|[a-z]{1,2}\d{1,2}[a-z]?\d?|ft|pt|with-honours|20\d\d(?:-\d\d(?:\d\d)?)?)$/;
const BAD = /(?:^|-)(?:thes[ie]s|students?|information|info|apply|applying|application|applications|applicants?|admissions?|contact|team|faculty|graduates?|news|prof|professor|dr|scholarships?|handbook|open|webinar|interview|alumni|fees?|timetables?|defen[cs]e|defends?|faq|guide|project|projects|group|exam|exams|regulations?|funding|how|why|what|your|our|meet|welcome|about|overview|search|career|careers|testimonials?|stor(?:y|ies)|event|events|induction|requirements?|modules?|structure|curriculum|ranking|ranked|award|awards|awarded|wins?|new|launch(?:es|ed)?|supervisors?|position|positions|vacanc(?:y|ies)|opportunit(?:y|ies)|studentships?|candidates?|opleidingen|programmes|programs|courses|degrees|studies|index|home|page|brochure|dissertation|seminar|summer|preparation|pre|foundation|top-up|orientation|download|documents?|deadline|deadlines|registration|accreditation|class|classes|academic|calendar|workshop|conference|lecture|prize|day|days|week|archive|former|old|test|erasmus|exchange|visiting|trabajo|tfg|tfm|horarios?|profesorado|guias?|calendario|acceso|matricula|preinscripcion|plan|practicas|noticias|abschlussarbeiten|bewerbung|pruefungsordnung|modulhandbuch|ordnung|studienplan|starts|faculte|faculty|institute|department|syllabus|topics|contacts|updated|semesters?|paper|university|nc)(?:-|$)/;
const SMALL = new Set('and of in for the with to a an on by at et de la le les des du en y e und der die das für von em do da i del della di o van het'.split(' '));
const UPPER = new Set('ai hr it ict uk us usa eu tv vr bim gis tesol fmcg stem pgce cs nlp iot dna ux ui'.split(' '));
export const words = slug => slug.split('-').filter(Boolean).map((w, i) => (UPPER.has(w) ? w.toUpperCase() : i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');

const clean = (slug) => {
  let s = slug; for (let i = 0; i < 6; i += 1) { const next = s.replace(TAIL, ''); if (next === s) break; s = next; } return s;
};

// A folder that says the level: "/studies/masters/bioinformatics".
const FOLDER = [[/^(?:masters?|masters?-degrees?|masters?-(?:degree-)?(?:study-)?program(?:me)?s|master-studies|postgraduate-taught|mestrado(?:-integrado)?|masteruddannelser|kandidatuddannelser|kandidat|masteres?|posgrado)$/, M, "Master's"],
  [/^(?:bachelors?|bachelors?-degrees?|bachelors?-(?:degree-)?(?:study-)?program(?:me)?s|bachelor-studies|undergraduate|licenciatura|bacheloruddannelser|grados?)$/, B, "Bachelor's"], [/^(?:doutoramento|doctoral-(?:study-)?program(?:me)?s|phd-program(?:me)?s)$/, D, 'PhD']];
const OF = { science: 'Sc', arts: 'A', engineering: 'Eng', laws: 'L', law: 'L' };
// What the folders say when the page's own name does not: the level, and the
// subject from the link's words when they are only a name.
function readFolder(address, said = '') {
  let path; try { path = decodeURIComponent(new URL(address).pathname); } catch { return null; }
  path = path.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\.(?:s?html?|aspx?|php|jsp)$/, '').replace(/\/+$/, '');
  if (/\/(?:news|events?|people|staff|optagelse|admission-requirements|apply|efteruddannelse|im-studium|exchange[\w-]*)(?:\/|$)/.test(path)) return null;
  const parts = path.split('/').filter(Boolean); if (parts.length < 2) return null;
  while (parts.length > 2 && /^(?:overview|ueberblick|\d{4}|home)$/.test(parts.at(-1))) parts.pop();
  let leaf = parts.at(-1).replace(/^\d+-/, ''); let level; let degree;
  // "chemistry-master-of-science-hauptfach", but not a second or a school subject.
  const long = leaf.match(/^(.+)-(master|bachelor)-of-(science|arts|engineering|laws?)(?:-(?:hauptfach|monobachelor|kernfach|major|mono))?$/);
  const split = leaf.match(/^(bachelor|master)-1-(?:fach|subject)$/);
  if (long) { leaf = long[1]; level = long[2] === 'master' ? M : B; degree = long[3][0] === 'l' ? (level === M ? 'LLM' : 'LLB') : `${level === M ? 'M' : 'B'}${OF[long[3]]}`; }
  else if (split) { leaf = parts.at(-2); [level, degree] = split[1] === 'master' ? [M, "Master's"] : [B, "Bachelor's"]; }
  else {
    const above = /^(?:uddannelsesretninger|programmes|courses)$/.test(parts.at(-2)) ? parts.at(-3) || '' : parts.at(-2);
    [, level, degree] = FOLDER.find(([pattern]) => pattern.test(above)) || [];
  }
  if (!level || BAD.test(leaf) || /\d{3}|^(?:liste|interesse|studieliv|tuition|language|international|english|online|part-time|taught|research|a-z)/.test(leaf) || FOLDER.some(([pattern]) => pattern.test(leaf)) || leaf.split('-').length > 9) return null;
  const plainName = said && said.length < 90 && !/[!?:]|\.\s/.test(said) && !/hauptfach|monobachelor|kernfach|^https?|\b(?:read|learn|find|see|more)\b/i.test(said) ? said.replace(/\s*\((?:field of study|studienfach)\)/i, '') : '';
  const title = plainName && fieldsOf(plainName).length ? plainName : words(leaf); const fields = fieldsOf(title);
  return fields.length && title.length > 2 ? { title, level, degree, fields: fields.slice(0, 2) } : null;
}

export function readAddress(address, options = {}) { return readPage(address, options) || readFolder(address, options.said); }
function readPage(address, { english = false } = {}) {
  let path; try { path = decodeURIComponent(new URL(address).pathname); } catch { return null; }
  path = path.toLowerCase().replace(/\/index\.[a-z]+$|\.(?:s?html?|aspx?|php|jsp)$/g, '').replace(/\/+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^\/(?:cy|ga)\/|index\.php|undergraduate-20(?:1\d|2[0-5])|postgraduate-20(?:1\d|2[0-5])|\/(?:archive|archief|old|~)/.test(path)) return null;
  // Pages about people, projects, papers and committees name degrees too.
  if (/\/(?:[\w-]*members?|persons?|people|staff|team|[\w-]*alumni|experts?|quality|indicators|projects?|student-stories|infrastructures|dokumenti|documents?|thes[ie]s|exchange|veranstaltungen[\w-]*|pruefungsamt|lehrveranstaltungen|student-achievement-data|study-abroad|content|insights|topics)\//.test(path)) return null;
  const parts = path.split('/').filter(Boolean); if (!parts.length) return null;
  const years = new RegExp('^(?:20\\d\\d(?:-\\d{2,4})?|\\d+|full-?time|part-?time|september|january|home|overview)$');
  while (parts.length > 1 && years.test(parts.at(-1))) parts.pop();
  let leaf = clean(parts.at(-1).replace(/[_.+ ]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, ''));
  const yearly = /-20\d\d/.test(parts.at(-1)); const above = parts.slice(0, -1).join('/');
  if (BAD.test(leaf) || /\d{3}/.test(leaf)) return null;
  let found = null;
  for (const [pattern, token] of PHRASE) { const hit = leaf.match(pattern); if (hit) { found = token || hit[0].split('-')[0]; leaf = leaf.replace(pattern, ''); break; } }
  const bits = clean(leaf).split('-');
  if (!found) {
    const end = bits.length - 1;
    if (TOKEN[bits[0]]) found = bits.shift(); else if (TOKEN[bits[end]]) found = bits.pop();
    // "ba-hons-law", "llb-hons-law".
    while (bits[0] === 'hons' || bits[0] === 'in' || bits[0] === 'honours') bits.shift();
  }
  // A second degree word left over: "msc-phd-physics" keeps the first.
  while (bits.length && TOKEN[bits[0]] && bits[0] !== 'march') bits.shift();
  while (bits.length && TOKEN[bits.at(-1)]) bits.pop();
  let [level, degree] = TOKEN[found] || [];
  if (found === 'march' && yearly) return null;
  if (!found && english) {
    const last = parts.at(-2) || '';
    if (/^(?:courses?|a-z|subjects?|degrees?|masters?|masters-degrees?|masters-courses|taught|taught-(?:courses|degrees|programmes)|postgraduate(?:-taught)?(?:-courses)?|undergraduate(?:-courses|-degrees)?)$/.test(last)) {
      if (/postgraduate-taught|taught-postgraduate|masters?|taught/.test(above)) [level, degree] = [M, "Master's"];
      else if (/undergraduate|bachelor/.test(above) && !/postgraduate/.test(above)) [level, degree] = [B, "Bachelor's"];
    }
  }
  if (!level) return null;
  // Only a page for a degree, not for one person's research place.
  if (level === D && (!/course|programme|program|degree|stud(?:y|ies)|doctor|postgraduate|research-degrees/.test(above) || bits.length > 6)) return null;
  while (bits.length > 1 && /^(?:degree|programme|program|in|of|the|for|hons?|honours|integrated)$/.test(bits[0])) bits.shift();
  while (bits.length > 1 && /^(?:degree|programme|program|undergraduate|postgraduate|bachelor|major|syllabus|m|und|and|with|in|of|for|hons?|phd|dual|weeks)$/.test(bits.at(-1))) bits.pop();
  const subject = bits.join('-'); const named = degree === 'MBA' || degree === 'Executive MBA' || degree === 'LLM' || degree === 'LLB';
  if ((!subject && !named) || bits.length > 10 || (subject && subject.length < 3)) return null;
  const title = words(subject); const fields = fieldsOf(title);
  // "dina-dogan-mba" is a person. An MBA or LLM page names a subject or a format.
  if (named && subject && !fields.length && !/^(?:full-time|part-time|executive|global|international|online|one-year|european|weekend|flexible|general|advanced|the|dual|joint|double|evening|modular|accelerated|professional|senior|fast-track|blended)(?:-|$)/.test(subject)) return null;
  if (degree === 'MBA' || degree === 'Executive MBA') { if (!fields.includes('business')) fields.unshift('business'); } else if (degree === 'LLM' || degree === 'LLB') { if (!fields.includes('law')) fields.unshift('law'); }
  if (!fields.length || (degree === 'MArch' && !fields.includes('architecture'))) return null;
  return { title: title || (degree === 'LLM' || degree === 'LLB' ? 'Law' : 'Business Administration'), level, degree, fields: fields.slice(0, 2) };
}

// The same from a link on a course list: "Data Science, M.Sc." or "MA in History".
const SAID = [['Executive MBA', /\b(?:executive mba|emba)\b/i], ['MBA', /\bmba\b|master of business administration/i], ['LLM', /\bLL\.?\s?M\.?(?![a-z])|master of laws?\b/i], ['LLB', /\bLL\.?\s?B\.?(?![a-z])/i],
  ['MSc', /\bM\.?\s?Sc\.?(?![a-z])|\bmaster of science\b/i], ['MEng', /\bM\.?\s?Eng\.?(?![a-z])/], ['MPhil', /\bMPhil\b/i], ['MRes', /\bMRes\b/i], ['MPA', /\bMPA\b/], ['MPP', /\bMPP\b/], ['MPH', /\bMPH\b/], ['MFA', /\bMFA\b/],
  ['BSc', /\bB\.?\s?Sc\.?(?![a-z])|\bbachelor of science\b/i], ['BEng', /\bB\.?\s?Eng\.?(?![a-z])|\bbachelor of engineering\b/i], ['BBA', /\bBBA\b/], ['BA', /\bB\.?\s?A\.?(?![A-Za-z])|\bbachelor of arts\b/], ['MA', /\bM\.?\s?A\.?(?![A-Za-z])|\bmaster of arts\b/i],
  ['PhD', /\bPh\.?\s?D\.?(?![a-z])|\bDPhil\b|\bdoctora(?:te|l|do)(?: degree)?(?: program(?:me)?)?\b|\bdoutoramento\b/i], ["Master's", /\bmaster(?:['’]?s)?(?:[\s-]*(?:degree|stud(?:y|ies|ium)|universitario|universitari))?(?:[\s-]*(?:program(?:me)?|course))?\b|\bm[aá]ster\b|\bmestrado\b/i], ["Bachelor's", /\bbachelor(?:['’]?s)?(?:[\s-]*(?:degree|stud(?:y|ies|ium)))?(?:[\s-]*(?:program(?:me)?|course))?\b|\bgrado\b|\bgrau\b|\blicenciatura\b/i]];
const SAID_LEVEL = { LLB: B, BSc: B, BEng: B, BBA: B, BA: B, "Bachelor's": B, PhD: D };
export function readLink(address, text, options = {}) {
  const said = String(text || '').replace(/\s+/g, ' ').trim();
  const fallback = () => readAddress(address, { ...options, said });
  if (!said || said.length > 120 || /[!?]|\.\s\w{4}|\b(?:read|learn|find|see|view|explore|download|click|more)\b/i.test(said)) return fallback();
  const found = SAID.find(([, pattern]) => pattern.test(said));
  if (!found) return fallback();
  let rest = said; for (const [, pattern] of SAID) rest = rest.replace(new RegExp(pattern.source, pattern.flags.includes('i') ? 'gi' : 'g'), ' ');
  rest = rest.replace(/\((?:\s|hons?|honours|full[- ]time|part[- ]time|online|english|\d+\s*(?:ects|cp|credits?)|[/,&+-])*\)/gi, ' ').replace(/\bhons\b|\(\s*\)/gi, ' ').replace(/^(?:[\s,;:|/·–—-]|(?:degree|programme|program|in|of|en|em|de|d['’])\s)+/i, '').replace(/(?:[\s,;:|/·–—(-]|\s(?:in|of|degree|programme|program))+$/i, '').replace(/\s+/g, ' ').trim();
  const slug = rest.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const named = ['MBA', 'Executive MBA', 'LLM', 'LLB'].includes(found[0]);
  if (!rest && !named) return fallback();
  if (BAD.test(slug) || rest.split(' ').length > 11 || /\d{3}/.test(rest)) return null;
  const law = /LL/.test(found[0]); const fields = fieldsOf(rest);
  if (rest && !fields.length) return null;
  if (named && !fields.includes(law ? 'law' : 'business')) fields.unshift(law ? 'law' : 'business');
  return { title: rest ? rest[0].toUpperCase() + rest.slice(1) : law ? 'Law' : 'Business Administration', level: SAID_LEVEL[found[0]] || M, degree: found[0], fields: fields.slice(0, 2) };
}
