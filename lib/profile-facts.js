import { withoutAppText } from './app-text.js';
import { withoutDeferred } from './deferred.js';
import { gradesOf } from './grades.js';
import { admissionTest, allScores, comparableScore, possibleScore, scoresIn } from './test-scores.js';

export function parseNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  const match = value.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

export function inferTrack(profile = {}) {
  const category = String(profile.category || '');
  const degree = String(profile.degree || profile.program || profile.programType || '').toLowerCase();
  if (category === 'Undergraduate') return 'Undergraduate';
  if (category === 'Postgraduate / Doctoral' || /phd|doctoral|doctorate/.test(degree)) return 'Postgraduate / Doctoral';
  if (/mba/.test(degree)) return 'MBA';
  if (/\bll\.?\s?m\b|master of laws/.test(degree)) return 'LLM';
  if (category === 'Personal Development') return 'Personal Development';
  return 'Graduate';
}

export function inferSubjectFamily(profile = {}) {
  const text = `${profile.subjectFamily || ''} ${profile.degree || ''} ${profile.field || ''} ${profile.intendedMajor || ''} ${profile.industry || ''}`.toLowerCase();
  if (/business|mba|finance|management|marketing/.test(text)) return 'business';
  if (/law|llm|jd|legal/.test(text)) return 'law';
  if (/medicine|medical|health|md\b/.test(text)) return 'health';
  if (/design|art|media|creative|mfa|portfolio/.test(text)) return 'arts-design';
  if (/computer|engineering|technology|data|science|stem|math/.test(text)) return 'stem';
  if (/policy|government|politic|social/.test(text)) return 'social-science-policy';
  if (/education|teaching/.test(text)) return 'education';
  return profile.subjectFamily || null;
}

// "None" is an answer, never a piece of evidence.
const NOTHING = /^\s*(?:none|no|nope|not yet|nothing(?: yet)?|nobody(?: yet)?|no evidence|n\/a|skip)[\s.!]*$/i;
function array(value) {
  return [value].flat().filter(item => item && !(typeof item === 'string' && NOTHING.test(item)));
}

function bool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return /^(true|yes|confirmed|met)$/i.test(value.trim());
  return false;
}

function explicitlyNone(value) {
  return value === false || (typeof value === 'string' && NOTHING.test(value) && !/skip|n\/a/i.test(value))
    || (Array.isArray(value) && value.length > 0 && value.every(item => typeof item === 'string' && explicitlyNone(item)));
}

function firstNumber(...values) {
  for (const value of values) {
    const parsed = parseNumber(value);
    if (parsed != null) return parsed;
  }
  return null;
}

const TEST_NAMES = 'GMAT|GRE|SAT|ACT|LSAT|MCAT|IELTS|TOEFL|EA';

// A score as written, under the test it names: "LSAT 168" is never a GMAT.
export function readTestScore(value) {
  const text = String(value ?? '').trim();
  const type = text.match(new RegExp(`\\b(${TEST_NAMES})\\b`, 'i'))?.[1].toUpperCase() || '';
  const named = Object.values(scoresIn(text)).find(item => item.testType === type);
  return { testType: type || null, testScore: named?.testScore ?? parseNumber(text) };
}

// What the Settings box shows, and what it saves. The score that was shown is
// cleared so it cannot come back under its old name; other tests are kept.
export function testScoreText(profile = {}) {
  const { testType, testScore } = testFact(profile, {});
  if (testScore == null) return String(profile.testScore || '').trim();
  return [testType, testScore].filter(Boolean).join(' ');
}

export function testScoreFields(value, profile = {}) {
  const text = String(value ?? '').trim();
  const shown = testFact(profile, {}).testType?.toLowerCase();
  const { testType, testScore } = readTestScore(text);
  return {
    ...(shown && profile[shown] !== undefined ? { [shown]: '' } : {}),
    ...(profile.tests ? { tests: null } : {}),
    testScore: text,
    testType: testType || '',
    ...(testType && testScore != null ? { [testType.toLowerCase()]: testScore } : {}),
    ...Object.fromEntries(['SAT', 'ACT'].filter(type => profile[`${type.toLowerCase()}Score`] !== undefined)
      .map(type => [`${type.toLowerCase()}Score`, type === testType && testScore != null ? testScore : ''])),
  };
}

