import { getStore } from '../../store.js';
import { recordCandidateActivity } from '../../candidate-activity.js';

// The only things a profile save may write to the account record. The values come
// from the browser or from the model, so anything else is dropped: role, plan,
// password, email, sign-in and messaging settings are never set from here. Note
// that "role" is the account role, so a job title is currentRole or jobTitle.
const PROFILE_FIELDS = new Set(`
  name residency age phone linkedin language theme timezone
  category degree degreeType degreeMotivation grade currentGrade curriculum gpa GPA gpaScale grades
  academic academicRecord academicRigor academics education school transcript transcriptStatus transcriptStrength
  subjects subjectFamily favoriteSubject favoriteSubjects intendedMajor major majorInterests interests interestCluster
  pathwayType universityStyle schoolPreference sizeTier setting countries targetCountries destination targetGeography
  studyBudget programYears startTerm specialism
  targetRegions targetSchools targetPrograms targetUniversities targetFaculty targetTerm intake schoolChoice
  affordabilityPreference activities strongestActivity activityDepthYears activitiesDepthYears extracurricular
  extracurriculars community communityActivities communityContribution communityImpact communityInvolvement
  communityYears volunteeringYears hasCommunityActivities hasLeadership hasAchievements hasNCAATrackInterest
  leadership leadershipAchievements leadershipEvidence leadershipImpact leadershipScope managedPeople
  peopleManagement teamSize ledProjects projects projectsLed awards awardsProjects honors achievements
  achievementsImpact keyAchievements majorAchievements professionalAchievements impact impactMetrics
  measurableImpact quantifiedImpact publications research researchExperience researchDirection researchField
  field methods thesis facultyFitEvidence missingPrerequisites prerequisitesMet direction
  tests testing testingPlan testOptional testType testScore testScores standardizedTest gmat gre sat satScore
  act actScore lsat mcat englishScore englishTest englishTestType languages languageSkills certifications
  industry currentIndustry company companies companyStrength employer employers employerBrand employerStrength
  organization currentCompany currentRole currentPosition jobTitle roles roleSeniority seniority
  experience experienceYears workExperience workExperienceYears work_experience_years workYears militaryYears
  civilianWorkYears yearsExperience yearsOfExperience professionalExperience workHistory workTimeline
  careerProgression progression promotions careerGapExplanation careerGapFlagged
  internationalExperience internationalExposure crossBorderExperience countriesWorked countriesLivedWorked
  goal goals goalClarity careerGoal career_goal targetRole target_role postMbaGoal postMBAGoal postPhdGoal
  postDegreeGoal post_degree_goal postDegreeRole mbaMotivation whyMBA whyNow whyDegree timingReason
  narrative narrativeSeeds storyStrength recommenders recommendations recommenderStatus
  recommenderEvidenceSpecificity recommenderDirectEvaluator strongestRecommenders directEvaluatorConfirmed
  exceptionType candidateFacts profileCompleteness profileStage selectedCandidateType journeyType
  missingFields sourceLanguages normalizationLanguage normalizedSourceEnglish sourceCoverage
  topWeakness topTask undergradStageTracker monthlySnapshots kpiHistory
`.trim().split(/\s+/));

const text = (max) => (value) => (typeof value === 'string' && value.length <= max ? value : undefined);
// These are shown to staff, so they are also checked for type and length.
const CHECKED = {
  name: (value) => (String(value ?? '').trim() ? text(120)(value) : undefined),
  residency: text(80),
  phone: text(40),
  linkedin: text(300),
  age: (value) => (Number(value) >= 1 && Number(value) <= 150 ? Number(value) : undefined),
};

export function allowedProfileUpdates(updates) {
  return Object.fromEntries(Object.entries(updates || {})
    .filter(([key]) => PROFILE_FIELDS.has(key))
    .map(([key, value]) => [key, Object.hasOwn(CHECKED, key) ? CHECKED[key](value) : value])
    .filter(([, value]) => value !== undefined));
}

// Who the person is stays with the account; what they told the advisor does not.
const ACCOUNT_FIELDS = new Set(['name', 'residency', 'age', 'phone', 'linkedin', 'language', 'theme', 'timezone']);
export const withoutJourneyFacts = user => Object.fromEntries(Object.entries(user)
  .filter(([key]) => !PROFILE_FIELDS.has(key) || ACCOUNT_FIELDS.has(key)));

export async function updateCandidateProfile(candidateId, updates) {
  const store = getStore();
  const user = await store.get(`user:${candidateId}`);
  if (!user) throw new Error(`Candidate ${candidateId} not found`);
  const updated = { ...user, ...allowedProfileUpdates(updates), updatedAt: Date.now() };
  await store.set(`user:${candidateId}`, updated);
  return updated;
}

export async function addCalendarEvent(candidateId, event) {
  const store = getStore();
  const key = `calendar:${candidateId}:events`;
  const events = (await store.get(key)) || [];
  const newEvent = {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ...event,
    createdAt: Date.now(),
  };
  events.push(newEvent);
  await store.set(key, events);
  return newEvent;
}

export async function getCalendarEvents(candidateId, { from, to } = {}) {
  const store = getStore();
  const events = (await store.get(`calendar:${candidateId}:events`)) || [];
  return events.filter(e => {
    if (from && e.date < from) return false;
    if (to && e.date > to) return false;
    return true;
  });
}

export async function removeCalendarEvent(candidateId, eventId) {
  const store = getStore();
  const key = `calendar:${candidateId}:events`;
  const events = (await store.get(key)) || [];
  const filtered = events.filter(e => e.id !== eventId);
  await store.set(key, filtered);
  return { removed: events.length - filtered.length };
}

export async function logAgentInteraction(candidateId, agentName, summary, details = {}) {
  return recordCandidateActivity(candidateId, {
    type: 'agent_call',
    label: `${agentName} call`,
    agent: agentName,
    detail: summary,
    ...details,
  });
}

export async function saveDocument(candidateId, { name, type, content, url }) {
  const store = getStore();
  const key = `docs:${candidateId}`;
  const docs = (await store.get(key)) || [];
  const doc = {
    id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    type,
    content,
    url,
    uploadedAt: Date.now(),
  };
  docs.push(doc);
  await store.set(key, docs);
  return doc;
}

export async function getDocuments(candidateId, type) {
  const store = getStore();
  const docs = (await store.get(`docs:${candidateId}`)) || [];
  return type ? docs.filter(d => d.type === type) : docs;
}

function scholarshipDedupeKey(record) {
  return record.id || String(record.name || '').toLowerCase();
}

export async function getScholarships(candidateId) {
  const store = getStore();
  return (await store.get(`scholarships:${candidateId}`)) || [];
}

// Dedupes by id (db-sourced) or lowercased name (web-sourced) — saving the
// same scholarship twice updates it in place instead of duplicating.
export async function saveScholarshipInterest(candidateId, record) {
  const store = getStore();
  const key = `scholarships:${candidateId}`;
  const existing = (await store.get(key)) || [];
  const next = [...existing.filter(r => scholarshipDedupeKey(r) !== scholarshipDedupeKey(record)), record];
  await store.set(key, next);
  return record;
}

export async function setScholarshipStatus(candidateId, idOrName, status) {
  const store = getStore();
  const key = `scholarships:${candidateId}`;
  const existing = (await store.get(key)) || [];
  const needle = String(idOrName || '').toLowerCase();
  const next = existing.map(r => (r.id === idOrName || scholarshipDedupeKey(r) === needle) ? { ...r, status } : r);
  await store.set(key, next);
  return next;
}
