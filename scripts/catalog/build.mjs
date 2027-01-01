// Turns what the sources sent (kept in a cache folder) into data/catalog.json,
// the one file every degree type reads. Nothing is added from memory: a program
// is here because an official register or the university's own site lists it.
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fieldsOf } from '../../lib/catalog/fields.js';
import { readAddress, readLink } from './titles.mjs';
import { US_COLLEGES } from './checked/us-colleges.js';
import { EUROPE_BACHELORS } from './checked/europe-bachelors.js';
import { MBAS } from './checked/mbas.js';

export const COUNTRY = { us: 'USA', gb: 'UK', at: 'Austria', be: 'Belgium', bg: 'Bulgaria', hr: 'Croatia', cy: 'Cyprus', cz: 'Czech Republic', dk: 'Denmark', ee: 'Estonia', fi: 'Finland', fr: 'France', de: 'Germany', gr: 'Greece', hu: 'Hungary', ie: 'Ireland', it: 'Italy', lv: 'Latvia', lt: 'Lithuania', lu: 'Luxembourg', mt: 'Malta', nl: 'Netherlands', pl: 'Poland', pt: 'Portugal', ro: 'Romania', sk: 'Slovakia', si: 'Slovenia', es: 'Spain', se: 'Sweden' };
const LOCAL = { at: 'de', be: 'nl', bg: 'bg', hr: 'hr', cy: 'el', cz: 'cs', dk: 'da', ee: 'et', fi: 'fi', fr: 'fr', de: 'de', gr: 'el', hu: 'hu', it: 'it', lv: 'lv', lt: 'lt', lu: 'fr', nl: 'nl', pl: 'pl', pt: 'pt', ro: 'ro', sk: 'sk', si: 'sl', es: 'es', se: 'sv' };
const TOP = 100;
// Kinds of degree, as the matcher asks for them.
// b bachelor's, m master's, a MBA, e Executive MBA, l LLM, j JD, p public policy, d medical doctor, r doctorate.
const kindOf = (level, degree, title, fields) => {
  if (level === 'd') return 'r';
  if (level === 'b') return 'b';
  if (/^executive mba$/i.test(degree) || (/\bmba\b/i.test(`${degree} ${title}`) && /executive/i.test(title))) return 'e';
  if (/\bmba\b/i.test(degree) || /\bMBA\b|master of business administration|master in business administration/i.test(title)) return 'a';
  if (degree === 'LLM' || /\bLL\.?M\b/.test(title)) return 'l';
  if (/^MP[AP]$/.test(degree) || /\bpublic (?:policy|administration)\b/i.test(title)) return 'p';
  return 'm';
};

// Pages about a student, an event or the news name a degree but are not one.
const NOT_PROGRAM = /\/(?:[\w-]*(?:stories|testimonials?|newsroom)|news(?:-[\w-]+)?|blogs?|alumni|profiles|personen|aubg-today|employability|events?|case-stud\w+|[\w-]*(?:student|graduate|alumni)-(?:profiles?|voices|spotlights?|life))\//i;
const INTEGRATED = /\b(?:MEng|MSci|MMath\w*|MPhys\w*|MComp|MChem\w*|MBiol\w*|MPharm|MGeol\w*|MOptom|MPlan)\b|integrated master/i;
// A degree taken straight from school is a bachelor's to the person choosing,
// also when it ends in a master's: the address says so, or its letters do.
export function pageKind(url, title, kind, country) {
  const address = String(url || ''); if (NOT_PROGRAM.test(`${address}/`) || /reading-list/i.test(address)) return null;
  if (!['m', 'p', 'l'].includes(kind)) return kind;
  const at = address.replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/$/, ''); const last = at.split('/').pop(); const before = at.slice(0, at.length - last.length);
  if (/post-?grad|master|taught|\bpgt?\b/i.test(before)) return kind;
  if (/(?:^|\/|\.)(?:under-?grad|ug-?stud|ug\/|bachelor)/i.test(before)) return 'b';
  if (country !== 'gb') return kind;
  return /(?:^|[-_])(?:b(?:a|sc|eng)|ma|m(?:eng|sci|math|phys|comp|chem|biol))[-_](?:\w+[-_])*hons/i.test(last) || /(?:^|[-_])(?:msci|mmath|mphys|mcomp|mchem|mbiol|mpharm|meng)(?:[-_.]|$)/i.test(last) || INTEGRATED.test(title) ? 'b' : kind;
}

