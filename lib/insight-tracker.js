// The tracker beside the chat: one main insight, four figures, the parts of the
// story, next steps and a typical timeline. Everything comes from saved answers.
// A missing answer stays missing (value null). Nothing is estimated or invented.
import { normalizeProfileFacts, inferTrack } from './profile-facts.js';
import { undergradGradeNumber } from './undergrad-profile.js';
import { excludedFrom } from './exclusions.js';

const EMPTY = /^\s*(?:|unknown|n\/a|na|none|no|not sure|not yet|to decide|tbd|null|undefined|false|true)\s*$/i;

function texts(value) {
  if (value == null || typeof value === 'boolean') return [];
  if (Array.isArray(value)) return value.flatMap(texts);
  if (typeof value === 'object') {
    const named = value.name || value.title || value.text || value.description || value.activity || value.role;
    return named ? texts(named) : Object.values(value).flatMap(texts);
  }
  const text = String(value).replace(/\s+/g, ' ').trim();
  return EMPTY.test(text) ? [] : [text];
}

const first = (...values) => values.flatMap(texts)[0] || null;

function clip(text, max = 90) {
  if (!text || text.length <= max) return text || null;
  return `${text.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

function findNumber(values, patterns) {
  for (const text of values.flatMap(texts)) {
    for (const pattern of patterns) {
      const match = pattern.exec(text);
      if (match) return match[1].replace(/\s/g, '');
    }
  }
  return null;
}

const HOURS = [/(\d{1,2}(?:\s*[-–]\s*\d{1,2})?\+?)\s*(?:hours?|hrs?)\s*(?:a|per|\/|each|every)\s*week/i];
const PEOPLE = [/(\d[\d,]*\+?)\s*(?:[a-z-]+\s+)?(?:people|students|members|kids|children|users|participants|volunteers|attendees|swimmers|players)\b/i];
const TEAM = [/team of (?:about |over |around )?(\d+)/i, /\b(\d+)[- ](?:person|people|member) team/i, /(?:managed|led|supervised|manage|lead)\s+(?:a |an |about |over )?(\d+)\s+(?:people|employees|engineers|staff|reports|soldiers|developers|analysts)/i];
const YEARS = [/(\d{1,2}(?:\.\d)?\+?)\s*(?:years?|yrs?)\b/i];

export function trackerTrack(profile) {
  if (!profile?.category) return null;
  return { Undergraduate: 'undergrad', MBA: 'mba', 'Postgraduate / Doctoral': 'phd', 'Personal Development': 'personal', Graduate: 'graduate' }[inferTrack(profile)];
}

function storyParts(track, p) {
  if (track === 'undergrad') {
    return [
      ['activity', 'Main activity', first(p.strongestActivity, p.activities, p.extracurriculars)],
      ['role', 'Your role', first(p.leadership, p.leadershipEvidence)],
      ['result', 'Result', first(p.awardsProjects, p.awards, p.projects)],
      ['direction', 'Direction', first(p.intendedMajor, p.major)],
    ];
  }
  if (track === 'phd') {
    return [
      ['activity', 'Research', first(p.researchExperience, p.research)],
      ['role', 'Your direction', first(p.researchDirection, p.researchField, p.field)],
      ['result', 'Output', first(p.publications, p.thesis, p.achievementsImpact)],
      ['direction', 'After the PhD', first(p.postPhdGoal, p.careerGoal, p.goals, p.goalClarity)],
    ];
  }
  const work = [p.currentRole, p.role, p.jobTitle, p.currentPosition];
  const lead = [p.leadershipEvidence, p.leadership, p.ledProjects];
  const result = [p.quantifiedImpact, p.achievementsImpact, p.achievements];
  const goal = [p.postMbaGoal, p.postMBAGoal, p.careerGoal, p.targetRole, p.goals, p.goalClarity];
  if (track === 'graduate') {
    return [
      ['activity', 'Experience', first(p.projects, p.research, ...work, p.experience)],
      ['role', 'Why this degree', first(p.whyDegree, p.motivation, p.narrative)],
      ['result', 'Result', first(...result)],
      ['direction', 'Goal', first(...goal)],
    ];
  }
  return [
    ['activity', 'Work', first(...work, p.experience, p.industry)],
    ['role', 'Leadership', first(...lead)],
    ['result', 'Result', first(...result)],
    ['direction', track === 'mba' ? 'MBA goal' : 'Goal', first(...goal)],
  ];
}

const PROMPTS = {
  activity: { undergrad: 'My main activity is ', phd: 'My main research experience is ', default: 'My current role is ' },
  role: { undergrad: 'My role in it was ', phd: 'My research direction is ', graduate: 'I want this degree because ', default: 'I led ' },
  result: { undergrad: 'What changed because of it: ', phd: 'My research output so far: ', default: 'The result of my work was ' },
  direction: { undergrad: 'I want to study ', phd: 'After the PhD I want to ', default: 'After the degree I want to ' },
};

function figure(label, value, note, missing = 'Not shared yet') {
  return { label, value: value == null || value === '' ? null : String(value), note: value == null || value === '' ? missing : note };
}

function figures(track, p, facts, chosen) {
  const gpaRaw = first(p.gpa, p.GPA, p.academics?.gpa);
  const gpaNumber = gpaRaw ? (/\d+(?:\.\d+)?/.exec(gpaRaw) || [null])[0] : null;
  const gpa = figure('GPA', gpaNumber, 'As you shared it');
  const { testType, testScore } = facts.testing;
  const test = figure(testType || (track === 'undergrad' ? 'SAT or ACT' : track === 'mba' ? 'GMAT or GRE' : 'Test score'), testScore, 'Your score');
  const schools = figure('Target schools', chosen.length || null, 'On your list', 'None chosen yet');
  const years = facts.experience.workYears ?? findNumber([p.experience, p.workYears], YEARS);
  if (track === 'undergrad') {
    const activity = [p.strongestActivity, p.activities, p.leadership, p.awardsProjects];
    return [
      figure('Hours a week', first(p.activityHours) || findNumber(activity, HOURS), 'On your activities'),
      figure('People reached', findNumber(activity, PEOPLE), 'Through your activities'),
      gpa, test,
    ];
  }
  if (track === 'phd') {
    const listed = Array.isArray(p.publications) ? p.publications.flatMap(texts).length : findNumber([p.publications], [/(\d+)/]);
    const publications = listed || (texts(p.publications).length ? null : papers(p));
    return [gpa, figure('Publications', publications || null, 'As you shared them'), figure('Years of experience', years, 'Work or research'), schools];
  }
  const team = figure('Team size', facts.leadership.teamSize ?? findNumber([p.leadershipEvidence, p.leadership, p.leadershipScope, p.achievementsImpact], TEAM), 'People you led');
  return [figure('Years of work', years, 'From your answers'), track === 'graduate' ? gpa : team, track === 'personal' ? gpa : test, schools];
}

// A paper named among the results counts, when no publication list was given.
const PAPER = /\b(?:co-?authored|published|authored)\b|\b(?:journal article|conference paper)s?\b/i;
const papers = p => new Set(texts([p.achievementsImpact, p.research, p.researchExperience, p.thesis]).filter(text => PAPER.test(text))).size;

// A confirmed story says where the candidate is heading.
function confirmedGoal(profile, strategy, narrativeText) {
  if (strategy?.confirmationStatus !== 'confirmed' && !String(narrativeText || '').trim()) return null;
  const goals = strategy?.goals || {};
  return first(goals.shortTerm, goals.longTerm, goals.intendedImpact, profile.postMbaGoal, 'In your confirmed story');
}

function subject(track, value) {
  if (value.length > 48 || /^(?:i|we|my)\b/i.test(value)) return { undergrad: 'Your main activity', phd: 'Your research' }[track] || 'Your experience';
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/[.\s]+$/, '');
}

function insight({ track, parts, secondActivity, schools, chosen, narrative, cvText, essays }) {
  const value = Object.fromEntries(parts.map(([key, , text]) => [key, text]));
  if (!value.activity) return ['Let’s find your strongest material.', 'Your main insight appears here and gets sharper with each answer.'];
  const name = subject(track, value.activity);
  if (!value.role) return [`${name} could lead your application.`, 'Next, show what you did yourself, so a reader can see your part in it.'];
  if (!value.result) return [`${name} looks promising. Its result is missing.`, 'A clear result would show that it made a difference.'];
  if (!value.direction) return ['Your story has a result. Its direction is missing.', 'Say where you want to go next, so the rest of the application can point there.'];
  if (track === 'personal') return ['Your story is complete. Now put it to work.', 'All four parts are in place. Your next steps are below.'];
  if (!schools) return ['Your story is complete. Schools come next.', track === 'undergrad' && !secondActivity ? 'A second activity would also show range.' : 'All four parts are in place, so a school list can be matched to who you are.'];
  if (!chosen.length) return ['Your school list is ready. Choose your targets.', 'Pick the few you like most. Everything after this is shaped around them.'];
  if (track !== 'undergrad' && !narrative) return ['Your targets are set. Your strategy comes next.', 'This decides which parts of your story each school sees first.'];
  if (track !== 'undergrad' && !cvText) return ['Your strategy is set. Your CV comes next.', 'It should tell the same story as your application.'];
  if (!essays) return ['Your targets are set. Essays come next.', 'Start with the school you care about most.'];
  return ['Your application is taking shape.', 'Keep your essays and next steps moving.'];
}

const norm = text => String(text || '').toLowerCase().replace(/\W+/g, ' ').trim();

function nextSteps({ parts, prompts, tasks, completedTasks, undergrad }) {
  const steps = [];
  const gap = parts.find(([, , text]) => !text);
  if (gap && parts[0][2]) steps.push({ id: `story:${gap[0]}`, kind: 'story', title: `Add this to your story: ${gap[1].toLowerCase()}`, prompt: prompts[gap[0]], done: false, detail: 'In the chat' });
  const engine = (undergrad?.tasks || []).filter(item => item?.title && item.owner !== 'consultant' && item.visibility !== 'consultant');
  engine.forEach(item => steps.push({ id: `engine:${item.id}`, kind: 'task', source: 'engine', ref: item.id, title: item.title, done: ['done', 'completed'].includes(item.status), deadline: item.deadline || null }));
  (Array.isArray(tasks) ? tasks : []).flatMap(texts).forEach(title => steps.push({ id: `list:${title}`, kind: 'task', source: 'list', ref: title, title, done: !!completedTasks?.[title] }));
  const seen = new Set();
  const unique = steps.filter(step => { const key = norm(step.title); if (seen.has(key)) return false; seen.add(key); return true; });
  const open = unique.filter(step => !step.done).sort((a, b) => (a.kind === 'story' ? 0 : 1) - (b.kind === 'story' ? 0 : 1) || String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')));
  const done = unique.filter(step => step.done);
  return { items: [...open.slice(0, 4), ...done.slice(-1)], openCount: open.length, doneCount: done.length };
}

const MONTHS = 13;
const bar = (label, start, length) => ({ label, start, length, suggested: true });
const point = (label, start) => ({ label, start, length: 0, suggested: false });

// "Dec" or "Dec to Jan": one month is named once.
export function monthSpan({ start, length }, months) {
  const end = Math.min(months.length - 1, start + length - 1);
  return length && months[end] !== months[start] ? `${months[start]} to ${months[end]}` : months[start];
}

// Typical dates only. `year` is the calendar year drawn, January to January.
export function buildTimeline(track, profile = {}, now = Date.now()) {
  const date = new Date(now);
  const month = date.getMonth();
  const thisYear = date.getFullYear();
  if (!track || track === 'personal') return null;
  let year; let rows; let note;
  if (track === 'undergrad') {
    const grade = undergradGradeNumber(profile);
    if (!grade) return { year: null, rows: [], note: 'Share your grade and your timeline appears here.' };
    const graduation = (month >= 7 ? thisYear + 1 : thisYear) + (12 - grade);
    year = graduation - 1;
    // "Anywhere except USA" names a country that is ruled out, not a target.
    const excluded = excludedFrom(profile) || [];
    const countries = texts([profile.targetCountries, profile.countries, profile.destination])
      .filter(text => !/^anywhere (?:except|but|outside)\b/i.test(text)).join(' ');
    const us = !excluded.includes('USA') && ((!countries && !excluded.length) || /\b(usa|us|united states|america)\b|u\.s/i.test(countries));
    const uk = !excluded.includes('UK') && /\b(uk|united kingdom|england|britain|scotland)\b|u\.k/i.test(countries);
    if (!us && !uk) return { year: null, rows: [], note: 'Dates differ a lot between countries, so no typical timeline is shown for the ones you chose.' };
    if (year < thisYear) {
      year = thisYear;
      rows = [point(uk && !us ? 'Main UK deadline' : 'Regular deadlines', 0), bar('Decisions arrive', 2, 2), point('Choose your place', uk && !us ? 5 : 4)];
    } else {
      rows = [bar('Finish your story', 0, 3), ...(us ? [bar('SAT or ACT', 2, 4)] : []), bar('Essays', 6, 3), ...(uk ? [point('Oxford, Cambridge, medicine', 9)] : []), ...(us ? [point('Early deadlines', 10), point('Regular deadlines', 12)] : []), ...(uk ? [point('Main UK deadline', 12)] : [])];
    }
    note = `Typical ${us && uk ? 'US and UK' : us ? 'US' : 'UK'} timing. Check exact dates with each university.`;
  } else if (track === 'mba') {
    const day = date.getDate();
    const later = /next|later/i.test(String(profile.applicationRound || ''));
    if (!later && (month >= 8 || (month === 0 && day <= 5))) {
      // This autumn's cycle, which runs into January.
      year = month >= 8 ? thisYear : thisYear - 1;
      const start = month >= 8 ? month : 11;
      rows = [bar('Essays', start, 12 - start), point('Round 2', 12)];
      note = 'Many Round 2 deadlines fall in early January. Check each school’s date now.';
    } else if (!later && month <= 2) {
      year = thisYear;
      rows = [point('Round 2', 0), point('Round 3', 3)];
      note = 'Check which rounds each school still accepts.';
    } else {
      year = month >= 8 ? thisYear + 1 : thisYear;
      rows = [bar('Finish your story', 0, 2), bar('GMAT or GRE', 2, 3), bar('Essays', 5, 3), point('Round 1', 8), point('Round 2', 12)];
      note = `Typical timing if you apply in autumn ${year}. Check exact dates with each school.`;
    }
  } else {
    year = month >= 10 ? thisYear + 1 : thisYear;
    rows = [bar('Finish your story', 0, 3), bar('Tests, if needed', 3, 3), bar(track === 'phd' ? 'Contact supervisors' : 'References', 7, 2), bar('Essays', 8, 3), point('Many deadlines', 11)];
    note = `Typical timing if you apply at the end of ${year}. Dates vary a lot, so check each program.`;
  }
  const at = (thisYear - year) * 12 + month + (date.getDate() - 1) / 31;
  const today = at >= 0 && at < MONTHS ? at / MONTHS : null;
  return { year, rows, note, today, months: MONTHS };
}

export function buildTracker({ profile, scores, programs, chosenSchools, narrative, cvText, essays, tasks, completedTasks, undergrad, strategy, narrativeText, now = Date.now() } = {}) {
  const p = profile || {};
  const track = trackerTrack(p);
  const chosen = Array.isArray(chosenSchools) ? chosenSchools : [];
  const essayCount = essays && typeof essays === 'object' ? Object.keys(essays).length : 0;
  if (!track) {
    return { track: null, headline: 'Let’s find your strongest material.', detail: 'Your main insight appears here and gets sharper with each answer.', figures: [], parts: [], done: 0, steps: { items: [], openCount: 0, doneCount: 0 }, timeline: null };
  }
  const facts = normalizeProfileFacts(p, scores || {});
  const goal = confirmedGoal(p, strategy, narrativeText);
  // A confirmed story also says why this degree.
  const why = goal && first(strategy?.admissionsProposition, strategy?.recommendedStrategy?.thesis, strategy?.paperStory, 'In your confirmed story');
  const raw = storyParts(track, p).map(([key, label, text]) => [key, label, text || track === 'undergrad' ? text
    : key === 'direction' ? goal : key === 'role' && label === 'Why this degree' ? why : text]);
  const prompts = Object.fromEntries(Object.entries(PROMPTS).map(([key, options]) => [key, options[track] || options.default]));
  const activities = texts([p.activities, p.extracurriculars]).flatMap(text => text.split(/[,;|]+/)).map(norm).filter(Boolean);
  const [headline, detail] = insight({ track, parts: raw, secondActivity: new Set(activities).size > 1, schools: Array.isArray(programs) ? programs.length : 0, chosen, narrative: narrative || p.narrativeChoice, cvText, essays: essayCount });
  const firstGap = raw.findIndex(([, , text]) => !text);
  return {
    track, headline, detail,
    figures: figures(track, p, facts, chosen),
    parts: raw.map(([key, label, text], index) => ({ key, label, value: clip(text), missing: !text, next: index === firstGap, prompt: prompts[key] })),
    done: raw.filter(([, , text]) => text).length,
    steps: nextSteps({ parts: raw, prompts, tasks, completedTasks, undergrad }),
    timeline: buildTimeline(track, p, now),
  };
}