function testFact(profile, scores) {
  // The latest score written, when it names its test or was typed without one.
  const written = readTestScore(profile.testScore);
  if (written.testScore != null && possibleScore(written.testType, written.testScore) && !/^(?:IELTS|TOEFL)$/.test(written.testType || '')
    && (written.testType || profile.testType === '')) return { ...written, testFocus: /focus/i.test(String(profile.testScore)) };
  const found = admissionTest(allScores(profile, scores));
  if (found) return found;
  const namedType = String(profile.testType || profile.standardizedTest?.type || '').toUpperCase() || null;
  const score = firstNumber(profile.testScore, profile.standardizedTest?.score);
  return { testType: namedType, testScore: /^(?:IELTS|TOEFL)$/.test(written.testType || namedType || '') || (namedType && !possibleScore(namedType, score)) ? null : score };
}

function englishFact(profile) {
  const all = allScores(profile, {});
  const named = String(profile.englishTestType || profile.englishTest?.type || '').toUpperCase();
  const score = firstNumber(profile.englishScore, profile.englishTest?.score);
  const own = all.IELTS || all.TOEFL;
  return {
    englishTestType: named || own?.testType || null,
    englishScore: score ?? own?.testScore ?? null,
    englishNotNeeded: bool(profile.englishNotNeeded),
  };
}

// Who could recommend the student, and how well they know the work.
const KNOWS_WORK = /\b(?:boss|manager|supervisor|professor|advis[eo]r|teacher|partner|lecturer|tutor|director|coach|counsell?or|principal|mentor)s?\b/i;
const KNOWS_WELL = /\b(?:knows? (?:me|my work|us) (?:very )?well|works? closely|worked closely|knows? me closely)\b/i;
const NOT_WELL = /\b(?:less closely|not (?:very |so )?(?:well|closely))\b/i;

// A team size or a result written in the student's own sentence.
export const TEAM = [/team of (?:about |over |around )?(\d+)/i, /\b(\d+)[- ](?:person|people|member) team/i, /(?:managed|led|supervised|manage|lead)\s+(?:a |an |about |over )?(\d+)\s+(?:people|employees|engineers|staff|reports|soldiers|developers|analysts)/i];
const MEASURED = /\d\s*(?:%|percent\b|x\b)|[$€£₪¥]\s*\d|\d\s*(?:million|billion|thousand)\b|\b(?:doubled|tripled|halved)\b|\bfrom \d[\d.,]*\w* to \d/i;
const words = items => items.filter(item => typeof item === 'string');
const teamIn = (items) => {
  for (const text of words(items).filter(item => !/\b(?:reported to|part of|member of|joined)\b/i.test(item))) for (const pattern of TEAM) { const size = Number(text.match(pattern)?.[1]); if (size > 0) return size; }
  return null;
};
const filledOr = (given, items) => (given.length ? given : words(items).filter(text => MEASURED.test(text)));

