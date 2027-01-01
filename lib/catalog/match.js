// Matches a person to the school data. What they ruled out or cannot pay is
// decided first; only then are schools put in order. A limit is never loosened
// without saying so, and a figure we do not hold is said, not guessed.
// A famous name earns nothing here.
import { LEVELS, VERY_OPEN, schoolLevel, studentFigures } from '../level.js';
import { excludedFrom, placeOf, spoken, statedPlaces } from '../exclusions.js';
import { EXACT, GOAL_NAME, NAMED, NEAR, SUBJECT_COUNT, TITLE, WIDER, goalsOf, subjectName, subjectsOf } from './subjects.js';
import { inUsd } from './money.js';
import { CLOSE, FIELD_KEYS, keyWords, MEDICINE, bandOf, namedFields, takeTurns } from './fields.js';
import { LOCAL, languageCodes, languageName } from './data.js';
import { CATALOG_TAG } from '../study-limits.js';
import { onOlderGmatScale } from '../test-scores.js';
import { asksOf, closeness, demandOf, readinessNotes, readinessOf } from './readiness.js';

export { CATALOG_TAG };
const SIGN = { USD: '$', EUR: '€', GBP: '£', CAD: 'CA$', AUD: 'A$', SGD: 'S$', HKD: 'HK$', ILS: '₪', INR: '₹' };
export const money = (amount, currency) => (SIGN[currency] ? `${SIGN[currency]}${Number(amount).toLocaleString('en-US')}` : `${Number(amount).toLocaleString('en-US')} ${currency}`);
const SIZES = ['small', 'medium', 'large'];
export const sizeOf = students => (students == null ? null : students < 5000 ? 'small' : students < 15000 ? 'medium' : 'large');
const WANT = 12;

// A degree that leads to one profession is not answered with a neighbor of it.
const STRICT = new Set(['medicine', 'nursing', 'dentistry', 'pharmacy', 'veterinary', 'law', 'architecture']);
// "Game technologies" is no answer to engineering.
const offEngineering = (title, field) => field === 'engineering' && !/engineer|ingeni|ingegn|inżyn|technik|maschinenbau/i.test(title);
const saidIn = (title, said) => said.filter(word => title.toLowerCase().includes(word)).length;
// The course or subject a school would be chosen for.
function subjectOf(school, wanted, fields = [], spoke = null, said = []) {
  // Courses say what they are about themselves. One with a checked price comes
  // first, then English, then one whose teaching language has to be checked.
  if (school.courses?.[0]?.fields && fields.length) {
    for (const field of fields) {
      const fit = school.courses.filter(item => item.fields.includes(field) && (field !== 'medicine' || MEDICINE.test(item.title)) && !(field === 'nursing' && /\b(?:dental|veterinary)\b/i.test(item.title)) && (!item.lang || !spoke || spoke.has(item.lang)));
      const worth = item => 3 * saidIn(item.title, said) + (item.cost ? 4 : 0) + (item.fields[0] === field ? 3 : 0) + (!item.lang || item.lang === 'en' ? 2 : 0) + (item.source ? 1 : 0) - (offEngineering(item.title, field) ? 6 : 0) - item.title.length / 200;
      const course = fit.sort((a, b) => worth(b) - worth(a))[0];
      if (course) return { key: wanted[0] || field, course, field };
    }
    if (!wanted.length || fields.some(field => STRICT.has(field))) return null;
  }
  for (const key of wanted) {
    if (school.subjects?.[key]) return { key, graduates: school.subjects[key] };
    const near = NEAR[key]?.find(item => school.subjects?.[item]);
    if (near) return { key: near, near: true, wanted: key, graduates: school.subjects[near] };
    const course = school.courses?.find(item => !item.listed && [key, ...(WIDER[key] || [])].includes(item.subject) && (item.subject === key || !NAMED[key] || NAMED[key].test(item.title)))
      || (TITLE[key] && school.courses?.find(item => !item.listed && item.subject === 'engineering' && TITLE[key].test(item.title)));
    if (course) return { key, course };
  }
  return null;
}

// Yearly for a first degree, the whole program for an MBA.
function costOf(school, course) {
  const fee = course?.cost || school.cost;
  return fee?.amount ? fee : null;
}

