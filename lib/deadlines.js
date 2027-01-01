// Dates that cannot wait, for someone applying now. The student's own saved
// dates come first. A general date is only given with the page it comes from,
// for the year it was checked; otherwise the next step is to check it today.
import { isSent, schoolDates } from './planner.js';
import { excludedFrom, statedPlaces } from './exclusions.js';
import { undergradGradeNumber } from './undergrad-profile.js';
import { degreeKey } from './degrees.js';

const DAY = 86_400_000;
const SOON = 21;

// Checked on 1 January 2027. `at` is the last moment, `from` when to start saying it.
const GENERAL = [
  { id: 'uk', places: ['UK', 'Scotland'], from: '2026-11-01', at: '2027-01-13T18:00:00Z', title: 'UK: apply by 13 January, 18:00 UK time.', note: 'This is the date for most courses. Courses with the 15 October date are closed.',
    source: 'https://www.ucas.com/events/2027-entry-deadline-for-all-undergraduate-courses-except-those-with-a-15-october-deadline-475546', site: 'UCAS' },
  { id: 'nl-limited', places: ['Netherlands'], from: '2026-11-01', at: '2027-01-15T22:59:00Z', title: 'Netherlands: 15 January for courses with limited places.', note: 'Most other courses close on 1 May. Check each course.',
    source: 'https://www.studyinnl.org/plan-your-stay/how-to-apply', site: 'Study in NL' },
  { id: 'nl', places: ['Netherlands'], from: '2027-01-16', at: '2027-05-01T21:59:00Z', title: 'Netherlands: 1 May for most courses.', note: 'Some courses close earlier. Check each course.',
    source: 'https://www.studyinnl.org/plan-your-stay/how-to-apply', site: 'Study in NL' },
];
// The one January round date read on the school's own page.
const ROUNDS = [{ id: 'cambridge', school: /\b(?:cambridge|judge)\b/i, at: '2027-01-04T23:59:00Z', title: 'Cambridge Judge MBA: Round 3 closes on 4 January.', note: 'Check the page today.', source: 'https://www.jbs.cam.ac.uk/programmes/mba/apply/', site: 'Cambridge Judge' }];

const daysTo = (at, now) => Math.max(0, Math.ceil((new Date(at).getTime() - now) / DAY));
const LATER = /\b(?:next (?:autumn|fall|year|round)|later|this autumn|spring|round\s*3|september|october)\b/i;

function startsLater(profile, now) {
  const year = Number(String(profile.startTerm || profile.targetTerm || '').match(/20\d\d/)?.[0]);
  const date = new Date(now);
  // From autumn on, applications are for the year after.
  return !!year && year > date.getFullYear() + (date.getMonth() >= 7 ? 1 : 0);
}

// [{ id, title, note, days, source?, site?, school? }], the nearest first.
export function deadlineAlerts({ profile = {}, planner = {}, chosenSchools = [], programs = [] } = {}, now = Date.now()) {
  if (!profile?.category || profile.category === 'Personal Development') return [];
  const undergrad = profile.category === 'Undergraduate';
  if (undergrad && undergradGradeNumber(profile) !== 12) return [];
  const dates = schoolDates(planner);
  const today = new Date(now);
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const own = (chosenSchools || []).filter(school => dates[school] && !isSent(planner, school)).map((school) => {
    const [year, month, day] = dates[school].split('-').map(Number);
    return { id: `own:${school}`, school, days: Math.round((new Date(year, month - 1, day).getTime() - midnight) / DAY), title: 'Your own due date.', note: '' };
  }).filter(item => item.days >= 0 && item.days <= SOON);

  const general = [];
  const round = String(profile.applicationRound || profile.candidateFacts?.applicationRound || '');
  const month = today.getMonth();
  const january = (month === 11 && today.getDate() >= 10) || (month === 0 && today.getDate() <= 20);
  if (!startsLater(profile, now)) {
    if (undergrad) {
      const places = statedPlaces(profile);
      const out = excludedFrom(profile) || [];
      for (const item of GENERAL) {
        if (!item.places.some(place => (places.includes(place) || places.includes('Europe')) && !out.includes(place))) continue;
        if (now >= Date.parse(item.from) && now < Date.parse(item.at)) general.push({ ...item, days: daysTo(item.at, now) });
      }
      const us = !out.includes('USA') && (!places.length || places.some(place => ['USA', 'North America'].includes(place)));
      if (january && us) general.push({ id: 'us', days: null, title: 'US: many colleges close in early January.', note: 'Each college sets its own date. Check yours today.' });
    } else if (degreeKey(profile) === 'mba' && january && !LATER.test(round)) {
      const names = chosenSchools?.length ? chosenSchools : (programs || []).map(program => program?.name);
      for (const item of ROUNDS) if (names.some(name => item.school.test(name)) && !(chosenSchools || []).some(name => item.school.test(name) && (dates[name] || isSent(planner, name))) && now < Date.parse(item.at)) general.push({ ...item, days: daysTo(item.at, now) });
      // Every chosen school has its date or is sent: nothing left to look up.
      const open = !chosenSchools?.length || chosenSchools.some(name => !dates[name] && !isSent(planner, name));
      if (open) general.push({ id: 'mba', days: null, title: 'MBA: January rounds are closing now.', note: 'Each school sets its own date. Check yours today.' });
    }
  }
  return [...own, ...general].map(({ places, from, at, school, ...item }) => ({ ...item, ...(item.id.startsWith('own:') ? { school } : {}) }))
    .sort((a, b) => (a.days ?? 7) - (b.days ?? 7));
}
