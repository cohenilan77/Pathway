// What a CV often leaves out, and how each degree asks for it: one question at
// a time, each of them skippable, and only when the file did not say it.
import { degreeKey } from './degrees.js';
import { normalizeProfileFacts } from './profile-facts.js';
import { notTakenYet, scoreFromAnswer } from './test-scores.js';
import { FILLER, NONE, SKIPPED } from './short-answers.js';
import { limitsOnly, statesPlan } from './intake-reading.js';

const test = (name, tests, kpi = 'testScore') => ({ question: `Have ${name} score? Type it.`, options: ['Not yet', 'Not needed'], kpi, tests });

export const PROFILE_QUESTIONS = {
  gapGrades: { question: 'What were your university grades?', options: ['Skip'], kpi: 'academic' },
  gapTest: test('a GMAT or GRE', ['GMAT', 'GRE']),
  gapLawTest: test('an LSAT', ['LSAT', 'GRE']),
  gapMedicalTest: test('an MCAT', ['MCAT']),
  gapEnglish: test('an IELTS or TOEFL', ['IELTS', 'TOEFL'], 'englishTest'),
  gapLeadership: { question: 'Have you led people or a project? Say what changed.', options: ['Not yet', 'Skip'], kpi: 'leadership', field: 'leadershipEvidence' },
  gapRecommenders: { question: 'Who could recommend you?', options: ['A manager who knows my work well', 'Someone senior, less closely', 'Nobody yet', 'Skip'], kpi: 'recommenders', field: 'recommenders' },
  gapProfessors: { question: 'Which professor or manager could recommend you?', options: ['A professor who knows my work well', 'A manager who knows my work well', 'Someone senior, less closely', 'Nobody yet', 'Skip'], kpi: 'recommenders', field: 'recommenders' },
  gapResearch: { question: 'Have you done research or a big project? Say what.', options: ['Not yet', 'Skip'], kpi: 'research', field: 'research' },
  gapPublications: { question: 'Have you published anything? A thesis or poster counts.', options: ['Not yet', 'Skip'], kpi: 'publications', field: 'publications' },
};

// The facts that weigh most for each degree. Smaller ones are not asked.
const BY_DEGREE = {
  mba: ['workYears', 'gapLeadership', 'gapGrades', 'gapTest', 'achievementsImpact', 'gapRecommenders'],
  llm: ['gapGrades', 'workYears', 'gapProfessors', 'gapEnglish', 'gapResearch'],
  masters: ['gapGrades', 'gapResearch', 'gapTest', 'workYears', 'gapProfessors'],
  jd: ['gapGrades', 'gapLawTest', 'workYears', 'gapProfessors'],
  md: ['gapGrades', 'gapMedicalTest', 'gapResearch', 'gapProfessors'],
  phd: ['gapResearch', 'gapGrades', 'gapProfessors', 'gapPublications'],
};
BY_DEGREE.emba = BY_DEGREE.mba;
BY_DEGREE.mpp = BY_DEGREE.masters;

export const gapsFor = profile => BY_DEGREE[degreeKey(profile)] || [];
export const gapKpi = field => PROFILE_QUESTIONS[field]?.kpi || field;
export const FILE_READ = 'I read your CV. A few things are not in it, so I will ask.';

// The profile fields an answer fills, {} when it was skipped, or null when it is
// not an answer to this question.
export function profileAnswer(id, value) {
  const item = PROFILE_QUESTIONS[id];
  const answer = String(value || '').trim();
  if (!item || !answer || /[?？؟]/.test(answer) || FILLER.test(answer)) return null;
  if (SKIPPED.test(answer)) return {};
  if (item.tests) {
    const english = item.kpi === 'englishTest';
    if (/\bnot? need(?:ed)?\b|\bwaived?\b|\bexempt\b|\bnot required\b/i.test(answer)) return { [english ? 'englishNotNeeded' : 'testNotNeeded']: true };
    const found = scoreFromAnswer(answer, item.tests);
    if (found) {
      const name = `${found.testType}${found.testFocus && /focus/i.test(answer) ? ' Focus' : ''} ${found.testScore}`;
      return { [found.testType.toLowerCase()]: found.testScore, ...(/^(?:IELTS|TOEFL)$/.test(found.testType) ? {} : { testScore: name, testType: found.testType }) };
    }
    return NONE.test(answer) || notTakenYet(answer) ? { [english ? 'englishAnswer' : 'testAnswer']: 'Not yet' } : null;
  }
  // What someone wants to do, or where and for how much, is not evidence.
  if (statesPlan(answer) || limitsOnly(answer)) return null;
  if (id === 'gapGrades') return NONE.test(answer) ? {} : { grades: answer };
  return { [item.field]: NONE.test(answer) ? 'None' : answer };
}

const has = value => (Array.isArray(value) ? value.length > 0 : value != null && value !== '' && value !== false);
const HAS = {
  workYears: facts => facts.experience.workYears != null,
  achievementsImpact: facts => has(facts.experience.achievements) || has(facts.experience.quantifiedImpact) || facts.experience.achievementsExplicitlyNone,
  gapGrades: facts => facts.academics.gpa != null || !!facts.academics.gpaWritten,
  gapTest: (facts, profile) => facts.testing.testScore != null || facts.testing.testOptional || facts.testing.testNotNeeded || !!profile.testAnswer,
  gapEnglish: (facts, profile) => facts.testing.englishScore != null || facts.testing.englishNotNeeded || !!profile.englishAnswer,
  gapLeadership: ({ leadership }, profile) => leadership.managedPeople || leadership.teamSize > 0 || has(leadership.ledProjects) || has(leadership.leadershipScope) || has(leadership.impactEvidence) || leadership.explicitlyNone || has(profile.leadershipEvidence),
  gapRecommenders: ({ recommenders }) => has(recommenders.strongestRecommenders) || recommenders.directEvaluatorConfirmed || recommenders.explicitlyNone,
  // What someone wants to research is not research they have done.
  gapResearch: ({ research }, profile) => has(profile.research) || has(profile.researchExperience) || has(research.publications) || !!research.thesis || research.researchExplicitlyNone,
  gapPublications: ({ research }) => has(research.publications) || !!research.thesis || research.publicationsExplicitlyNone,
};
HAS.gapLawTest = HAS.gapTest;
HAS.gapMedicalTest = HAS.gapTest;
HAS.gapProfessors = HAS.gapRecommenders;

// What is still missing for this degree, most important first.
export function profileGaps(profile = {}) {
  const facts = normalizeProfileFacts(profile, {}, {});
  return gapsFor(profile).filter(field => !HAS[field](facts, profile));
}

