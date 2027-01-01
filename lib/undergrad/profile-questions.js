// What a school student's file often leaves out. A student is not asked about
// work: grades, classes, tests, activities, leadership, service and an adult who
// can recommend them. One question at a time, each asked once and skippable.
import { scoreFromAnswer, allScores, admissionTest, notTakenYet, scoresIn } from '../test-scores.js';
import { gpaIn, readGrades } from '../grades.js';
import { isRequestText } from '../intake-reading.js';
import { FILLER, NONE, SKIPPED } from '../short-answers.js';
import { undergradGradeNumber, undergradInterestCluster } from '../undergrad-profile.js';
import { GRADES_QUESTION, GRADE_QUESTION, MAJOR_QUESTION, SCORE_QUESTION, looksLikeUndergradSchoolListRequest } from './school-list-intent.js';
import { recomputeUndergradScores } from './recompute-scores.js';

export const UNDERGRAD_QUESTIONS = {
  grade: { question: GRADE_QUESTION, options: ['9th', '10th', '11th', '12th'] },
  grades: { question: GRADES_QUESTION, options: ['Mostly A', 'A and B', 'Mostly B or lower', 'Skip'] },
  courses: { question: 'How hard are your classes?', options: ['The hardest my school has', 'Some hard classes', 'Regular classes', 'My school has none', 'Skip'], field: 'courseDifficulty' },
  activities: { question: 'What do you do outside class, and for how long?', options: ['Nothing yet', 'Skip'], field: 'activities' },
  score: { question: SCORE_QUESTION, options: ['Not yet'] },
  leadership: { question: 'Have you led or started something?', options: ['Not yet', 'Skip'], field: 'leadershipEvidence' },
  people: { question: 'Which adult could recommend you?', options: ['A teacher who knows my work well', 'A teacher, less closely', 'Nobody yet', 'Skip'], field: 'recommenders' },
  service: { question: 'Any volunteering or awards?', options: ['Not yet', 'Skip'], field: 'serviceAwards' },
  interest: { question: MAJOR_QUESTION, options: ['CS / Software', 'Engineering', 'Life Sciences', 'Humanities', 'Business', 'Not sure yet'], field: 'intendedMajor' },
};
// Most important first. In grades 9 and 10 tests, leadership and recommenders can wait.
const EARLY = ['grade', 'grades', 'activities', 'interest'];
const LATER = ['grade', 'grades', 'courses', 'activities', 'score', 'leadership', 'people', 'service'];

export const COMPLETE_PROFILE = 'Complete my profile';
export const STUDENT_FILE_READ = 'I read your file. A few things are not in it, so I will ask.';
export const STUDENT_FILE_THIN = 'I could not find much in your file, so I will ask.';
export const STUDENT_FILE_FULL = 'I read your file. It has what I need.';
export const UPDATED = 'Updated.';
export const PROFILE_KEPT = 'Your profile is updated. Your schools are kept.';
export const PROFILE_READY = 'Your profile is ready. Want to see schools that match it? → Show me schools';

const has = value => (Array.isArray(value) ? value.some(has) : value != null && value !== false && String(value).trim() !== '' && !/^\s*(?:unknown|n\/a|tbd|skip)\s*$/i.test(String(value)));
const any = (profile, ...keys) => keys.some(key => has(profile[key]));
const HAS = {
  grade: profile => !!undergradGradeNumber(profile),
  grades: profile => any(profile, 'usualGrades', 'gpa', 'grades', 'academic', 'transcriptStrength'),
  courses: profile => any(profile, 'courseDifficulty', 'curriculum'),
  activities: profile => any(profile, 'activities', 'extracurriculars', 'strongestActivity'),
  score: profile => !!admissionTest(allScores(profile), ['SAT', 'ACT']) || any(profile, 'testAnswer'),
  leadership: profile => any(profile, 'leadershipEvidence', 'leadership', 'ledProjects', 'leadershipImpact'),
  people: profile => any(profile, 'recommenders', 'strongestRecommenders'),
  service: profile => any(profile, 'serviceAwards', 'volunteering', 'community', 'awards', 'honors', 'awardsProjects'),
  interest: profile => has(profile.intendedMajor) || undergradInterestCluster({ ...profile, activities: null, strongestActivity: null }).length > 0,
};

