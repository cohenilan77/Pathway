// 2026-07-09 emergency hotfix: deterministic handler for undergrad
// school-list requests ("show me schools", "which schools should I look
// at", etc.). Bypasses the LLM entirely for the core matching — see
// lib/hybrid-coordinator.js's looksLikeUndergradSchoolListRequest check,
// which routes matching turns here instead of the grad-shaped AdvisorAgent
// <PROGRAMS> flow that previously looped on fabricated dead chips.
import { parseScoreFacts } from '../candidate-facts.js';
import { majorToCategory, matchUndergradSchools, UNDERGRAD_SCHOOLS } from './known-schools.js';
import { formatOptionsAsArrowPipe } from '../agents/tools/respond-with-options.js';
import { pushTopic } from './stage-tracker.js';
import { updateCandidateProfile } from '../agents/tools/update.js';
import { getCachedScholarships } from '../scholarships/scholarship-cache.js';
import { GRADES_QUESTION, GRADE_QUESTION, MAJOR_QUESTION, SCORE_QUESTION, looksLikeUndergradSchoolListRequest, pendingListQuestion } from './school-list-intent.js';
import { hasTestScore, testScores } from './level.js';
import { COMPLETE_PROFILE, undergradGaps } from './profile-questions.js';
import { SHOW_US, asksForUs, covered, notCovered, uncoveredPlaces } from './coverage.js';
import { excludedFrom, statedPlaces } from '../exclusions.js';
import { undergradFreeExhausted } from '../undergrad-free-tier.js';

const HOTFIX_SOURCE_TAG = 'hotfix_school_list';

// Cheap regex extraction — not an LLM call — so a kid who mentions their
// grade/SAT/GPA/major in the SAME message (or a handful of turns) as their
// school-list request doesn't get asked for it again next turn, closing the
// "40 turns, nothing saved" gap this specific flow used to have.
// "11th grade", "Grade 11" and a bare "11th", but not "grade 9 in maths".
const GRADE_RE = /\b(9|10|11|12)(?:th|st|nd|rd)?\s*grade\b|\bgrade\s*(9|10|11|12)\b(?!\s+in\b)|^\s*(9|10|11|12)th\s*$/i;
const TARGET_TERM_RE = /Fall\s*20(2[6-9]|3\d)/i;
const CS_INTEREST_RE = /coding|programming|computer science|software/i;
const LIFE_SCIENCES_INTEREST_RE = /biology|life sciences?|pre-?med|medicine|health|neuroscience|biomedical|environmental science|sustainability/i;
const ENGINEERING_INTEREST_RE = /engineering|building things|robotics/i;
const BUSINESS_INTEREST_RE = /business|finance|economics|entrepreneur/i;
const HUMANITIES_INTEREST_RE = /humanities|english|writing|history|political science|social science/i;
const LARGE_RESEARCH_RE = /large research universit|big research universit|research universit/i;
const US_ANYWHERE_RE = /anywhere in (?:the )?(?:us|u\.s\.|usa|united states)|open anywhere in (?:the )?(?:us|u\.s\.|usa|united states)/i;
const AID_RE = /affordability|financial aid|need aid|scholarship|merit aid|don't want debt|do not want debt/i;

function academicInterestFromValue(value) {
  const text = Array.isArray(value) ? value.join(' ') : String(value || '');
  if (CS_INTEREST_RE.test(text)) return 'Computer Science';
  if (LIFE_SCIENCES_INTEREST_RE.test(text)) return 'Life Sciences';
  if (ENGINEERING_INTEREST_RE.test(text)) return 'Engineering';
  if (BUSINESS_INTEREST_RE.test(text)) return 'Business';
  if (HUMANITIES_INTEREST_RE.test(text)) return 'Humanities';
  return '';
}

