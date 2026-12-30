// RoadmapAgent — builds/updates the long-term undergrad roadmap from the profile
// graph, grade, target country/major, weak areas, and time until applications.
// Produces roadmap items grouped by the six sections. Deterministic + idempotent
// (content-addressed ids), so re-running does not duplicate items.

import { makeRoadmapItem } from '../schemas.js';
import { upsertRoadmapItem } from '../store.js';
import { weakProfileAreas } from './undergrad-profile-agent.js';
import { DAY_MS } from '../constants.js';
import { undergradProfileStage } from '../../undergrad-profile.js';

const SECTION_DEADLINE_DAYS = {
  'This week': 7,
  'This month': 30,
  'This semester': 120,
  'Summer': 210,
  'Application season': 300,
  'Submission season': 360,
};

const AREA_TO_TASK_AREA = {
  academics: 'Academic depth', testing: 'Testing', activities: 'Activities',
  leadership: 'Leadership', awards: 'Awards', research: 'Research', volunteering: 'Volunteering',
};

// Applications are timed from 1 November of grade 12; a school year starts in
// August. Nothing is dated after the following 1 January, or in the past.
function deadlineFor(section, grade, now) {
  const relative = now + (SECTION_DEADLINE_DAYS[section] || 30) * DAY_MS;
  if (!grade || grade < 9 || grade > 12) return relative;
  const today = new Date(now);
  const year = today.getUTCFullYear() - (today.getUTCMonth() < 7 ? 1 : 0) + (12 - grade);
  const last = Date.UTC(year + 1, 0, 1);
  let date = section === 'Application season' ? Date.UTC(year, 8, 1)
    : section === 'Submission season' ? Date.UTC(year, 10, 1) : relative;
  if (date <= now) date = now + 7 * DAY_MS;
  return last > now ? Math.min(date, last) : date;
}

function gradeNumber(grade) {
  const m = String(grade || '').match(/\d{1,2}/);
  return m ? Number(m[0]) : null;
}

// Roadmaps saved for grade 12 before the dates above may run past 1 January.
// Open entries are moved; finished ones are left as they were.
export function correctRoadmapDates(state, now = Date.now()) {
  const said = (state.profile?.monthlySnapshots || []).at(-1)?.grade;
  const grade = gradeNumber(said) || (state.profile?.profileStage === 'application' ? 12 : null);
  if (grade !== 12) return state;
  const today = new Date(now);
  const last = Date.UTC(today.getUTCFullYear() - (today.getUTCMonth() < 7 ? 1 : 0) + 1, 0, 1);
  if (last <= now) return state;
  const open = entry => !['done', 'completed', 'cancelled'].includes(entry?.status);
  const day = value => new Date(value).toISOString().slice(0, 10);
  const roadmap = state.roadmap.map(item => (open(item) && Date.parse(item.deadline) > last
    ? { ...item, deadline: day(deadlineFor(item.section, 12, now)) } : item));
  const moved = new Set(state.roadmap.filter((item, i) => item !== roadmap[i]).map(item => item.title));
  const calendar = state.calendar.map(event => (event.type === 'milestone' && open(event) && moved.has(event.title) && Date.parse(event.date) > last
    ? { ...event, date: roadmap.find(item => item.title === event.title).deadline } : event));
  return moved.size ? { ...state, roadmap, calendar } : state;
}

// Returns an array of roadmap item drafts (not stored).
export function buildRoadmap({ candidateId = null, profile = {}, grade = null, targetCountry = '', targetMajor = '', now = Date.now() } = {}) {
  const items = [];
  const push = (section, title, area, extra = {}) => {
    items.push(makeRoadmapItem({
      candidateId,
      title,
      area,
      section,
      deadline: deadlineFor(section, g, now),
      ...extra,
    }, now));
  };

  const g = gradeNumber(grade);
  const profileStage = undergradProfileStage({ ...profile, grade });
  const weak = weakProfileAreas(profile);

  // This week: always give one concrete near-term step keyed off the weakest area.
  const firstWeak = weak[0];
  if (firstWeak) {
    push('This week', `Take one concrete step on ${firstWeak}`, AREA_TO_TASK_AREA[firstWeak] || 'Academic depth', { priority: 'high', expectedImpact: `starts closing the ${firstWeak} gap` });
  } else {
    push('This week', 'Log this week’s academic and activity progress', 'Academic depth', { priority: 'medium' });
  }

  // This month: convert each weak area into a build task.
  for (const area of weak.slice(0, 3)) {
    push('This month', `Build ${area}: pick one activity or project to commit to`, AREA_TO_TASK_AREA[area] || 'Activities', { priority: 'high', expectedImpact: `develops ${area} evidence` });
  }
  if (targetMajor) {
    push('This month', `Deepen ${targetMajor} focus with a related course or project`, 'Major fit', { priority: 'medium', expectedImpact: 'improves major fit' });
  }

  // This semester: testing + a leadership/research anchor.
  if (!(profile.testing || []).length) {
    const testingTitle = ['discovery', 'exploratory'].includes(profileStage)
      ? 'Learn the testing timeline and revisit SAT/ACT planning later'
      : 'Set and register for an SAT/ACT test plan';
    push('This semester', testingTitle, 'Testing', { priority: profileStage === 'application' ? 'high' : 'medium', expectedImpact: 'builds age-appropriate testing readiness' });
  }
  push('This semester', 'Grow one activity into a leadership role', 'Leadership', { priority: 'medium', expectedImpact: 'strengthens leadership profile' });

  // Summer: signature project / research / program.
  push('Summer', `Run a signature summer project${targetMajor ? ` in ${targetMajor}` : ''} (research, internship, or program)`, 'Research', { priority: 'high', expectedImpact: 'adds a distinctive profile anchor' });

  // Application season (grade 11+ or unknown): university list + essays.
  if (g == null || g >= 11) {
    push('Application season', `Finalize a balanced ${targetCountry || 'target'} university list`, 'Applications', { priority: 'high', expectedImpact: 'defines application targets' });
    push('Application season', 'Draft the personal statement / main essay', 'Essays', { priority: 'high', expectedImpact: 'improves essay readiness' });
  }

  // Submission season (grade 12 or unknown): submit + recommendations.
  if (g == null || g >= 12) {
    push('Submission season', 'Submit applications and confirm recommendations', 'Applications', { priority: 'urgent', expectedImpact: 'completes application submission' });
  }

  return items;
}

// Build + store the roadmap, returning the new state. Idempotent.
export function syncRoadmap(state, opts = {}) {
  let next = state;
  const now = opts.now || Date.now();
  for (const item of buildRoadmap(opts)) next = upsertRoadmapItem(next, item, now);
  const log = [...(next.log || []), { id: `log_roadmap_${now}`, event: 'roadmap_updated', at: now, payload: { count: (next.roadmap || []).length } }];
  return { ...next, log };
}