export const questionText = id => `${UNDERGRAD_QUESTIONS[id].question} → ${UNDERGRAD_QUESTIONS[id].options.join(' | ')}`;
const wanted = profile => (undergradGradeNumber(profile) >= 11 ? LATER : EARLY);
export const undergradGaps = (profile = {}) => wanted(profile).filter(id => !HAS[id](profile));
const nextGap = profile => undergradGaps(profile).find(id => !(profile.profileAsked || []).includes(id));

const WORDS = { freshman: 9, sophomore: 10, junior: 11, senior: 12, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };
const readYear = text => Number(String(text).match(/\b(9|10|11|12)(?:th)?\b/i)?.[1]) || WORDS[String(text).toLowerCase().match(/\b(?:freshman|sophomore|junior|senior|ninth|tenth|eleventh|twelfth)\b/)?.[0]] || null;
const BACK = /^\s*(?:go back|back|wait|undo|stop|cancel|hold on|start over)[\s.!]*$/i;

// The facts in an answer, {} when it was skipped, or null when it does not answer.
export function undergradAnswer(id, value) {
  const answer = String(value || '').trim();
  if (BACK.test(answer) || FILLER.test(answer) || !/[\p{L}\p{N}]/u.test(answer)) return null;
  if (id === 'grade') { const grade = readYear(answer); return grade ? { grade: String(grade) } : null; }
  if (id === 'interest') return { intendedMajor: SKIPPED.test(answer) || NONE.test(answer) ? 'Undecided' : answer };
  if (id === 'score') {
    const found = scoreFromAnswer(answer, ['SAT', 'ACT']);
    if (found && /^(?:SAT|ACT)$/.test(found.testType)) return { [`${found.testType.toLowerCase()}Score`]: found.testScore, testScore: `${found.testType} ${found.testScore}` };
    return SKIPPED.test(answer) || NONE.test(answer) || notTakenYet(answer) || !/\d/.test(answer) ? { testAnswer: 'Not yet' } : null;
  }
  if (SKIPPED.test(answer)) return {};
  if (id === 'grades') return NONE.test(answer) ? {} : { usualGrades: answer };
  return { [UNDERGRAD_QUESTIONS[id].field]: NONE.test(answer) ? 'None' : answer };
}

// ── The student's file, read by code ────────────────────────────────────────

const HEADINGS = [
  ['activities', /^(?:extra-?\s?curriculars?(?: activities)?|activities|clubs?(?: (?:and|&) \w+)?|sports?|hobbies|activities (?:and|&) \w+)$/i],
  ['leadershipEvidence', /^(?:leadership(?: (?:experience|roles?|activities))?)$/i],
  ['awards', /^(?:awards?|honou?rs|achievements?|awards? (?:and|&) \w+|honou?rs (?:and|&) \w+)$/i],
  ['volunteering', /^(?:volunteer(?:ing)?(?: (?:work|experience))?|community(?: service)?|service)$/i],
  ['', /^(?:education|academics?|courses?|coursework|classes|skills|languages|interests|test scores?|tests|testing|experience|work(?: experience)?|references?|recommenders?|contact|summary|profile|about me|objective|projects)$/i],
];
const clean = line => line.replace(/^[\s•·▪●*–—-]+/, '').trim();
const LED = /\b(?:captain|president|founder|co-?founded|founded|started|head of|editor[- ]in[- ]chief|organi[sz]ed|led(?! by\b)|chair)\b/i;
const AWARD = /\b(?:award|prize|medal(?:ist)?|olympiad|honou?r roll|scholar(?:ship)? (?:winner|recipient)|finalist|1st place|first place)\b/i;
const SERVICE = /\bvolunteer|\bcommunity service\b/i;
const HARDER = /\b(?:AP|IB|HL|honou?rs|A[- ]?levels?)\b/;