// 'inside', 'tight', 'over', or 'unknown'.
function budgetSide(cost, years, budget) {
  if (!budget?.amount) return { side: 'none' };
  if (!cost) return { side: 'unknown' };
  const spend = inUsd(budget.amount, budget.currency);
  let price = inUsd(cost.amount, cost.currency);
  const per = budget.per || cost.per;
  if (per !== cost.per) {
    // One year alone can already be more than the whole budget.
    if (!years) return { side: per === 'total' && price > spend ? 'over' : 'unknown' };
    price = per === 'total' ? price * years : price / years;
  }
  if (!spend || !price) return { side: 'unknown' };
  const margin = 1 - price / spend;
  // Tuition that leaves little for rent and food fits the budget in name only.
  return { side: price > spend ? 'over' : cost.kind !== 'all' && margin < 0.2 ? 'tight' : 'inside', margin };
}

const costLine = (cost, mba) => {
  const amount = money(cost.amount, cost.currency);
  if (mba) return cost.per === 'year' ? `Tuition ${amount} a year. Living costs are extra.` : `Tuition ${amount} for the whole program. Living costs are extra.`;
  return cost.kind === 'all' ? `About ${amount} a year with housing, before aid${cost.outside ? ', if you come from outside the state' : ''}.` : `Tuition ${cost.from ? 'from ' : ''}${amount} a year. Living costs are extra.`;
};
const YEARS = { 1: 'One year', 1.5: 'A year and a half', 2: 'Two years', 3: 'Three years', 4: 'Four years' };
export const lengthLine = (years, months) => (years > 4 && Number.isInteger(years) ? `${years} years long.` : months && !YEARS[months / 12] ? `${months} months long.` : YEARS[years] ? `${YEARS[years]} long.` : '');

const wantsAid = profile => /aid|scholarship/i.test(String(profile.affordabilityPreference || ''));