export function normalizeProfileFacts(saved = {}, scores = {}, raw = {}) {
  const profile = withoutDeferred(withoutAppText(saved));
  // Fields the candidate has already been asked to confirm once
  // (deterministic-kpi-response.js records these on profile.profileCompleteness.askedFields
  // so it isn't re-asked). Scorers read this back to resolve a KPI that would
  // otherwise stay permanently null/needsConfirmation forever.
  const askedFields = array(
    profile.profileCompleteness?.askedFields
    || profile.candidateFacts?.profileCompleteness?.askedFields,
  );
  const gpa = gradesOf(profile, raw);
  const academicRecord = profile.transcriptStrength
    || profile.academics?.transcriptStrength
    || profile.academic
    || profile.academicRecord
    || profile.education
    || profile.degrees
    || (profile.usualGrades !== 'Skip' && profile.usualGrades)
    || (typeof profile.grades === 'string' && profile.grades)
    || gpa.gpaWritten
    || null;
  const test = testFact(profile, scores);
  const sourceFields = [];
  const missingFields = [];
  const note = (key, present) => (present ? sourceFields : missingFields).push(key);
  note('gpa', gpa.gpa != null || array(academicRecord).length > 0);
  note('testScore', test.testScore != null || bool(profile.testOptional));
  const workYears = firstNumber(
    profile.workYears, profile.yearsExperience, profile.yearsOfExperience, profile.experienceYears,
    profile.workExperienceYears, profile.work_experience_years, profile.workExperience,
    profile.professionalExperience, profile.experience?.workYears, profile.experience?.years,
  );
  note('workYears', workYears != null);
  const achievements = array(profile.achievementsImpact || profile.achievements || profile.keyAchievements || profile.majorAchievements || profile.professionalAchievements || profile.experience?.achievements);
  const ledWords = array(profile.leadershipEvidence || profile.leadershipScope || profile.leadership?.scope);
  const activities = [
    ...array(profile.activities || profile.extracurriculars),
    ...array(profile.community || profile.communityActivities || profile.communityInvolvement),
  ];
  const awards = array(profile.awards || profile.honors || profile.awardsProjects);
  // researchDirection is the PhD-track extraction field name (lib/candidate-facts.js,
  // lib/candidate-kpi-schemas.js) for research interests/direction. It carries real
  // research signal even with no formal "experience" entry yet, so it counts here too.
  const ownResearch = array(profile.researchExperience || profile.research?.experience || (typeof profile.research === 'string' || Array.isArray(profile.research) ? profile.research : null));
  const noResearch = explicitlyNone(profile.research) || explicitlyNone(profile.researchExperience);
  const researchExperience = ownResearch.length || noResearch ? ownResearch : array(profile.researchDirection);
  const publications = array(profile.publications || profile.research?.publications);
  const recommenders = array(profile.recommenders || profile.strongestRecommenders || profile.recommendations);
  // postPhdGoal is the PhD-track equivalent of postMbaGoal — without this alias a
  // stated post-PhD goal (e.g. "tenure track academia") was silently dropped.
  const careerGoal = profile.careerGoal || profile.postDegreeRole || profile.postMbaGoal || profile.postMBAGoal || profile.postPhdGoal || profile.targetRole || profile.goals?.career || null;
  note('careerGoal', !!careerGoal);
  note('recommenders', recommenders.length > 0);

  return {
    category: profile.category || null,
    track: inferTrack(profile),
    degree: profile.degree || profile.program || null,
    subjectFamily: inferSubjectFamily(profile),
    targetCountries: array(profile.targetCountries || profile.countries || profile.destination),
    targetSchools: array(profile.targetSchools || profile.chosenSchools || raw.chosenSchools),
    academics: {
      ...gpa,
      // A CV degree/education record is a valid academic baseline even when
      // it does not include a GPA. Keep it as evidence, not as an invented GPA.
      transcriptStrength: academicRecord,
      academicRigor: profile.academicRigor || profile.academics?.academicRigor || null,
      prerequisitesMet: profile.prerequisitesMet == null ? null : bool(profile.prerequisitesMet),
      missingPrerequisites: array(profile.missingPrerequisites || profile.academics?.missingPrerequisites),
    },
    testing: {
      ...test,
      testComparable: comparableScore(test),
      ...englishFact(profile),
      testOptional: bool(profile.testOptional),
      testNotNeeded: bool(profile.testNotNeeded),
      missingTest: test.testScore == null && !bool(profile.testOptional) && !bool(profile.testNotNeeded),
    },
    experience: {
      workYears,
      workYearsConfirmed: askedFields.includes('professional'),
      currentRole: profile.currentRole || profile.role || profile.jobTitle || profile.currentPosition || profile.experience?.currentRole || null,
      currentCompany: profile.currentCompany || profile.company || profile.employer || profile.organization || profile.experience?.currentCompany || null,
      companies: array(profile.companies || profile.employers || profile.workHistory?.map?.(item => item.company)),
      roleSeniority: profile.roleSeniority || profile.seniority || profile.currentRole || profile.experience?.roleSeniority || null,
      employerStrength: profile.employerStrength || profile.employerBrand || profile.companyStrength || profile.experience?.employerStrength || null,
      careerProgression: profile.careerProgression || profile.progression || profile.promotions || profile.experience?.careerProgression || null,
      progressionExplicitlyNone: explicitlyNone(profile.careerProgression) || explicitlyNone(profile.promotions),
      achievements,
      achievementsExplicitlyNone: explicitlyNone(profile.achievementsImpact) || explicitlyNone(profile.achievements) || explicitlyNone(profile.hasAchievements),
      quantifiedImpact: filledOr(array(profile.quantifiedImpact || profile.impactMetrics || profile.measurableImpact || profile.experience?.quantifiedImpact), achievements),
      careerGapFlagged: bool(profile.careerGapFlagged),
      careerGapExplanation: profile.careerGapExplanation || null,
      internationalExposure: array(profile.internationalExposure || profile.crossBorderExperience),
      internationalCountries: array(profile.countriesWorked || profile.countriesLivedWorked || profile.internationalExperience || profile.experience?.countries),
      languages: array(profile.languages || profile.languageSkills),
    },
    leadership: {
      managedPeople: bool(profile.managedPeople ?? profile.peopleManagement ?? profile.leadership?.managedPeople),
      teamSize: firstNumber(profile.teamSize, profile.leadership?.teamSize) ?? teamIn(ledWords),
      ledProjects: array(profile.ledProjects || profile.projectsLed || profile.leadership?.ledProjects),
      leadershipScope: profile.leadershipScope || profile.leadershipEvidence || profile.leadership?.scope || null,
      impactEvidence: filledOr(array(profile.leadershipImpact || profile.leadershipAchievements || profile.leadership?.impactEvidence), ledWords),
      explicitlyNone: explicitlyNone(profile.leadershipEvidence) || explicitlyNone(profile.hasLeadership) || (Object.hasOwn(profile, 'managedPeople') && profile.managedPeople === false && explicitlyNone(profile.leadershipScope)),
    },
    activities: {
      activities,
      activitiesExplicitlyNone: !activities.length && !profile.strongestActivity && explicitlyNone(profile.activities ?? profile.extracurriculars),
      serviceExplicitlyNone: explicitlyNone(profile.serviceAwards) || explicitlyNone(profile.volunteering),
      depthYears: firstNumber(profile.activityDepthYears, profile.volunteeringYears, profile.activitiesDepthYears),
      strongestActivity: profile.strongestActivity || null,
      awards,
      volunteeringYears: firstNumber(profile.volunteeringYears, profile.communityYears, profile.activities?.volunteeringYears),
      communityImpact: profile.communityImpact || profile.communityContribution || profile.community || null,
      communityExplicitlyNone: explicitlyNone(profile.community) || explicitlyNone(profile.communityInvolvement) || explicitlyNone(profile.hasCommunityActivities),
    },
    research: {
      researchExperience,
      publications,
      researchExplicitlyNone: noResearch,
      publicationsExplicitlyNone: explicitlyNone(profile.publications),
      thesis: profile.thesis || profile.research?.thesis || null,
      methods: array(profile.methods || profile.research?.methods),
      // Deliberately NOT falling back to researchDirection/researchField here:
      // facultyFit()'s high tier means "named faculty/lab/supervisor alignment,"
      // which a bare research-interests statement doesn't establish. Its medium
      // tier ("research direction exists, alignment broad") already fires once
      // researchExperience picks up researchDirection above — that's the correct
      // signal strength for research interests alone, with no named supervisor.
      facultyFitEvidence: array(profile.facultyFitEvidence || profile.targetFaculty || profile.research?.facultyFitEvidence),
    },
    narrative: {
      goalClarity: profile.goalClarity || null,
      whyNow: profile.whyNow || profile.timingReason || null,
      // researchDirection/researchField is the PhD analog of "why this degree" —
      // there is no separate PhD-specific "why" field extracted today.
      whyDegree: profile.whyDegree || profile.whyMBA || profile.mbaMotivation || profile.degreeMotivation || profile.researchDirection || profile.researchField || null,
      careerGoal,
      storyStrength: profile.storyStrength || null,
    },
    recommenders: {
      strongestRecommenders: recommenders,
      directEvaluatorConfirmed: bool(profile.directEvaluatorConfirmed ?? profile.recommenderDirectEvaluator ?? recommenders.some(item => KNOWS_WORK.test(JSON.stringify(item)) && !NOT_WELL.test(JSON.stringify(item)))),
      explicitlyNone: !recommenders.length && explicitlyNone(profile.recommenders),
      recommenderStatus: profile.recommenderStatus || null,
      evidenceSpecificity: profile.recommenderEvidenceSpecificity || (recommenders.some(item => KNOWS_WELL.test(JSON.stringify(item))) ? 'strong' : null),
    },
    evidence: {
      sourceFields,
      missingFields,
      confidenceByField: Object.fromEntries([...sourceFields.map(key => [key, 'high']), ...missingFields.map(key => [key, 'low'])]),
      askedFields,
    },
  };
}