const NOT_DONE = /\b(?:never|not(?!-)|no(?!\.?\s*\d)|none|haven['’]?t|didn['’]?t|without any|hope to|want to|plan to|would like to)\b/i;
const isHeading = line => HEADINGS.some(([, pattern]) => pattern.test(line.replace(/:$/, '').trim()));

// "A-levels: Maths A*, Physics A, Chemistry A", or "A-levels predicted: A*AA".
function aLevelMarks(lines) {
  for (const line of lines.filter(item => /\bA[- ]?levels?\b/i.test(item))) {
    const rest = line.replace(/\bA[- ]?levels?\b/ig, ' ');
    const together = rest.match(/(?:^|[^A-Za-z*])((?:A\*|[A-E]){3,5})(?![A-Za-z*])/)?.[1];
    const apart = [...rest.matchAll(/(?:^|[\s:(–-])(A\*|[A-E])(?=\s*(?:[,;)/]|$|\s))/g)].map(match => match[1]);
    if (together || (apart.length >= 3 && apart.length <= 5)) return together || apart.join('');
  }
  return '';
}

export function readStudentFile(text) {
  const body = String(text || '').replace(/^\s*Here is my CV[^\n]*\n?/i, '');
  const lines = body.split(/\n+|(?<=[.;])\s+(?=[A-Z])/).map(clean).filter(Boolean);
  const found = {};
  // A range such as "grades 9-11" belongs to an activity, not to the student.
  const grades = new Set([...body.matchAll(/\b(?:grade|year)\s*:?\s*(9|10|11|12)\b(?!\s*(?:[-–/,]|to\b|and\b)\s*\d)|(?<![-–\d]\s*)\b(9|10|11|12)th[- ]grade(?:r)?\b/gi)].map(match => match[1] || match[2]));
  if (grades.size === 1) found.grade = [...grades][0];
  const gpa = gpaIn(body, true);
  const isIb = /\b(?:IB|International Baccalaureate)\b/i.test(body);
  const ib = body.match(/\b(?:IB|International Baccalaureate)\b[^\d\n]{0,40}\b(2[4-9]|3\d|4[0-5])\b/i) || (isIb && body.match(/\b(2[4-9]|3\d|4[0-5])\s*\/\s*45\b/));
  const average = body.match(/\b(?:average|overall grade)\b[^\d\n]{0,20}(\d{2,3}(?:[.,]\d+)?\s*(?:%|\/\s*\d{2,3}))/i);
  const levels = aLevelMarks(lines);
  // A mark that cannot go on the 4.0 scale, such as 58/100, is kept as written.
  if (gpa) found[readGrades(gpa.written, null, true)?.gpa == null || gpa.scale === 100 ? 'grades' : 'gpa'] = `${gpa.written}${gpa.weighted ? ' weighted' : ''}`;
  else if (ib) found.grades = `IB ${ib[1]}`;
  else if (levels) found.grades = `A-levels ${levels}`;
  else if (average) found.grades = average[1];
  const tests = scoresIn(body);
  for (const [type, field] of [['ACT', 'actScore'], ['SAT', 'satScore']]) if (tests[type]) { found[field] = tests[type].testScore; found.testScore = `${type} ${tests[type].testScore}`; }
  const sections = {};
  let section = '';
  for (const line of lines) {
    const colon = line.match(/^([A-Za-z][A-Za-z &-]{2,34}):\s*(.*)$/);
    const heading = HEADINGS.find(([, pattern]) => pattern.test((colon?.[1] || line).replace(/:$/, '').trim()));
    if (heading) { section = heading[0]; if (section && colon?.[2]) (sections[section] ||= []).push(colon[2]); continue; }
    if (section && !(NOT_DONE.test(line) && line.length <= 60)) (sections[section] ||= []).push(line);
  }
  const some = (rows = []) => rows.slice(0, 6).map(row => row.slice(0, 160));
  const naming = pattern => lines.filter(line => pattern.test(line) && line.length <= 240 && !NOT_DONE.test(line) && !isHeading(line));
  if (sections.activities) found.activities = some(sections.activities);
  const led = sections.leadershipEvidence || naming(LED).slice(0, 2);
  if (led.length) found.leadershipEvidence = some(led).join('; ');
  const awards = sections.awards || naming(AWARD).slice(0, 3);
  if (awards.length) found.awards = some(awards);
  const service = sections.volunteering || naming(SERVICE).slice(0, 2);
  if (service.length) found.volunteering = some(service).join('; ');
  const harder = lines.filter(line => HARDER.test(line)).slice(0, 6);
  if (harder.length) found.curriculum = harder.join(', ').slice(0, 400);
  return found;
}