function read(school, profile, wishes, figures) {
  const { mba, subjects, goals, fields, spoke, said } = wishes;
  const taught = mba ? null : subjectOf(school, subjects, fields, spoke, said);
  const course = taught?.course || null;
  // With no subject to go by, the lowest yearly price the school gives.
  const lowest = !course && !mba && school.courses ? school.courses.filter(item => item.cost).sort((a, b) => a.cost.amount - b.cost.amount)[0] : null;
  const cost = lowest ? { ...lowest.cost, from: true } : costOf(school, course);
  const years = school.months ? school.months / 12 : course?.years || (mba ? null : school.years || null);
  // No bachelor's here is shorter than three years.
  const budget = budgetSide(cost, years || (mba ? null : 3), profile.studyBudget);
  const size = school.size || sizeOf(school.students);
  const shared = goals.filter(goal => school.strengths?.includes(goal));
  const program = { name: school.name, location: school.location, programGroup: mba ? 'MBA' : 'Undergraduate', sourceTag: CATALOG_TAG,
    ...(school.rate != null ? { admitRate: school.rate, admitRateSource: school.rateSource } : {}), ...(school.sat ? { medianSAT: school.sat } : {}), ...(school.act ? { medianACT: school.act } : {}), ...(school.gmat ? { avgGMAT: onOlderGmatScale(school.gmat, school.gmatFocus) } : {}),
    ...(school.gre ? { avgGRE: school.gre } : {}), ...(school.gpa ? { avgGPA: school.gpa } : {}), ...(school.minYears ? { minYears: school.minYears } : {}), ...(school.minGmat ? { minGMAT: school.minGmat } : {}), ...(school.entrySource ? { entrySource: school.entrySource } : {}), ...(course?.entry ? { asks: course.entry } : {}) };
  const level = schoolLevel(program, profile, figures);

  const { ready } = wishes.readiness;
  const asks = asksOf(level.rateHeld ? level.rate : null, demandOf(program));
  let score = 0;
  if (mba) score += goals.length ? 30 * (school.strengths?.length ? shared.length / goals.length : 0.2) : 20;
  else if (taught?.graduates) {
    const share = taught.graduates / Math.max(1, school.degrees);
    score += (taught.near ? 24 : subjects[0] === taught.key ? 40 : 32) * (0.65 * Math.min(1, Math.log10(taught.graduates) / 2.2) + 0.35 * Math.min(1, share / 0.1));
  } else if (taught) score += subjects[0] === taught.key ? 28 : 20;
  // Undecided: room to choose later matters most.
  const undecided = !mba && !subjects.length && !fields.length;
  const areas = school.subjects ? SUBJECT_COUNT : FIELD_KEYS.length;
  const choice = !undecided ? 0 : school.subjects ? Object.keys(school.subjects).length : new Set((school.courses || []).flatMap(item => item.fields || [])).size;
  if (choice) score += 20 * choice / areas;
  // Price counts for someone who gave a budget, or when nothing else can sort.
  if (mba && cost && (ready == null || profile.studyBudget)) score += (goals.length ? 4 : 12) * (1 - Math.min(1, inUsd(cost.amount, cost.currency) * (cost.per === 'year' ? years || 2 : 1) / 200000));
  if (taught?.course && EXACT[taught.key]?.test(taught.course.title)) score += 8;
  if (taught?.field) score += (taught.field === fields[0] || (fields[0] === 'engineering' && CLOSE.engineering.includes(taught.field)) ? 8 : -4) + Math.min(10, 5 * saidIn(taught.course.title, said)) + (taught.course.fields[0] === taught.field ? 4 : 0) - (offEngineering(taught.course.title, taught.field) ? 10 : 0);
  // A near course never comes before one that is really about the subject.
  if (taught?.course && !taught.field && fields.length && school.courses[0].fields) score -= 12;
  if (taught?.course && cost) score += 3 * (1 - Math.min(1, inUsd(cost.amount, cost.currency) / 90000));
  const gap = profile.sizeTier && size ? Math.abs(SIZES.indexOf(size) - SIZES.indexOf(profile.sizeTier)) : null;
  score += profile.sizeTier ? (gap == null ? 5 : [25, 8, 0][gap]) : 12;
  score += profile.setting ? (profile.setting === school.setting ? 10 : 0) : 5;
  score += { none: 10, unknown: 0, over: 0, tight: 4, inside: 10 + 10 * Math.min(1, (budget.margin || 0) * 2) }[budget.side];
  // Someone who needs aid and gave no budget is better served by a lower price.
  if (!mba && !profile.studyBudget && cost && wantsAid(profile)) score += 15 * (1 - Math.min(1, inUsd(cost.amount, cost.currency) / 90000));
  // How many finish what they started says more than a name does.
  // Above 80% it mostly follows who is let in, so it counts no further.
  score += school.finish ? Math.min(80, school.finish) * 0.15 - (school.finish < 35 ? 8 : 0) : 4;
  if (profile.programYears && !years) score -= 6;

  // With weak grades, a school that turns most people away is a long shot.
  const gpa = Number(profile.gpa);
  if (!mba && gpa > 0 && gpa < 3 && school.rate != null && school.rate < 50) score -= school.rate < 30 ? 25 : 12;

  // How strong the person is, next to how hard the school is to enter. This is
  // the biggest part. Among MBAs that are equally near, the harder one comes
  // first, and one with no figures comes after those that have them.
  score += closeness(ready, asks, mba ? 'mba' : 'undergraduate');
  if (mba && ready != null) score += asks == null ? -15 : asks / 10;
  // A class with far more, or far fewer, years of work is another program.
  if (mba && school.workYears && figures.workYears != null && Math.abs(school.workYears - figures.workYears) > 5) score -= 15;

  const facts = [];
  if (budget.side === 'tight') facts.push('Tuition alone takes most of your budget.');
  if (choice) facts.push(`You can choose from ${choice} of the ${areas} subject areas I compare.`);
  if (taught?.graduates) facts.push(`${taught.graduates.toLocaleString('en-US')} students a year finish a degree in ${subjectName(taught.key)}.`);
  if (course) facts.push(`Course: ${course.title}.`);
  if (course?.lang && !/(?:^|, )(?:UK|Ireland|Malta)$/.test(school.location)) facts.push(course.lang === 'x' ? `May be taught in ${LOCAL[school.location.split(', ').at(-1)] || 'the local language'}. Check the program page.` : `Taught in ${languageName(course.lang)}.`);
  if (course && !taught.field && EXACT[taught.key] && !EXACT[taught.key].test(course.title)) facts.push('The closest course I hold, not an exact match.');
  for (const goal of shared) if (school.names?.[goal]) facts.push(`For ${GOAL_NAME[goal]}: ${school.names[goal].replace(/\.+$/, '')}.`);
  const unnamed = shared.filter(goal => !school.names?.[goal]);
  if (unnamed.length) facts.push(`Has its own courses or center for ${unnamed.map(goal => GOAL_NAME[goal]).join(' and ')}.`);
  if (course?.limited) facts.push('Places are limited, so it closes earlier.');
  if (course?.entry) facts.push(`Usual offer: ${course.entry}.`);
  const length = lengthLine(years, school.months);
  if (mba && school.start) facts.push(`Starts in ${school.start}.`);
  if (length && (mba || years !== 4)) facts.push(length);
  if (school.students) facts.push(`${school.students.toLocaleString('en-US')} ${mba ? 'people in a class' : 'undergraduates'}.`);
  const usual = [school.gmat && `GMAT ${school.gmatFocus ? 'Focus ' : ''}${school.gmat}`, school.gre && `GRE ${school.gre}`, school.gpa && `GPA ${school.gpa}`].filter(Boolean);
  if (mba && usual.length) facts.push(`Class average: ${usual.join(', ')}. Read January 2027.`);
  if (mba && school.workYears) facts.push(`People here have about ${Math.round(school.workYears * 10) / 10} years of work.`);
  if (school.minYears) facts.push(`They ask for at least ${school.minYears} years of work.`);
  if (school.finish) facts.push(`${school.finish}% of those who start finish their degree.`);
  if (school.women) facts.push('For women only.');
  if (school.men) facts.push('For men only.');
  if (profile.programYears && !years) facts.push('Length not known yet.');
  const unknown = [!cost && 'cost', mba && !school.months && 'length', mba && goals.length && !school.strengths?.length && 'focus'].filter(Boolean);
  const over = budget.side === 'over';
  return { school, program, level, taught, course, cost, years, budget, score, asks, facts, unknown, over, size };
}