function extractProfileHints(texts) {
  const hints = {};
  for (const text of texts) {
    const t = String(text || '');
    const read = parseScoreFacts(t);
    if (read.sat) hints.satScore = read.sat;
    if (read.act) hints.actScore = read.act;
    if (read.gpa != null) hints.gpa = read.gpa;
    if (read.gpaScale) hints.gpaScale = read.gpaScale;
    if (read.grades) hints.grades = read.grades;
    const grade = t.match(GRADE_RE);
    if (grade) hints.grade = grade[1] || grade[2] || grade[3];
    const term = t.match(TARGET_TERM_RE);
    if (term) hints.targetTerm = `Fall 20${term[1]}`;
    if (CS_INTEREST_RE.test(t)) hints.intendedMajorHint = 'Computer Science';
    if (LIFE_SCIENCES_INTEREST_RE.test(t)) hints.intendedMajorHint = 'Life Sciences';
    if (ENGINEERING_INTEREST_RE.test(t)) hints.intendedMajorHint = 'Engineering';
    if (BUSINESS_INTEREST_RE.test(t)) hints.intendedMajorHint = 'Business';
    if (HUMANITIES_INTEREST_RE.test(t)) hints.intendedMajorHint = 'Humanities';
    if (LARGE_RESEARCH_RE.test(t)) hints.universityStyle = 'Large research university';
    if (US_ANYWHERE_RE.test(t)) hints.countries = ['USA'];
    if (AID_RE.test(t)) hints.affordabilityPreference = 'Affordability / financial aid';
  }
  return hints;
}

// Only fills fields the profile doesn't already have — idempotent, never
// overwrites a real saved value with a regex guess.
function missingFieldPatch(profile, hints) {
  const patch = {};
  if (hints.grade && profile.grade == null) patch.grade = hints.grade;
  if (hints.gpa != null && profile.gpa == null) patch.gpa = hints.gpa;
  if (hints.gpaScale && patch.gpa != null) patch.gpaScale = hints.gpaScale;
  if (hints.grades && profile.grades == null) patch.grades = hints.grades;
  if (hints.satScore != null && profile.satScore == null) patch.satScore = hints.satScore;
  if (hints.actScore != null && profile.actScore == null) patch.actScore = hints.actScore;
  if (hints.targetTerm && profile.targetTerm == null) patch.targetTerm = hints.targetTerm;
  const existingInterest = academicInterestFromValue(profile.intendedMajor || profile.subjects || profile.interests || profile.pathwayType);
  if ((hints.intendedMajorHint || existingInterest) && profile.intendedMajor == null) {
    patch.intendedMajor = hints.intendedMajorHint || existingInterest;
  }
  if (hints.universityStyle && profile.universityStyle == null) patch.universityStyle = hints.universityStyle;
  if (hints.countries && profile.countries == null) patch.countries = hints.countries;
  if (hints.affordabilityPreference && profile.affordabilityPreference == null) patch.affordabilityPreference = hints.affordabilityPreference;
  return patch;
}