// ── The conversation ────────────────────────────────────────────────────────

const scored = (profile, chosenSchools) => ({ profile, ...recomputeUndergradScores(profile, chosenSchools || []) });
function ask(profile, id, lead = '') {
  const next = { ...profile, askingProfile: id, profileAsked: [...new Set([...(profile.profileAsked || []), id])] };
  return { reply: `${lead ? `${lead} ` : ''}${questionText(id)}`, profile: next };
}
function finish(profile, state, lead = '') {
  const kept = state.programs?.length || state.chosenSchools?.length;
  return { reply: `${lead ? `${lead} ` : ''}${kept ? PROFILE_KEPT : PROFILE_READY}`, profile: { ...profile, askingProfile: null } };
}

// After a file: what the AI saved, what code can read, then the first question.
export function afterStudentFile(text, profile = {}, state = {}) {
  const read = readStudentFile(text);
  const filled = { ...profile };
  for (const [key, value] of Object.entries(read)) if (!has(filled[key])) filled[key] = value;
  // A weighted figure saved from the same file gives way to the unweighted one.
  if (read.gpa && gpaIn(text, true)?.unweighted) filled.gpa = read.gpa;
  const known = LATER.filter(id => HAS[id](filled)).length;
  const next = nextGap(filled);
  const turn = next ? ask(filled, next, known >= 2 ? STUDENT_FILE_READ : STUDENT_FILE_THIN) : finish(filled, state, undergradGaps(filled).length ? '' : STUDENT_FILE_FULL);
  return { reply: turn.reply, statePatch: scored(turn.profile, state.chosenSchools) };
}

// Started by the student, so what they skipped before may be asked again.
export function startStudentQuestions(profile = {}, state = {}) {
  const fresh = { ...profile, profileAsked: [] };
  const next = nextGap(fresh);
  const turn = next ? ask(fresh, next) : finish(fresh, state);
  return { reply: turn.reply, patch: turn.profile, statePatch: scored(turn.profile, state.chosenSchools) };
}

const openQuestion = (profile, asked) => {
  const id = profile?.askingProfile;
  return UNDERGRAD_QUESTIONS[id] && String(asked || '').includes(UNDERGRAD_QUESTIONS[id].question) ? id : null;
};