// A school this student is likely to get into, or one that admits nearly everyone.
const isSafer = row => row.level.level === 'safe' || (!row.level.level && row.level.rateHeld && row.level.rate >= VERY_OPEN);
const SAFER = 3;
// This far under the person's own strength, a school is one to fall back on.
const BELOW = 12;

// Keeps a mix of levels and, when several countries were asked for, of countries.
function choose(rows, places, want = WANT, mix = true, weak = false) {
  // With low grades, fewer long shots and more schools that are within reach.
  const quota = !mix ? {} : weak ? { Reach: 2, Target: 5, Likely: 5, Selective: 2, 'More open': 5, 'No level yet': 2 } : { Reach: 4, Target: 5, Likely: 4, Selective: 5, 'More open': 4, 'No level yet': 3 };
  const picked = [];
  const count = (key, value) => picked.filter(row => row[key] === value).length;
  const placed = rows.map(row => ({ ...row, group: row.level.label, land: places.length > 1 ? places.find(place => placeOf(row.program, [place]) === 'inside') : 'all' }));
  // A school that turns most people away comes only after all others then.
  const long = row => row.level.rate != null && row.level.rate < 30;
  if (weak) placed.sort((x, y) => long(x) - long(y));
  const lands = [...new Set(placed.map(row => row.land))];
  const each = Math.ceil(want / Math.max(1, lands.length));
  // Each country asked for is there with its best two, when it has any.
  if (places.length > 1 && mix) for (const land of lands.slice(0, 6)) picked.push(...placed.filter(row => row.land === land && !row.school.of).slice(0, 2));
  // Every list has schools to fall back on, when there are any.
  const surest = [...placed.filter(row => row.level.level === 'safe'), ...placed.filter(row => row.level.level !== 'safe')];
  if (mix) for (const row of surest) {
    if (picked.length >= want || picked.filter(isSafer).length >= SAFER) break;
    if (isSafer(row) && !picked.includes(row)) picked.push(row);
  }
  for (const strict of [true, false]) {
    for (const row of placed) {
      if (picked.length >= want) break;
      // One entry for a school that runs the same MBA in several lengths.
      if (picked.includes(row) || (row.school.of && picked.some(item => item.school.of === row.school.of))) continue;
      if (strict && ((weak && long(row)) || count('land', row.land) >= each || count('group', row.group) >= (quota[row.group] ?? want))) continue;
      picked.push(row);
    }
  }
  return picked.sort((a, b) => b.score - a.score);
}