// What a short reply to one of the list questions says.
function answerPatch(question, message, profile) {
  const reply = String(message).trim();
  // Asking for the list again does not answer the question.
  if (looksLikeUndergradSchoolListRequest(reply)) return {};
  if (question === GRADE_QUESTION) {
    const grade = reply.match(/\b(9|10|11|12)(?:th)?\b/i);
    return grade ? { grade: grade[1] } : {};
  }
  if (question === MAJOR_QUESTION) {
    if (profile.intendedMajor) return {};
    if (/not sure|don'?t know|no idea|undecided/i.test(reply)) return { intendedMajor: 'Undecided' };
    return { intendedMajor: academicInterestFromValue(reply) || reply };
  }
  if (question === GRADES_QUESTION) {
    const usual = ['Mostly A', 'A and B', 'Mostly B or lower'].find(option => option.toLowerCase() === reply.toLowerCase());
    return { usualGrades: usual || (/^(?:skip|not sure|no|i don'?t know)\b/i.test(reply) ? 'Skip' : reply) };
  }
  if (question === SCORE_QUESTION) {
    const act = reply.match(/^(?:ACT\D{0,10})?\b([1-9]|[12]\d|3[0-6])(?:\s*ACT)?$/i);
    const sat = reply.match(/\b(1[0-6]\d\d|[4-9]\d\d)\b/);
    const found = sat ? { satScore: Number(sat[1]) } : act ? { actScore: Number(act[1]) } : null;
    if (!found) return hasTestScore(profile) ? {} : { testAnswer: 'Not yet' };
    const named = sat ? `SAT ${sat[1]}` : `ACT ${act[1]}`;
    return { ...found, ...(profile.testScore ? {} : { testScore: named }) };
  }
  return {};
}

const answered = value => [].concat(value ?? []).some(item => String(item).trim() !== '');

function turn({ message, options = [], statePatch = {}, metadata = {} }) {
  return {
    agent: 'UndergradSchoolList',
    message: formatOptionsAsArrowPipe({ message, options }),
    statePatch,
    metadata: { source: HOTFIX_SOURCE_TAG, ...metadata },
  };
}

function withTopic(profile, topic) {
  const lastTopics = Array.isArray(profile.undergradStageTracker?.lastTopics) ? profile.undergradStageTracker.lastTopics : [];
  return { ...profile, askingProfile: null, undergradStageTracker: { lastTopics: pushTopic(lastTopics, topic) } };
}

function logSchoolListTurn(candidateId, details = {}) {
  console.info('[undergrad-school-list]', {
    candidateId,
    intent: 'school_list',
    toolsAttempted: ['deterministic_school_matcher'],
    factsSaved: details.factsSaved || [],
    programsSavedCount: details.programsSavedCount || 0,
    finalResponse: details.finalResponse || 'question',
    reason: details.reason || '',
  });
}

export async function handleUndergradSchoolListRequest(candidateId, message, candidateState = {}, conversationHistory = []) {
  const rawProfile = candidateState.profile || {};

  // Scan the current message plus a handful of recent turns (oldest first,
  // current message last so it wins on conflicting mentions) for cheap
  // regex-extractable facts, and merge in only what the profile doesn't
  // already have. Persisted via the same updateCandidateProfile the rest of
  // the app uses; the canonical read path (candidateState.profile) is kept
  // in sync through the statePatch this function returns below.
  // Older turns count too, but only the student's own words: a fact given
  // early in a long chat must not be asked for again.
  const older = conversationHistory.slice(0, -8).filter(h => h?.role === 'user');
  const recentTexts = [...older, ...conversationHistory.slice(-8)].map(h => h?.text ?? h?.content).filter(text => typeof text === 'string').concat(message);
  const hints = extractProfileHints(recentTexts);
  const found = missingFieldPatch(rawProfile, hints);
  const pending = pendingListQuestion(message, conversationHistory);
  const profilePatch = { ...found, ...answerPatch(pending, message, { ...rawProfile, ...found }) };
  if (Object.keys(profilePatch).length) {
    await updateCandidateProfile(candidateId, profilePatch).catch(() => {});
  }
  const profile = { ...rawProfile, ...profilePatch };
  // Asking for the US by name adds it to what was said, and never replaces it.
  if (asksForUs(message) && statedPlaces(profile).length && !statedPlaces(profile).some(covered) && !excludedFrom(profile)?.includes('USA')) {
    profile.countries = [...statedPlaces(profile), 'USA'];
    delete profile.targetCountries;
    profilePatch.countries = profile.countries;
  }
  const factsSaved = Object.keys(profilePatch);

  if (!profile.grade) {
    logSchoolListTurn(candidateId, { factsSaved, reason: 'missing_grade', finalResponse: 'question' });
    return turn({
      message: GRADE_QUESTION,
      options: ['9th', '10th', '11th', '12th'],
      statePatch: { profile: withTopic(profile, `${HOTFIX_SOURCE_TAG}:missing_grade`) },
      metadata: { reason: 'missing_grade' },
    });
  }
  // Each question is asked once. A grade is the one thing a list cannot do without.
  const askedBefore = question => conversationHistory.some(entry => entry?.role !== 'user' && String(entry?.text || '').includes(question));
  const listAsked = Array.isArray(profile.listAsked) ? profile.listAsked : [];
  if (!profile.intendedMajor && askedBefore(MAJOR_QUESTION)) profile.intendedMajor = 'Undecided';
  if (!profile.intendedMajor) {
    logSchoolListTurn(candidateId, { factsSaved, reason: 'missing_major', finalResponse: 'question' });
    return turn({
      message: MAJOR_QUESTION,
      options: ['CS / Software', 'Engineering', 'Life Sciences', 'Humanities', 'Business', 'Not sure yet'],
      statePatch: { profile: withTopic(profile, `${HOTFIX_SOURCE_TAG}:missing_major`) },
      metadata: { reason: 'missing_major' },
    });
  }

  const existingPrograms = Array.isArray(candidateState.programs) ? candidateState.programs : [];
  // A list made before the countries changed is made again when asked for.
  if (!profile.listOutdated && existingPrograms.some(p => p.sourceTag === HOTFIX_SOURCE_TAG)) {
    logSchoolListTurn(candidateId, { factsSaved, programsSavedCount: 0, reason: 'already_has_list', finalResponse: 'action' });
    return turn({
      message: 'You already have a school list — want me to filter it (region, size, track team), or explain any of the schools on it?',
      options: ['Filter by region', 'Add track team priority', 'Explain a school', 'Looks good for now'],
      statePatch: Object.keys(profilePatch).length ? { profile } : {},
      metadata: { reason: 'already_has_list' },
    });
  }

  // None of the places asked for is in the checked list: that is said instead of
  // showing other schools as if they answered.
  const uncovered = uncoveredPlaces(profile);
  if (uncovered.length && !statedPlaces(profile).some(covered)) {
    logSchoolListTurn(candidateId, { factsSaved, reason: 'places_not_covered', finalResponse: 'action' });
    return turn({
      message: `${notCovered(uncovered)} I keep that as your choice and will not show others as if they fit.`,
      options: excludedFrom(profile)?.includes('USA') ? [] : [SHOW_US],
      statePatch: { profile: withTopic(profile, `${HOTFIX_SOURCE_TAG}:places_not_covered`) },
      metadata: { reason: 'places_not_covered' },
    });
  }

  // Grades, then a test score from grade 10, asked once each before a first list.
  // Someone past the free chat could not answer, so they get the list as it is.
  const year = Number(String(profile.grade).replace(/\D/g, ''));
  if (!existingPrograms.length && !undergradFreeExhausted(conversationHistory, profile)) {
    const wasAsked = (key, question) => listAsked.includes(key) || askedBefore(question);
    const ask = !['usualGrades', 'gpa', 'grades', 'academic'].some(key => answered(profile[key])) && !wasAsked('grades', GRADES_QUESTION) ? 'grades'
      : year >= 10 && !hasTestScore(profile) && !['testAnswer', 'testScore', 'tests', 'sat', 'act'].some(key => answered(profile[key])) && !wasAsked('score', SCORE_QUESTION) ? 'score' : null;
    if (ask) {
      logSchoolListTurn(candidateId, { factsSaved, reason: `missing_${ask}`, finalResponse: 'question' });
      return turn({
        message: ask === 'grades' ? GRADES_QUESTION : SCORE_QUESTION,
        options: ask === 'grades' ? ['Mostly A', 'A and B', 'Mostly B or lower', 'Skip'] : ['Not yet'],
        statePatch: { profile: withTopic({ ...profile, listAsked: [...listAsked, ask] }, `${HOTFIX_SOURCE_TAG}:missing_${ask}`) },
        metadata: { reason: `missing_${ask}` },
      });
    }
  }

  // Cache-only lookup (no live web_search here — that would make school-list
  // generation slow/expensive on every request). Real scholarship data for
  // a school only appears once someone has actually searched for it via
  // lookup_scholarships/cache_scholarship_results (chat, either track) — see
  // lib/scholarships/scholarship-cache.js. Nothing here ever fabricates.
  const scholarshipEntries = await Promise.all(
    UNDERGRAD_SCHOOLS.map(async school => {
      const { found, scholarships } = await getCachedScholarships({ schoolName: school.name });
      return [school.name, found ? scholarships[0] : null];
    }),
  );
  const scholarshipCache = Object.fromEntries(scholarshipEntries.filter(([, entry]) => entry));

  const matches = matchUndergradSchools({
    ...profile,
    targetRegions: profile.targetRegions,
    activities: profile.activities,
    hasNCAATrackInterest: /track|cross.?country|running/i.test(String(profile.activities || '')),
    sizeTier: profile.sizeTier,
    setting: profile.setting,
    affordabilityPreference: profile.affordabilityPreference,
  }, { scholarshipCache });

  const listLabel = year && year <= 10 ? 'an early exploratory starting list' : 'a starting list';
  const unsorted = profile.intendedMajor !== 'Undecided' && !majorToCategory(profile.intendedMajor);
  const major = profile.intendedMajor === 'Undecided' || unsorted ? '' : profile.intendedMajor;
  const intro = `Based on grade ${profile.grade}${major ? `, ${major} focus` : ''}${profile.gpa ? `, GPA ${profile.gpa}` : ''}${testScores(profile).sat ? `, SAT ${testScores(profile).sat}` : ''}, here's ${listLabel}:`;
  const counts = Object.fromEntries(['Reach', 'Target', 'Likely', 'Selective', 'More open'].map(group => [group, matches.filter(school => school.group === group).length]));
  const mix = Object.entries(counts).filter(([, count]) => count).map(([group, count]) => `${count} ${group}`).join(', ');
  const levelled = counts.Target + counts.Likely > 0;
  const missing = matches.find(school => !school.level)?.levelReason;
  const scholarshipCallouts = matches.filter(school => school.scholarshipNote).map(school => `${school.name}: ${school.scholarshipNote.replace(/\.\s*$/, '')}`);
  const lines = [
    intro,
    `${mix}.`,
    uncovered.length ? `These are all in the US. ${notCovered(uncovered)}` : null,
    unsorted ? `I cannot sort schools by ${profile.intendedMajor} yet, so check each one teaches it.` : null,
    scholarshipCallouts.length ? `Scholarships: ${scholarshipCallouts.join('; ')}.` : null,
    missing || (levelled && !counts.Likely ? 'None of these is Likely yet. Want me to look for one?' : 'Want to see why one is a Reach?'),
  ].filter(Boolean);

  const programs = matches.map(school => ({
    name: school.name,
    location: school.location,
    ...(school.level ? { tier: school.level, fit: school.fit } : { levelUnset: true, tierLabel: school.group }),
    notes: school.reasonWhy,
    selectivitySource: school.selectivitySource,
    admitRate: school.admitRate,
    admitRateSource: school.admitRateSource,
    scholarshipNote: school.scholarshipNote || null,
    programGroup: 'Undergraduate',
    sourceTag: HOTFIX_SOURCE_TAG,
  }));

  logSchoolListTurn(candidateId, { factsSaved, programsSavedCount: programs.length, finalResponse: 'action' });
  return turn({
    message: lines.join(' '),
    options: [...(undergradGaps(profile).length ? [COMPLETE_PROFILE] : []), `Tell me about ${matches[0]?.name || 'a school'}`, 'Filter by region', 'Add track team priority', 'Looks good for now'],
    statePatch: {
      profile: withTopic(profile.listOutdated ? { ...profile, listOutdated: false } : profile, HOTFIX_SOURCE_TAG),
      programs,
    },
    metadata: {
      schoolCount: matches.length,
      tierMix: { reach: counts.Reach, target: counts.Target, likely: counts.Likely },
    },
  });
}

export { HOTFIX_SOURCE_TAG };