const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[łŁ]/g, 'l').replace(/ø/gi, 'o').replace(/ß/g, 'ss').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const key = value => plain(value).replace(/\b(?:the|of|de|di|degli|studi|la|le|les|du|des|d|l|in|w|im|sw|st|a|e|et|and|i|y|z|siedziba|stichting|main campus)\b/g, ' ').replace(/\biii\b/g, '3').replace(/\bii\b/g, '2').replace(/\blyon i\b/g, 'lyon 1').replace(/\s+/g, ' ').trim();
const host = url => { try { return new URL(/^https?:/.test(url) ? url : `https://${url}`).hostname.toLowerCase(); } catch { return ''; } };
const TWO = /\.(?:ac|co|edu|gov|org|gr|com|poznan|wroc|krakow|lublin|lodz|gda|torun|szczecin|katowice|olsztyn|bialystok|waw|kielce|radom|opole|rzeszow|bydgoszcz)\.[a-z]{2}$/;
const domain = url => { const bits = host(url).split('.'); return bits.slice(TWO.test(`.${bits.join('.')}`) ? -3 : -2).join('.'); };
const SCHOOL = /universi|univerz|uniwersytet|hochschule|college|school|escuela|[ée]cole|institute of (?:technology|art|science|management|education)|polit[eé]c|polytech|technolog|academy|akademi|insead|ESSEC|IMT|INSA|sciences po|karolinska|conservato|escola|istituto|scuola|panepistimio|seminary|erasmus|imperial|ISCTE|BI |LUISS|SDA|royal holloway|birkbeck|goldsmiths|SOAS|LUT|XAMK|JAMK|högskola|fachhochschule|FH /i;
const NOT_SCHOOL = /^(?:dublin institute of technology|national university of ireland|institute of technology,? (?:tralee|tallaght|blanchardstown))$|graduate school (?:of )?neuro|hospital|klinik|clinic|museum|library|research (?:cent|inst|council|group)|^institut f[uü]r|^institute (?:for|of) (?!technology|art|management|education|cancer)|academy of sciences|foundation|ministry|association|society|laborator|observator|zoo|high school|gymnas|secondary|nursery|consorti|network|federation|league|center for|centre for|faculty of|department|biocent|cancer|cnrs|inserm|max planck|fraunhofer|nhs|trust|\bhealth board|orchestra|agency|council|further education|erhvervsskole|universities$|bundesbank|bank of/i;