// An MBA list: up to four reaches, at least three below the person's own
// strength, and few that hold no figures. Each country asked for gets its share.
function chooseMba(rows, places, ready) {
  const picked = [];
  const placed = rows.map(row => ({ ...row, land: places.length > 1 ? places.find(place => placeOf(row.program, [place]) === 'inside') : 'all' }));
  const each = Math.ceil(WANT / Math.max(1, new Set(placed.map(row => row.land)).size));
  // A school far above the person is a reach, even when it has no level.
  const reach = row => row.level.level === 'stretch' || (row.asks != null && row.asks > ready + BELOW);
  const below = row => !reach(row) && row.level.level && row.asks != null && row.asks <= ready - BELOW;
  // One entry for a school that runs the same MBA in several lengths.
  const twice = row => row.school.of && picked.some(item => item.school.of === row.school.of);
  const take = (test, most) => { for (const row of placed) if (picked.length < WANT && !picked.includes(row) && !twice(row) && test(row) && picked.filter(test).length < most) picked.push(row); };
  const fair = row => picked.filter(item => item.land === row.land).length < each;
  if (places.length > 1) for (const land of new Set(placed.map(row => row.land))) take(row => row.land === land, 2);
  take(below, SAFER);
  take(reach, 4);
  take(row => fair(row) && !reach(row) && row.asks != null, WANT);
  take(row => row.asks == null, 2);
  take(() => true, WANT);
  return picked.sort((a, b) => b.score - a.score);
}

// { programs, total, over, dropped } for a profile, from the schools given.
export function matchSchools(schools, profile = {}) {
  const mba = profile.category !== 'Undergraduate';
  const subjects = mba ? [] : subjectsOf([profile.intendedMajor, profile.specialism].filter(Boolean).join(' and '));
  const fields = mba ? [] : namedFields([profile.intendedMajor, profile.specialism].filter(value => value && !/^undecided$/i.test(value)).join(' and '));
  // Engineering alone covers its branches.
  if (fields.includes('engineering')) fields.push(...CLOSE.engineering);
  const said = mba ? [] : keyWords([profile.intendedMajor, profile.specialism].filter(Boolean).join(' '));
  const spoke = new Set(['en', 'x', ...languageCodes([profile.languages, profile.studyLanguage].flat().filter(item => typeof item === 'string').join(' '))]);
  const wishes = { mba, subjects, fields, spoke, said, goals: mba ? goalsOf([profile.specialism, profile.postMbaGoal, profile.careerGoal].filter(Boolean).join(' and ')) : [] };
  const places = statedPlaces(profile);
  const excluded = excludedFrom(profile) || [];
  const figures = studentFigures(profile);
  wishes.readiness = readinessOf(profile, figures);
  const at = school => ({ name: school.name, location: school.location });
  const dropped = { place: 0, subject: 0, length: 0, cost: 0 };
  let rows = [];
  const inPlace = schools.filter(school => !(places.length && placeOf(at(school), places) !== 'inside') && !(excluded.length && placeOf(at(school), excluded) === 'inside'));
  // Courses in the local language are only for a country with no other course.
  const local = new Set();
  if (fields.length) for (const place of places) {
    const there = inPlace.filter(school => placeOf(at(school), [place]) === 'inside');
    if (there.length && there.filter(school => subjectOf(school, subjects, fields, spoke)).length < 3) there.forEach(school => local.add(school));
  }
  for (const school of schools) {
    if (places.length && placeOf(at(school), places) !== 'inside') { dropped.place += 1; continue; }
    if (excluded.length && placeOf(at(school), excluded) === 'inside') { dropped.place += 1; continue; }
    const row = read(school, profile, local.has(school) ? { ...wishes, spoke: null } : wishes, figures);
    // A field the US figures do not count, such as law, is looked for in courses.
    if ((subjects.length || (fields.length && school.courses)) && !row.taught) { dropped.subject += 1; continue; }
    if (profile.programYears && row.years && row.years > profile.programYears + 0.25) { dropped.length += 1; continue; }
    rows.push(row);
  }
  takeTurns(rows, { score: row => Math.round(row.score * 10), band: row => bandOf(row.school.rank, !!row.school.subjects), name: row => row.school.name, seed: [profile.intendedMajor, profile.gpa || '', places.join()].join('|') });
  const within = rows.filter(row => !row.over);
  const over = rows.filter(row => row.over);
  // With aid asked for, the listed price is not what would be paid, so up to five
  // schools above the budget follow, each marked as above it.
  const aid = !mba && wantsAid(profile);
  const room = aid && over.length ? WANT - Math.min(5, over.length) : WANT;
  const weak = !mba && Number(profile.gpa) > 0 && Number(profile.gpa) < 3;
  const { ready } = wishes.readiness;
  let chosen = mba && ready != null ? chooseMba(within, places, ready) : choose(within, places, room, !mba, weak);
  const above = aid && chosen.length < WANT ? choose(over, places, WANT - chosen.length, true, weak) : [];
  dropped.cost = over.length - above.length;
  chosen = [...chosen, ...above];
  return {
    mba, subjects, goals: wishes.goals, readiness: wishes.readiness, aid, looked: schools.length - dropped.place, fits: within.filter(row => ['none', 'inside', 'tight'].includes(row.budget.side)).length,
    unpriced: profile.studyBudget ? chosen.filter(row => row.budget.side === 'unknown').length : 0, above: above.length, dropped,
    cheapest: over.filter(row => row.cost).sort((a, b) => inUsd(a.cost.amount, a.cost.currency) - inUsd(b.cost.amount, b.cost.currency))[0] || null,
    local: chosen.some(row => local.has(row.school)),
    places: places.filter(place => !chosen.some(row => placeOf(row.program, [place]) === 'inside')),
    programs: chosen.map((row, at) => ({ ...toProgram(row, wishes, profile), matchOrder: at + 1 })),
  };
}