// "Actually my GPA is 2.5" while something else is asked: the fact is changed.
const CHANGE = /^\s*(?:(?:actually|sorry|wait|oh|no|correction|i mean[t]?)[\s,.:]+)*(?:(?:please )?(?:change|correct|fix|update|set)\s+)?(?:my\s+)?(gpa|grades?|sat|act)(?:\s+score)?(\s*(?:to|is|was|are|:|=)\s*|\s+)(?:actually\s+)?([\w.,/%+* -]{1,30}?)(?:\s*,?\s*(?:not|instead of)\s+[\w.,/%+*]+(?:\s+[\w.,/%+*]+)?)?[\s.!]*$/i;
// A figure or letters, so "grades 9 to 12 debate" is not one.
const MARK = /^(?:\d{1,3}(?:[.,]\d{1,3})?\s*(?:(?:\/|out of)\s*\d{1,3}(?:\.\d+)?|%)?(?:\s+(?:un)?weighted)?|(?:(?:mostly|mainly|straight|all)\s+)?[A-D][+*-]?(?:['’]?s)?(?:\s+and\s+[A-D][+*-]?(?:['’]?s)?)?)$/i;
function correction(said) {
  const [, name, link, value] = said.match(CHANGE) || [];
  if (!name) return null;
  const key = name.toLowerCase();
  if (/^grades?$/.test(key) && !link.trim() && !/^\s*(?:grade)\b/i.test(said)) return null;
  if (key === 'sat' || key === 'act') {
    const facts = undergradAnswer('score', `${name.toUpperCase()} ${value}`);
    return facts?.[`${key}Score`] ? facts : null;
  }
  const year = key === 'grade' && /^(?:9|10|11|12)(?:th)?(?: grade)?$|^(?:freshman|sophomore|junior|senior)$/i.test(value) && readYear(value);
  if (year) return { grade: String(year) };
  const read = MARK.test(value) && readGrades(value, null, true);
  if (!read) return null;
  return read.gpa != null && /^\d/.test(value) ? { gpa: value, gpaScale: null, usualGrades: null, grades: null } : { gpa: null, gpaScale: null, usualGrades: value, grades: null };
}
const ABOUT_ANOTHER = /^\s*(?:actually|sorry|wait|oh|no|correction|i mean[t]?)\b.*\b(?:gpa|grades?|sat|act|score)\b|^\s*(?:please )?(?:change|correct|fix|update)\b/i;

// What is said to the advisor and not in answer to a question the app asked.
export const leavesQuestion = (message) => {
  const said = String(message || '').trim();
  return said.length > 600 || isRequestText(said) || looksLikeUndergradSchoolListRequest(said) || (ABOUT_ANOTHER.test(said) && !correction(said));
};

// The turn for a reply to one of these questions, or null when it is for the advisor.
export function studentProfileTurn(message, asked, state = {}) {
  const profile = state.profile || {};
  const said = String(message || '').trim();
  if (profile.category !== 'Undergraduate') return null;
  if (said.replace(/[.!]+$/, '').toLowerCase() === COMPLETE_PROFILE.toLowerCase()) return startStudentQuestions(profile, state);
  const id = openQuestion(profile, asked);
  if (!id || leavesQuestion(said)) return null;
  const changed = correction(said);
  if (changed && !(id === 'grade' && changed.grade) && !(id === 'score' && changed.testScore) && !(id === 'grades' && !changed.grade)) {
    const fixed = { ...profile, ...changed };
    const turn = undergradGaps(fixed).includes(id) ? ask(fixed, id, UPDATED) : nextGap(fixed) ? ask(fixed, nextGap(fixed), UPDATED) : finish(fixed, state);
    return { reply: turn.reply, patch: turn.profile, statePatch: scored(turn.profile, state.chosenSchools) };
  }
  const facts = undergradAnswer(id, said);
  // Asked once more when it was not understood, then left.
  if (!facts && profile.profileRepeated !== id) {
    const again = { ...profile, profileRepeated: id };
    return { reply: questionText(id), patch: again, statePatch: { profile: again } };
  }
  const answered = { ...profile, ...facts };
  const next = nextGap(answered);
  const turn = next ? ask(answered, next) : finish(answered, state);
  return { reply: turn.reply, patch: turn.profile, statePatch: scored(turn.profile, state.chosenSchools) };
}

// What the student asked in between is answered, then the open question is put
// once more. If they move on again it is left, so the chat is theirs.
export function withOpenQuestion(reply, message, history, profile) {
  const said = (Array.isArray(history) ? history : []).filter(entry => entry?.role === 'ai' || entry?.role === 'assistant').map(entry => entry.text);
  const id = openQuestion(profile, said.at(-1));
  if (!id || openQuestion(profile, said.at(-2)) || !leavesQuestion(message) || looksLikeUndergradSchoolListRequest(message)) return reply;
  const text = String(reply || '').split('→')[0].trim().replace(/(?:^|(?<=[.!?])\s+)[^.!?]*\?\s*$/, '').trim();
  return `${text}${text ? ' ' : ''}${questionText(id)}`;
}