const tidyTitle = (value) => {
  let text = String(value || '').replace(/^(?:\s*(?:PgCert|PgDip|PGDip|MSc|MA|LLM|MBA|MRes|BA|BSc)?\s*\|)+/i, ' ').replace(/\s*\|\s*/g, ' ').replace(/^kierunek lekarski$/i, 'Medicine (kierunek lekarski)').replace(/[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]+/gu, ' ').replace(/\((?:[\s,;/-]|VZ|BB|TZ|FT|PT)*\)/g, ' ').replace(/\s*[-–]\s*in English\b/i, '').replace(/^(?:[\s:,-]|(?:master|bachelor)(?:['’]s)? program(?:me)?\b,?(?: in\b)?)+/i, '').replace(/^(?:programme|program) in /i, '').replace(/^[\s>*•»#-]+/, '').replace(/^honou?rs in /i, '').replace(/^parcours /i, '').replace(/_/g, ' ').replace(/^(?:mba|bachelorstudium|masterstudium|bacheloropleiding|masteropleiding) (?=\S{4})/i, '').replace(/\s+(?:vz|bb|ft|hauptfach|mega hauptfach|ein-fach|1-fach)$/i, '').replace(/^Law ((?:\S+ )+Law)$/, '$1').replace(/\s+(?:masters?|vollzeit|undergraduate|shtml|(?:bachelor of surgery )?teaching and learning)$/i, '').replace(/(?:\s-)+\s-\s/g, ' - ').replace(/\s+(?:year (?:one|two|three|four)|courses?|\d+s|\*+)\s*$/i, '').replace(/\(\s*,\s*(\d)/g, '($1').replace(/\s+/g, ' ').replace(/[\s.,;:*–-]+$/, '').trim();
  if (text.length > 4 && text === text.toUpperCase()) text = text[0] + text.slice(1).toLowerCase();
  return text[0] ? text[0].toUpperCase() + text.slice(1) : '';
};
const LOCAL_WORDS = {
  de: /\b(?:und|für|fuer|der|die|das|im|mit|auf|von|den|dem)\b|wissenschaft|(?:ik|ie|ung|kunde|wesen|recht|lehre|tik|istik|schaft)\b|deutsch|lehramt/i,
  nl: /\b(?:en|van|het|voor|de|der|een)\b|kunde\b|wetenschap|(?:ie|iek|recht|zorg|gogie)\b|opleiding|leraar|onderwijs/i,
  fr: /\b(?:et|de|des|du|la|le|les|en|aux?|pour)\b|é|è|ique\b/i, es: /\b(?:y|de|del|en|la|el|los|las|para)\b|ci[oó]n|(?:[ií]a|ica|idad)\b/i, pt: /\b(?:e|de|da|do|em|dos|das|para)\b|[cç][aã]o|(?:ia|ica|idade)\b/i,
  da: /\b(?:og|i|af|til|for)\b.*(?:en|er|ik|i)\b|ø|æ|å|videnskab/i, sv: /\b(?:och|inom|i|för|med)\b|programmet|å|ä|ö|vetenskap/i, fi: /ä|ö|tiede|(?:nen|inen|us|ja)\b/i,
};
const languageFrom = (title, code) => (LOCAL_WORDS[code]?.test(title) ? code : 'x');

// Words that make a longer name another university, not the same one.
const EITHER = /~ *(?:internacional|international|catolica|catholic|pontificia|politecnica|nord|autonoma|libre|abierta|online|distancia)|(?:internacional|international|catolica|catholique|catholic|pontificia|politecnica|polytechnique|autonoma|abierta|oberta|medical|nord|ecole|institut\w*|editorial|escuela|hospital) *~/;
// Names a register uses that no list of other names holds.
const ALIAS = { 'universidad politecnica de catalunya': 'Universitat Politècnica de Catalunya', 'universitat internacional valenciana': 'Valencian International University', 'universidad de lleida': 'Universitat de Lleida', 'universidad jaume i de castellon': 'Universitat Jaume I', 'universidad catolica san antonio': 'Universidad Católica San Antonio de Murcia', 'mondragon unibertsitatea': 'Mondragon University',
  'cy cergy paris universite': 'Université de Cergy-Pontoise', 'lyon i universite': 'Lyon 1 Université', 'institut catholique de lille': 'Université Catholique de Lille', 'facultes libres de l ouest': "Université Catholique de l'Ouest", 'saxion hogeschool': 'Saxion University of Applied Sciences', 'universita degli studi insubria varese como': 'University of Insubria', 'universita degli studi europea di roma': 'European University of Rome' };
// Colleges that merged: their pages belong to the university they became.
const MERGED = { 'atu.ie': ['Atlantic Technological University', 'Galway'], 'tus.ie': ['Technological University of the Shannon', 'Limerick'], 'setu.ie': ['South East Technological University', 'Waterford'], 'mtu.ie': ['Munster Technological University', 'Cork'], 'tudublin.ie': ['Technological University Dublin', 'Dublin'] };

export function build(cache) {
  // Nothing read yet counts as nothing found: the file keeps what it holds.
  const read = name => (existsSync(path.join(cache, name)) ? JSON.parse(readFileSync(path.join(cache, name), 'utf8')) : name.startsWith('openalex/') ? { results: [] } : []);
  const schools = []; const log = [];
  const used = new Set();
  const idOf = (name) => { const base = plain(name).replace(/ /g, '-').slice(0, 60); let id = base; let n = 2; while (used.has(id)) id = `${base}-${n++}`; used.add(id); return id; };

  // ── Universities of each country, most cited research first ──
  const owners = {};
  const lists = Object.fromEntries(Object.keys(COUNTRY).map(cc => [cc, read(`openalex/${cc}.json`).results]));
  for (const [cc, rows] of Object.entries(lists)) for (const row of rows) { const site = domain(row.homepage_url || ''); if (site) (owners[site] ||= []).push(cc); }
  const index = {};
  for (const cc of Object.keys(COUNTRY)) {
    const seen = new Set(); const found = [];
    for (const row of lists[cc]) {
      const name = row.display_name.trim(); const site = domain(row.homepage_url || '');
      if (!SCHOOL.test(name) || NOT_SCHOOL.test(name) || !site) continue;
      if (site.endsWith('.tr') || (owners[site].some(other => other !== cc) && !site.endsWith(`.${cc === 'gb' ? 'uk' : cc}`) && cc !== 'us')) continue;
      if (seen.has(site)) continue;
      seen.add(site);
      found.push({ cc, name: name.replace(/^Ollscoil na Gaillimhe – /, ''), names: [name, ...(row.display_name_alternatives || [])], site, home: `https://${host(row.homepage_url)}`, city: row.geo?.city || '', oa: row.id.split('/').pop(), child: (row.lineage || []).length > 1, programs: new Map() });
    }
    found.forEach((school, at) => { school.rank = at + 1; });
    index[cc] = found;
  }
  const finder = (cc) => {
    const names = new Map(); const sites = new Map();
    const own = index[cc].filter(school => !/\b(?:business|management) school\b/i.test(school.name));
    for (const school of index[cc]) names.set(key(school.name), names.get(key(school.name)) || school);
    for (const school of own) for (const name of school.names) if (!names.has(key(name))) names.set(key(name), school);
    for (const school of index[cc]) if (!sites.has(school.site)) sites.set(school.site, school);
    const held = new Map();
    return (name, url) => {
      const tag = `${name}|${url || ''}`; if (held.has(tag)) return held.get(tag);
      const k = key(ALIAS[plain(name)] || name);
      let school = names.get(k) || (url && sites.get(domain(url)));
      if (!school && k.length > 6) school = [...names].filter(([other, one]) => other.length > 9 && !/\b(?:business|management) school\b/i.test(one.name) && !EITHER.test(` ${k} `.replace(` ${other} `, ' ~ ')) && !EITHER.test(` ${other} `.replace(` ${k} `, ' ~ ')) && (` ${k} `.includes(` ${other} `) || ` ${other} `.includes(` ${k} `))).sort((a, b) => b[0].length - a[0].length)[0]?.[1];
      held.set(tag, school || null); return school || null;
    };
  };
  const add = (school, { title, level, degree = '', fields, lang, years = 0, url = '', source, graduates = 0, kind }) => {
    let clean = tidyTitle(title); const about = fields || fieldsOf(clean);
    if (/^\d+ years?$|[\p{L}]{33,}|^mastersin|^Tradepolicyand/iu.test(clean)) return false;
    if (!clean || clean.length < 3 || clean.length > 160 || !about.length) return false;
    const type = pageKind(url, `${title} ${degree}`, kind || kindOf(level, degree, clean, about), school.cc);
    if (!type) return false;
    if (/\b(?:minor|schakelprogramma|guidance|cohort|weitere informationen|fassung finden|studienangebot|studieren in|quereinstieg|supplementary)\b|^(?:zur?m? |teaching-related|ordnungen |verwaltungsablauf|online schnupper|yes i can|financial support|https?:)|\bcopy$|^(?:des cours|avec certification|senare del|enseignement section|education, section)/i.test(clean)) return false;
    if (type === 'e' && /^(?:global )?executive$/i.test(clean)) clean = `${clean} MBA`;
    if (type === 'l' && /^general$/i.test(clean)) clean = 'Law';
    const tag = `${type}|${plain(clean)}`;
    const before = school.programs.get(tag);
    // The same program twice: one in English and the one with an address win.
    if (before && !(before.lang !== 'en' && lang === 'en') && !(url && !before.url)) return false;
    school.programs.set(tag, { title: clean, kind: type, degree, fields: about.slice(0, 2), lang, years, url: url || before?.url || '', source, graduates });
    return true;
  };
  // A person's page reads as a program when their name stands before the degree:
  // two words no other title uses, then a title the same school has.
  const dropPeople = () => {
    const seen = {};
    for (const list of Object.values(index)) for (const school of list) for (const word of new Set([...school.programs.values()].flatMap(item => plain(item.title).split(' ')))) seen[word] = (seen[word] || 0) + 1;
    for (const list of Object.values(index)) for (const school of list) {
      const titles = new Set([...school.programs.values()].map(item => plain(item.title)));
      for (const [tag, item] of school.programs) {
        const parts = plain(item.title).split(' ');
        if ([2, 3, 4].some(at => parts.length > at && seen[parts[0]] < 3 && seen[parts[1]] < 4 && titles.has(parts.slice(at).join(' ')))) school.programs.delete(tag);
      }
    }
  };
  const missing = {}; const miss = (cc, name) => { ((missing[cc] ||= {})[name] = (missing[cc][name] || 0) + 1); };

  // ── USA: College Scorecard ──
  const usFind = finder('us'); const us = [];
  const ofName = new Map(US_COLLEGES.map(college => [`${plain(college.name)}|${college.location}`, college]));
  const bySite = new Map(US_COLLEGES.filter(college => college.url).map(college => [`${host(college.url).replace(/^www\./, '')}|${college.location}`, college]));
  const LEVEL = { 3: ['b', "Bachelor's"], 5: ['m', "Master's"], 6: ['d', 'Doctorate'], 7: ['x', ''] };
  const SPECIAL = { '5-5202': ['a', 'Business administration and management (MBA and similar)'], '5-2202': ['l', 'Advanced law (LLM and similar)'], '5-4404': ['p', 'Public administration (MPA and similar)'], '5-4405': ['p', 'Public policy (MPP and similar)'], '7-2201': ['j', 'Law (JD)'], '7-5112': ['d', 'Medicine (MD or DO)'] };
  for (const file of (existsSync(path.join(cache, 'scorecard')) ? readdirSync(path.join(cache, 'scorecard')) : []).filter(name => name.endsWith('.json'))) {
    for (const row of read(`scorecard/${file}`).results || []) {
      const site = row['school.school_url'] || '';
      if (!row['school.name'] || us.some(school => school.unit === row.id)) continue;
      const location = `${row['school.city']}, ${row['school.state']}`;
      const college = bySite.get(`${host(site).replace(/^www\./, '')}|${location}`) || ofName.get(`${plain(row['school.name'])}|${location}`);
      const known = usFind(row['school.name'], site);
      const sameCity = known && plain(known.city) === plain(row['school.city']) ? known : null;
      const school = { cc: 'us', unit: row.id, name: college?.name || row['school.name'].replace(/[- ]Main Campus$/, ''), city: row['school.city'], state: row['school.state'], home: site ? `https://${host(site)}` : '', rank: sameCity?.rank || 0, rate: college?.rate ?? null, programs: new Map() };
      for (const item of row['latest.programs.cip_4_digit'] || []) {
        const level = LEVEL[item.credential?.level]; if (!level) continue;
        const counts = item.counts || {}; const graduates = Math.max(counts.ipeds_awards1 || 0, counts.ipeds_awards2 || 0);
        if (!graduates) continue;
        const special = SPECIAL[`${item.credential.level}-${item.code}`];
        if (level[0] === 'x' && !special) continue;
        const title = special?.[1] || item.title.replace(/\.$/, '').replace(/, (?:General|Other)$/, '').replace(/, General\b/, '');
        add(school, { title, level: level[0], degree: level[1], kind: special?.[0], lang: 'en', graduates, source: 'scorecard', ...(special ? { fields: { a: ['business'], e: ['business'], l: ['law'], j: ['law'], d: ['medicine'], p: fieldsOf(title) }[special[0]] } : {}) });
      }
      if (school.programs.size) us.push(school);
    }
  }
  index.us = us;

  // ── Netherlands: DUO ──
  let find = finder('nl');
  for (const row of read('registers/nl.json')) {
    const grade = { 'WO-BA': 'b', 'HBO-BA': 'b', 'WO-MA': 'm', 'HBO-MA': 'm' }[row.NIVEAU];
    if (!grade || (row.EINDDATUM && row.EINDDATUM < new Date().toISOString())) continue;
    const school = find(row.ONDERWIJSAANBIEDER_NAAM, row.WEBSITE); if (!school) { miss('nl', row.ONDERWIJSAANBIEDER_NAAM); continue; }
    const named = row.INTERNATIONALE_NAAM && row.INTERNATIONALE_NAAM !== '-' ? row.INTERNATIONALE_NAAM : row.EIGENNAAM_ENGELS || row.NAAM_LANG;
    add(school, { title: named.replace(/^[MB] /, ''), level: grade, degree: grade === 'm' ? "Master's" : "Bachelor's", lang: row.VOERTAAL === 'ENG' ? 'en' : 'nl', years: row.STUDIELAST ? row.STUDIELAST / 60 : 0, url: /^https?:/.test(row.WEBSITE || '') && host(row.WEBSITE) && row.WEBSITE.length < 180 ? row.WEBSITE : '', source: 'duo' });
  }
  // ── Italy: Universitaly ──
  find = finder('it'); const seenIt = new Set();
  for (const row of read('registers/it.json')) {
    if (seenIt.has(row.id)) continue; seenIt.add(row.id);
    const school = find(row.nomeStruttura.replace(/^Alma Mater Studiorum - /, ''), row.url); if (!school) { miss('it', row.nomeStruttura); continue; }
    const type = row.tipoLaurea?.descrizione || ''; const level = /magistrale$/i.test(type) && !/unico/i.test(type) ? 'm' : 'b';
    add(school, { title: row.nomeCorsoEn || row.nomeCorso, level, degree: level === 'm' ? "Master's" : /unico/i.test(type) ? 'Single-cycle degree' : "Bachelor's", lang: row.lingua === 'EN' ? 'en' : row.lingua === 'mu' ? 'x' : 'it', years: row.durataAnni || 0, url: /^https?:/.test(row.url || '') ? row.url : '', source: 'universitaly' });
  }
  // ── Poland: RAD-on ──
  find = finder('pl'); const plSite = new Map(read('registers/pl_inst.json').map(row => [plain(row.name), row.www]));
  for (const row of read('registers/pl.json')) {
    const name = row.mainInstitutionName || row.leadingInstitutionName;
    const school = find(name, plSite.get(plain(name))); if (!school) { miss('pl', name); continue; }
    const level = /drugiego/.test(row.levelName) ? 'm' : /pierwszego|jednolite/.test(row.levelName) ? 'b' : null; if (!level) continue;
    const runs = row.inst.filter(item => item.statusName === 'prowadzone'); const english = runs.find(item => item.languageCode === 'eng');
    const run = english || runs.find(item => item.languageCode === 'pol') || runs[0]; if (!run) continue;
    add(school, { title: run.courseName || row.courseName, level, degree: level === 'm' ? "Master's" : /jednolite/.test(row.levelName) ? 'Single-cycle degree' : "Bachelor's", fields: fieldsOf(`${run.courseName} ; ${row.courseName}`), lang: english ? 'en' : run.languageCode === 'pol' ? 'pl' : 'x', years: Number(run.numberOfSemesters) / 2 || 0, source: 'radon' });
  }
  // ── Finland: Opintopolku ──
  find = finder('fi'); const inEnglish = new Set(read('registers/fi_en.json')); const seenFi = new Set();
  const rowsFi = read('registers/fi.json').sort((a, b) => (a._t === 'yo') - (b._t === 'yo'));
  for (const row of rowsFi) {
    if (seenFi.has(row.oid)) continue; seenFi.add(row.oid);
    const raw = row.nimi?.en || row.nimi?.fi || row.nimi?.sv || ''; if (!raw) continue;
    let level = { amk: 'b', kandi: 'b', 'kandi-ja-maisteri': 'b', 'amk-ylempi': 'm', maisteri: 'm', tohtori: 'd' }[row._t] || (/doctor|tohtori/i.test(raw) ? 'd' : /bachelor|kandidaat/i.test(raw) ? 'b' : /master|maisteri/i.test(raw) ? 'm' : null);
    if (!level) continue;
    if (/ylempi/i.test(raw)) level = 'm';
    const title = raw.replace(/\s*\((?:\d[^)]*)\)/g, '').replace(/,?\s*(?:(?:bachelor|master|doctor)(?:['’]?s)?\b[^,]*|(?:kandidaatti|maisteri|tohtori)[^,]*)(?:,|$)/gi, ',').replace(/^[,\s]+|[,\s]+$/g, '') || raw;
    const names = [...new Set((row.toteutukset || []).flatMap(item => [item.oppilaitosNimi?.en, item.oppilaitosNimi?.fi]).filter(Boolean))];
    const school = names.map(name => find(name)).find(Boolean); if (!school) { miss('fi', names[0]); continue; }
    add(school, { title, level, degree: { b: "Bachelor's", m: "Master's", d: 'PhD' }[level], fields: fieldsOf(raw), lang: inEnglish.has(row.oid) ? 'en' : 'fi', url: `https://opintopolku.fi/konfo/en/koulutus/${row.oid}`, source: 'opintopolku' });
  }
  // ── Sweden: Susa-navet ──
  find = finder('se');
  const say = (value, lang) => value?.strings?.find(item => item.lang === lang)?.value || '';
  const provider = new Map(Object.values(read('registers/se_prov.json')).flat().filter(row => row?.content).map(row => [row.content.identifier.split('.').at(-1), say(row.content.name, 'eng') || say(row.content.name, 'swe')]));
  const provUrl = new Map(Object.values(read('registers/se_prov.json')).flat().filter(row => row?.content).map(row => [row.content.identifier.split('.').at(-1), row.content.url?.urls?.[0]?.value || '']));
  for (const row of read('registers/se.json')) {
    if (row.conf !== 'program') continue;
    const code = row.id.split('.')[2]; const school = find(provider.get(code) || code, provUrl.get(code)); if (!school) { miss('se', provider.get(code) || code); continue; }
    const swe = say(row.title, 'swe'); const eng = say(row.title, 'eng') || swe; const steps = (row.level || []).map(item => item.code);
    const level = steps.includes('forskar') ? 'd' : steps.length && steps.every(step => step === 'avancerad') ? 'm' : steps.length ? 'b' : null; if (!level) continue;
    const title = eng.replace(/\s*\((?:[^)]*(?:program|master|bachelor|degree|credit)[^)]*)\)/gi, '').replace(/,?\s*(?:master|bachelor)(?:['’]s)?(?:\s+(?:degree\s+)?program(?:me)?)?(?:\s*\(.*)?$/i, '').replace(/^(?:master|bachelor)(?:['’]s)?\s+(?:degree\s+)?program(?:me)?\s+(?:in|of)\s+/i, '').replace(/,?\s*\d+\s*(?:hp|credits|ects)\b.*$/i, '');
    add(school, { title: title || eng, level, degree: { b: "Bachelor's", m: "Master's", d: 'PhD' }[level], lang: swe === eng || /\b(?:master|bachelor)['’]s\b|programme\b/i.test(swe) ? 'en' : level === 'b' ? 'sv' : 'x', years: row.credits?.credits ? row.credits.credits / 60 : 0, url: row.url?.urls?.[0]?.value || '', source: 'susa' });
  }
  // ── France: Mon Master and Parcoursup ──
  find = finder('fr'); const frSites = new Map();
  const bare = name => name.replace(/\s*[-–(].*?(?:campus|site|\(|\d{2,3}\)).*$/i, '').trim();
  const bach = read('registers/fr_bach.json'); for (const row of bach) if (row.etab_url) frSites.set(bare(row.etab_nom), row.etab_url);
  for (const row of read('registers/fr_master.json')) {
    const school = find(row.eta_nom, frSites.get(row.eta_nom)); if (!school) { miss('fr', row.eta_nom); continue; }
    const track = tidyTitle(row.parcours); const mention = tidyTitle(row.mention);
    const title = track && plain(track) !== plain(mention) && !/^(?:parcours|tronc|non|sans|m1|general)/i.test(track) ? `${mention}: ${track}` : mention;
    add(school, { title: title.slice(0, 158), level: 'm', degree: "Master's", fields: fieldsOf(title).length ? fieldsOf(title) : fieldsOf(row.secteur_disci_lib), lang: /\b(?:in english|taught in english|english track)\b/i.test(title) ? 'en' : LOCAL_WORDS.fr.test(track || mention) ? 'fr' : 'x', years: 2, source: 'monmaster' });
  }
  for (const row of bach) {
    const school = find(bare(row.etab_nom), row.etab_url); if (!school) { miss('fr', row.etab_nom); continue; }
    const title = String(row.nm?.[0] || row.fl?.[0] || '').replace(/^(?:Licence|BUT|Bachelor)[^-–]*[-–]\s*/i, '').split(/\s[-–]\s/).filter((part, at, all) => all.indexOf(part) === at).slice(-1)[0];
    add(school, { title, level: 'b', degree: "Bachelor's", fields: fieldsOf(row.nm?.[0] || title), lang: 'fr', years: 3, url: row.fiche || '', source: 'parcoursup' });
  }
  // ── Spain: RUCT ──
  find = finder('es');
  for (const row of read('registers/es.json')) {
    const school = find(row.university.replace(/ Mare Nostrum| Madrid$/, '')); if (!school) { miss('es', row.university); continue; }
    const title = row.title.replace(/\s+por\s+(?:la|el|las|los|l['’])\s.*$/i, '').replace(/^(?:Graduad[oa](?: o Graduad[oa])?|Grado|Programa (?:Oficial )?de Doctorado(?: Interuniversitario)?|M[aá]ster(?: Universitario)?(?: Erasmus Mundus)?)\s+(?:en|in)\s+/i, '').split(' / ').at(-1);
    const level = { G: 'b', M: 'm', D: 'd' }[row.type];
    add(school, { title, level, degree: { b: "Bachelor's", m: "Master's", d: 'PhD' }[level], fields: fieldsOf(row.title.replace(/\s+por\s+.*$/i, '')), lang: languageFrom(title, 'es') === 'es' ? 'es' : 'x', url: row.code ? `https://www.educacion.gob.es/ruct/estudio.action?codigoCiclo=${level === 'd' ? 'RD' : 'SC'}&codigoTipo=${row.type}&CodigoEstudio=${row.code}&actual=estudios` : '', source: 'ruct' });
  }
  // ── Everywhere else: the page lists universities publish themselves ──
  const merged = new Map(); const gone = new Set();
  const ownerOf = (school, url) => {
    const site = domain(url); if (site === school.site) return MERGED[site] ? mergedFor(school, site) : school;
    if (MERGED[site]) { gone.add(school); return mergedFor(school, site); }
    return index[school.cc].find(other => other.site === site) || (/\.(?:com|org|info|eu|net|[a-z]{2})$/.test(site) && !(owners[site]) ? school : null);
  };
  const mergedFor = (school, site) => {
    if (!merged.has(site)) {
      const same = index[school.cc].find(other => other.name === MERGED[site][0]) || { cc: school.cc, name: MERGED[site][0], names: [], site, home: `https://www.${site}`, city: MERGED[site][1], fixed: true, rank: school.rank, programs: new Map() };
      if (!index[school.cc].includes(same)) index[school.cc].push(same);
      same.city ||= MERGED[site][1]; same.rank = Math.min(same.rank, school.rank); merged.set(site, same);
    }
    return merged.get(site);
  };
  const sites = existsSync(path.join(cache, 'sites')) ? readdirSync(path.join(cache, 'sites')) : [];
  const ofWork = new Map(Object.values(index).flat().filter(school => school.oa).map(school => [school.oa, school]));
  for (const file of sites) {
    const row = read(`sites/${file}`); const school = ofWork.get(file.replace(/^..-|\.json$/g, ''));
    if (!school || ['us', 'nl', 'it', 'pl', 'fi', 'se', 'fr', 'es'].includes(school.cc)) continue;
    const english = ['gb', 'ie', 'mt'].includes(school.cc);
    for (const url of row.urls || []) {
      const program = readAddress(url, { english }); const owner = program && ownerOf(school, url); if (!owner) continue;
      add(owner, { ...program, lang: english ? 'en' : languageFrom(program.title, LOCAL[school.cc]), url, source: 'site' });
    }
  }
  const ofName2 = new Map(Object.values(index).flat().filter(school => school.oa).map(school => [`${school.cc}|${school.names[0]}`, school]));
  if (existsSync(path.join(cache, 'lists'))) for (const file of readdirSync(path.join(cache, 'lists'))) {
    const row = read(`lists/${file}`); const school = ofName2.get(`${file.slice(0, 2)}|${row.name}`);
    if (!school || ['us', 'nl', 'it', 'pl', 'fi', 'se', 'fr', 'es'].includes(school.cc)) continue;
    const english = ['gb', 'ie', 'mt'].includes(school.cc);
    for (const [url, text] of row.links || []) {
      const program = readLink(url, text, { english }); const owner = program && ownerOf(school, url); if (!owner) continue;
      add(owner, { ...program, lang: english ? 'en' : languageFrom(program.title, LOCAL[school.cc]), url, source: 'site' });
    }
  }

  dropPeople();
  for (const cc of Object.keys(COUNTRY)) {
    const kept = cc === 'us' ? index.us : index[cc].filter(school => !gone.has(school)).sort((a, b) => a.rank - b.rank).slice(0, TOP);
    for (const school of kept) schools.push({ id: idOf(school.name), name: school.name, country: COUNTRY[cc], home: school.home, rank: school.rank || 0, location: cc === 'us' ? `${school.city}, ${school.state}` : [school.city === COUNTRY[cc] ? '' : school.city, COUNTRY[cc]].filter(Boolean).join(', '), programs: [...school.programs.values()] });
  }
  for (const [cc, names] of Object.entries(missing)) log.push(`${cc}: not in the top list: ${Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, n]) => `${name} ${n}`).join('; ')}`);
  return { schools, log };
}

// ── One file ──
// Titles, degrees and so on are kept once each, and a program points to them.
export function pack(schools) {
  const lists = { sources: [], titles: [], degrees: [], fields: [], langs: [], entries: [''] }; const maps = { entries: new Map([['', 0]]) };
  const at = (list, value) => { const map = maps[list] ||= new Map(); if (!map.has(value)) { map.set(value, lists[list].length); lists[list].push(value); } return map.get(value); };
  const rows = schools.map(school => ({ id: school.id, n: school.name, c: school.country, l: school.location, u: school.home, r: school.rank, p: school.programs.map((item) => {
    const row = [at('titles', item.title), item.kind, at('degrees', item.degree), item.fields.map(field => at('fields', field)), at('langs', item.lang), at('sources', item.source), Math.round(item.years * 10) / 10 || 0, item.graduates || 0, school.home && item.url.startsWith(school.home) ? item.url.slice(school.home.length) : item.url, at('entries', item.entry || '')];
    while (row.length > 6 && !row.at(-1)) row.pop();
    return row;
  }) }));
  return { v: 1, built: new Date().toISOString().slice(0, 10), ...lists, schools: rows, colleges: US_COLLEGES, courses: EUROPE_BACHELORS, mbas: MBAS };
}
export const unpack = file => file.schools.map(({ id, n, c, l, u, r, p }) => ({ id, name: n, country: c, location: l, home: u, rank: r, programs: p.map(([title, kind, degree, fields, lang, source, years = 0, graduates = 0, url = '', entry = 0]) => ({ title: file.titles[title], kind, degree: file.degrees[degree], fields: fields.map(at => file.fields[at]), lang: file.langs[lang], source: file.sources[source], years, graduates, url: !url || /^https?:/.test(url) ? url : `${u}${url}`, ...(entry ? { entry: file.entries[entry] } : {}) })) }));

const programsIn = (schools, country) => schools.reduce((sum, school) => sum + (school.country === country ? school.programs.length : 0), 0);
// A country that comes back much smaller was not read properly: what the file
// already holds for it stays.
export function keepWhatIsMissing(fresh, held, least = 0.8) {
  const kept = [];
  const schools = Object.values(COUNTRY).flatMap((country) => {
    const before = programsIn(held, country); const after = programsIn(fresh, country);
    if (after >= before * least) return fresh.filter(school => school.country === country);
    kept.push(`${country}: kept ${before} programs, this time only ${after} were found`);
    return held.filter(school => school.country === country);
  });
  return { schools, kept };
}
// What each program asks for, by its page. A page that was not read this time
// keeps what the file already says.
export function withEntry(schools, asked = {}, held = []) {
  const before = new Map(held.flatMap(school => school.programs).filter(item => item.entry).map(item => [item.url, item.entry]));
  return schools.map(school => ({ ...school, programs: school.programs.map(({ entry: _old, ...item }) => {
    const entry = item.url ? asked[item.url] ?? before.get(item.url) : '';
    return entry ? { ...item, entry } : item;
  }) }));
}
export const countOf = (schools) => {
  const count = {};
  for (const school of schools) {
    const c = count[school.country] ||= { schools: 0, withPrograms: 0, programs: 0 }; c.schools += 1; c.withPrograms += school.programs.length > 0; c.programs += school.programs.length;
    for (const item of school.programs) c[item.kind] = (c[item.kind] || 0) + 1;
  }
  return count;
};

export function write(cache, out) {
  const made = build(cache);
  const held = existsSync(out) ? unpack(JSON.parse(readFileSync(out, 'utf8'))) : [];
  const { schools, kept } = keepWhatIsMissing(made.schools, held);
  const asked = existsSync(path.join(cache, 'entry', 'gb.json')) ? JSON.parse(readFileSync(path.join(cache, 'entry', 'gb.json'), 'utf8')) : {};
  const file = pack(withEntry(schools, asked, held));
  // One school a line, so a change shows up as a change to that school.
  const big = ['schools', 'colleges', 'courses', 'mbas'];
  const head = Object.entries(file).filter(([name]) => !big.includes(name)).map(([name, value]) => `${JSON.stringify(name)}:${JSON.stringify(value)}`);
  const body = big.map(name => `${JSON.stringify(name)}:[\n${file[name].map(row => JSON.stringify(row)).join(',\n')}\n]`);
  const text = `{\n${[...head, ...body].join(',\n')}\n}\n`;
  writeFileSync(`${out}.new`, text); renameSync(`${out}.new`, out);
  return { count: countOf(schools), before: countOf(held), kept, log: made.log, size: text.length };
}