function toProgram(row, { mba }, profile) {
  const { level, program, school, cost } = row;
  const tier = level.level;
  const reasons = [...(row.over && cost ? [`Above your budget, so it only works with aid.`] : []), ...row.facts];
  return {
    ...program,
    ...(tier ? { tier, tierLabel: LEVELS[tier].label } : { levelUnset: true, tierLabel: level.label }),
    // Without a level no match is claimed.
    fit: tier ? Math.round(Math.min(100, row.score)) : null, profileFit: tier ? Math.round(Math.min(100, row.score)) : null,
    notes: reasons.join(' '), fitExplanation: reasons.join(' '),
    facts: reasons,
    costLine: cost ? costLine(cost, mba) : 'Cost not known yet. Check the school’s page.',
    overBudget: row.over || undefined,
    costYear: cost?.year || null,
    unknown: row.unknown,
    url: school.url || null,
    source: row.course?.source || school.source || null,
    ...(school.rounds?.length ? { rounds: school.rounds, roundsSource: school.roundsSource || null } : {}),
    ...(profile.studyBudget && cost ? { costChecked: true } : {}),
    ...(profile.programYears && row.years ? { lengthChecked: true } : {}),
  };
}

const lowestPrice = ({ cost, school }) => `The lowest price is ${money(cost.amount, cost.currency)}${cost.per === 'year' ? ' a year' : ''} at ${school.name}.`;

// What the list was made from, and what it could not do, in plain sentences.
export function listNotes(found, profile = {}) {
  const { mba, looked, fits, programs } = found;
  const what = mba ? 'MBA programs' : 'schools';
  const missing = found.places;
  if (!programs.length) {
    const low = found.cheapest;
    return [`None of the ${looked} ${what} I hold fits everything you asked for.`,
      looked && found.dropped.subject === looked ? 'I hold no course in that subject there.' : '',
      found.dropped.cost ? `${found.dropped.cost} ${found.dropped.cost === 1 ? 'costs' : 'cost'} more than your budget.` : '',
      found.dropped.length ? `${found.dropped.length} ${found.dropped.length === 1 ? 'takes' : 'take'} longer than you want.` : '',
      low ? lowestPrice(low) : '',
      'Tell me what can change: budget, length, subject or country.'].filter(Boolean);
  }
  return [`I compared ${looked} ${what} and ${fits} ${fits === 1 ? 'fits' : 'fit'} what you asked for.`,
    // When little or nothing is known to fit, what stands in the way is said.
    found.dropped.cost && fits < 3 ? `${found.dropped.cost} more ${found.dropped.cost === 1 ? 'costs' : 'cost'} more than your budget.${found.cheapest ? ` ${lowestPrice(found.cheapest)}` : ''}` : '',
    found.unpriced ? `${found.unpriced} on this list ${found.unpriced === 1 ? 'has' : 'have'} no price I could compare yet.` : '',
    found.above ? `${found.above} ${found.above === 1 ? 'costs more than your budget and only works' : 'cost more than your budget and only work'} with aid.` : '',
    found.aid ? 'I cannot check yet which schools give aid to students from abroad.' : '',
    mba && !found.goals.length && fits ? (found.readiness.ready != null ? 'Schools close to your strength come first. Tell me your goal after the MBA and I will sort by that too.' : 'Lower prices come first. Tell me your goal after the MBA and I will sort by that.') : '',
    found.local ? 'Some are taught in the local language, because I hold few or none in English there.' : '',
    missing.length ? `Nothing I hold in ${spoken(missing)} fits.` : '',
    ...readinessNotes(found.readiness, programs)].filter(Boolean);
}
