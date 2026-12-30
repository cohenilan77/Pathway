import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILE_QUESTIONS, profileAnswer, profileGaps } from '../profile-questions.js';
import { fixedReply } from '../fixed-turns.js';
import { UNDERGRAD_QUESTIONS, afterStudentFile, questionText, readStudentFile, withOpenQuestion } from '../undergrad/profile-questions.js';
import { lookupAdmitRate } from '../known-admit-rates.js';
import { scoreFromAnswer } from '../test-scores.js';
import { buildCandidateFacts, intakeText } from '../candidate-facts.js';
import { normalizeProfileFacts } from '../profile-facts.js';
import { schoolRows } from '../platform-view.js';
import { schoolLevel } from '../level.js';
import { undergradFreeExhausted } from '../undergrad-free-tier.js';

const file = lines => `Here is my CV/background:\n${lines.join('\n')}`;
const student = { category: 'Undergraduate' };

test('each graduate degree is asked for what counts there', () => {
  const gaps = (category, degree, more) => profileGaps({ category, degree, ...more });
  assert.ok(gaps('Graduate', 'MBA').includes('gapLeadership'));
  assert.ok(gaps('Graduate', 'LLM').includes('gapEnglish') && !gaps('Graduate', 'LLM').includes('gapTest'));
  assert.equal(gaps('Postgraduate / Doctoral', 'PhD')[0], 'gapResearch');
  const mba = gaps('Graduate', 'MBA', { gpa: 3.6, gmat: 700 });
  assert.ok(!mba.includes('gapGrades') && !mba.includes('gapTest'), 'what the file said is not asked');
});

test('a skipped or negative answer is understood', () => {
  assert.deepEqual(profileAnswer('gapGrades', 'Skip'), {});
  assert.deepEqual(profileAnswer('gapRecommenders', 'Nobody yet'), { recommenders: 'None' });
  assert.equal(profileAnswer('gapTest', 'GMAT 700').gmat, 700);
  assert.equal(profileAnswer('gapTest', 'What is the GMAT?'), null);
});

test('a student is never asked about work, and only for what the file lacks', () => {
  for (const { question } of Object.values(UNDERGRAD_QUESTIONS)) assert.doesNotMatch(question, /\b(?:work|job|CV|manager|company)\b/i);
  const turn = afterStudentFile(file(['Grade 11', 'GPA: 3.8/4.0', 'AP Biology', 'SAT: 1420', 'ACTIVITIES', 'Debate, captain, 3 years', 'AWARDS', 'Science fair, 2nd place']), student);
  assert.match(turn.reply, /^I read your file\. .*Which adult could recommend you\?/);
  assert.equal(turn.statePatch.profile.satScore, 1420);
  assert.ok(turn.statePatch.scores.overall > 60);
});

test('grades 9 and 10 get the short set', () => {
  const asked = [];
  let { reply, statePatch: { profile } } = afterStudentFile(file(['10th grade']), student);
  for (let i = 0; i < 10 && profile.askingProfile; i++) {
    asked.push(profile.askingProfile);
    const next = fixedReply('Skip', [{ role: 'ai', text: reply }], { profile });
    ({ reply } = next); profile = next.patch;
  }
  assert.deepEqual(asked, ['grades', 'activities', 'interest']);
});

test('an unreadable file asks everything once, one at a time, and ends with the next step', () => {
  let { reply, statePatch: { profile } } = afterStudentFile(file(['Scan 1']), student);
  assert.match(reply, /^I could not find much/);
  const seen = [];
  for (let i = 0; i < 12 && profile.askingProfile; i++) {
    seen.push(profile.askingProfile);
    assert.equal((reply.split('→')[0].match(/\?/g) || []).length, 1);
    const next = fixedReply(profile.askingProfile === 'grade' ? '12th' : 'Skip', [{ role: 'ai', text: reply }], { profile });
    ({ reply } = next); profile = next.patch;
  }
  assert.equal(new Set(seen).size, seen.length);
  assert.equal(seen.length, 8);
  assert.match(reply, /Show me schools/);
});

test('schools already chosen are kept, and skipped questions stay skipped for a second file', () => {
  const profile = { ...student, grade: '11', gpa: 3.7, profileAsked: ['courses', 'activities', 'score', 'leadership', 'people', 'service'] };
  assert.equal(afterStudentFile(file(['Grade 11']), profile, { programs: [{ name: 'MIT' }] }).reply, 'Your profile is updated. Your schools are kept.');
});

test('a question or a list request in between is not taken as the answer', () => {
  const profile = { ...student, grade: '11', askingProfile: 'courses' };
  const asked = [{ role: 'ai', text: questionText('courses') }];
  assert.equal(fixedReply('What is AP?', asked, { profile }), null);
  assert.equal(fixedReply('Show me schools', asked, { profile }), null);
  assert.match(withOpenQuestion('AP is a harder class.', 'What is AP?', asked, profile), /^AP is a harder class\. How hard are your classes\?/);
});

test('the file reader takes the student’s own grade, not an activity’s years', () => {
  assert.equal(readStudentFile(file(['Debate club, grades 9-11'])).grade, undefined);
  assert.equal(readStudentFile(file(['Year 12 student', 'IB Diploma predicted 38'])).grades, 'IB 38');
});

test('answers to these questions do not use up the free chat', () => {
  const chat = Array.from({ length: 20 }, () => [{ role: 'ai', text: questionText('people') }, { role: 'user', text: 'Skip' }]).flat();
  assert.equal(undergradFreeExhausted(chat, { activities: 'Chess', testScore: 'SAT 1400', intendedMajor: 'CS' }), false);
});

const junior = { category: 'Undergraduate', grade: '11', usualGrades: 'A and B', courseDifficulty: 'Regular classes' };
const answering = (id, said, more = {}) => fixedReply(said, [{ role: 'ai', text: questionText(id) }], { profile: { ...junior, ...more, askingProfile: id, profileAsked: [id] } });

test('a mark in a file is never cut to its first digit', () => {
  for (const mark of ['58/100', '92.4/100', '17/20', '100/100']) {
    const read = readStudentFile(file(['Grade 11', `Cumulative GPA: ${mark}`]));
    assert.equal(read.gpa, undefined);
    assert.equal(read.grades, mark);
  }
  const level = schoolLevel({ name: 'Penn State University' }, { ...student, grade: '11', grades: '58/100', satScore: 1500 });
  assert.notEqual(level.level, 'safe', 'grades that cannot be compared never give Likely');
});

test('an unweighted GPA counts before a weighted one', () => {
  for (const line of ['Weighted GPA: 4.35 / Unweighted GPA: 2.9', 'Unweighted GPA: 2.9, Weighted GPA: 4.35', 'GPA: 4.35 weighted, 2.9 unweighted', 'GPA: 2.9 (unweighted), 4.35 (weighted)']) {
    assert.equal(readStudentFile(file([line])).gpa, '2.9', line);
  }
  assert.equal(afterStudentFile(file(['Weighted GPA: 4.35', 'Unweighted GPA: 2.9']), { ...student, gpa: 4.35 }).statePatch.profile.gpa, '2.9');
});

test('A-levels, an IB prediction and "never" are read', () => {
  assert.equal(readStudentFile(file(['A-levels predicted: A*AA'])).grades, 'A-levels A*AA');
  assert.equal(readStudentFile(file(['A-levels: Maths A*, Physics A, Chemistry B'])).grades, 'A-levels A*AB');
  assert.equal(readStudentFile(file(['IB Diploma candidate', 'Predicted: 41/45'])).grades, 'IB 41');
  assert.equal(readStudentFile(file(['I have never volunteered.', 'VOLUNTEERING', 'None'])).volunteering, undefined);
});

test('a request is not saved as an answer', () => {
  for (const said of ['Help me write my personal essay.', 'Give me essay tips', 'can you show me my options']) assert.equal(answering('grades', said), null, said);
});

test('"I do not know" is no fact, in any language', () => {
  for (const said of ['No sé', 'I am not sure who', 'Je ne sais pas', 'Não sei', 'לא יודע', 'لا أعرف', '不知道']) {
    assert.equal(answering('people', said).patch.recommenders, undefined, said);
  }
  assert.equal(answering('people', 'go back').patch.recommenders, undefined);
  assert.equal(answering('people', 'Nadie').patch.recommenders, 'None');
});

test('a correction changes the fact it names, and the question stays', () => {
  const gpa = answering('activities', 'Actually my GPA is 2.5');
  assert.equal(gpa.patch.gpa, '2.5');
  assert.equal(gpa.patch.activities, undefined);
  assert.match(gpa.reply, /^Updated\. What do you do outside class/);
  assert.equal(answering('activities', 'change my grade to 12').patch.grade, '12');
});

test('a number in a sentence is not a test score', () => {
  for (const said of ['I take it in 2 months', 'I will take it in 3 weeks', 'In 3 months', 'PSAT 1200']) {
    assert.equal(scoreFromAnswer(said, ['SAT', 'ACT']), null, said);
    assert.equal(answering('score', said).patch.testAnswer, 'Not yet', said);
  }
  assert.equal(scoreFromAnswer('1.350', ['SAT', 'ACT']).testScore, 1350);
  assert.equal(scoreFromAnswer('I took it 2 times and got 1420', ['SAT', 'ACT']).testScore, 1420);
  assert.equal(scoreFromAnswer('331', ['GMAT', 'GRE']).testType, 'GRE');
});

test('an open question is put again once, not after every reply', () => {
  const profile = { ...junior, askingProfile: 'people' };
  const first = [{ role: 'ai', text: questionText('people') }];
  const again = withOpenQuestion('Here is a tip.', 'Give me essay tips', first, profile);
  assert.ok(again.includes(UNDERGRAD_QUESTIONS.people.question));
  const second = [...first, { role: 'user', text: 'Give me essay tips' }, { role: 'ai', text: again }];
  assert.equal(withOpenQuestion('Another tip.', 'Give me more tips?', second, profile), 'Another tip.');
});

test('requests count as free messages even when a question is open', () => {
  const chat = Array.from({ length: 12 }, () => [{ role: 'ai', text: questionText('people') }, { role: 'user', text: 'Can you check my essay?' }]).flat();
  assert.equal(undergradFreeExhausted(chat, { activities: 'Chess', testScore: 'SAT 1400', intendedMajor: 'CS' }), true);
});

test('a second CV does not bring back skipped questions', () => {
  const profile = { category: 'MBA', degree: 'MBA' };
  const messages = [{ role: 'user', text: file(['Analyst, Acme']) }];
  const asked = [];
  for (let turn = 0; turn < 14; turn += 1) {
    const id = buildCandidateFacts({ profile, messages }).nextQuestionFields[0];
    if (!id) break;
    asked.push(id);
    const text = intakeText(id, profile);
    const options = (text.split('→')[1] || '').split('|').map(option => option.trim());
    messages.push({ role: 'ai', text }, { role: 'user', text: options.includes('Skip') ? 'Skip' : options[0] || 'I cut costs by 20%' });
  }
  assert.ok(asked.length >= 4, asked.join());
  assert.equal(new Set(asked).size, asked.length);
  const facts = buildCandidateFacts({ profile, messages: [...messages, { role: 'user', text: file(['Analyst, Acme']) }] });
  assert.deepEqual(facts.nextQuestionFields, []);
});

test('short and longer school names find the same admit rate', () => {
  for (const name of ['Harvard', 'Yale', 'Princeton', 'Duke', 'Columbia', 'Harvard University - Computer Science']) {
    assert.ok(lookupAdmitRate(name, 'undergraduate')?.admitRate < 15, name);
    assert.equal(schoolLevel({ name, admitRate: 45, medianSAT: 1400 }, { ...junior, satScore: 1550 }).label, 'Reach', name);
  }
  for (const name of ['Boston', 'Purdue University - Fort Wayne', 'University of Michigan - Dearborn']) assert.equal(lookupAdmitRate(name, 'undergraduate'), null, name);
});

test('team size and results are read from the student’s own sentence', () => {
  const lead = said => normalizeProfileFacts({ category: 'MBA', leadershipEvidence: said }, {}, {}).leadership;
  assert.equal(lead('Led a team of 6 and cut costs 20%').teamSize, 6);
  assert.equal(lead('Led a team of 6 and cut costs 20%').impactEvidence.length, 1);
  assert.equal(lead('Led a project').impactEvidence.length, 0);
});

test('a school card does not ask for a score the student gave', () => {
  const programs = [{ name: 'Wharton', tier: 'possible', fit: 70, evidenceGaps: ['a GMAT score', 'a clear career goal'] }];
  assert.deepEqual(schoolRows({ programs, profile: { category: 'MBA', gmat: 730 } })[0].holds.length, 1);
  assert.deepEqual(schoolRows({ programs, profile: { category: 'MBA' } })[0].holds.length, 2);
});

test('another campus never takes the main campus’s rate', () => {
  const strong = { category: 'Undergraduate', gpa: 3.9, satScore: 1590 };
  for (const name of ['Penn State - Behrend, Engineering', 'Penn State (Abington)', 'Purdue University (Fort Wayne)', 'University of Michigan (Flint)', 'University of Michigan - Flint, Business']) {
    assert.equal(lookupAdmitRate(name, 'undergraduate'), null, name);
    assert.equal(schoolLevel({ name }, strong).level, null, name);
  }
  for (const name of ['Massachusetts Institute of Technology (MIT)', 'University of California, Berkeley - Engineering', 'Harvard University (USA)']) assert.ok(lookupAdmitRate(name, 'undergraduate'), name);
});

test('a hoped-for or practice score is not a score, and a real one is kept', () => {
  for (const said of ['Aiming for 700', 'I hope to get 700', 'Target score 730', 'mock 650', 'I got 650 on a practice GMAT']) assert.deepEqual(profileAnswer('gapTest', said), { testAnswer: 'Not yet' }, said);
  assert.equal(profileAnswer('gapEnglish', 'C2'), null);
  assert.equal(profileAnswer('gapEnglish', '7,5').ielts, 7.5);
  for (const [said, score] of [['I scored 700. Will not retake', 700], ['I got 710, taking it again next month', 710], ['710, planning to apply in 2027', 710]]) assert.equal(profileAnswer('gapTest', said).gmat, score, said);
  assert.equal(profileAnswer('gapTest', 'GRE 160 verbal, 168 quant').gre, 328);
});

test('fillers and more ways of not knowing are no fact', () => {
  for (const said of ['no lo sé todavía', 'je ne sais pas trop', 'Não sei ainda', 'ما أدري', '我不知道', '我不确定', 'ok', 'thanks', 'hmm']) assert.equal(answering('activities', said).patch.activities, undefined, said);
  assert.equal(answering('activities', '为什么要问这个？'), null);
  for (const said of ['Chess, 2 years', 'Grades 9-12 debate', 'Act in school plays', 'SAT tutor for 2 years']) assert.equal(answering('activities', said).patch.activities, said);
});

test('corrections in other words are read', () => {
  assert.equal(answering('activities', 'my gpa is 3.2 not 3.8').patch.gpa, '3.2');
  assert.equal(answering('activities', 'Correction: GPA 3.1').patch.gpa, '3.1');
  assert.equal(answering('activities', 'I meant my GPA is 3.0').patch.gpa, '3.0');
});

test('leaving out years of work never gives a better level than few years', () => {
  const school = { name: 'Some MBA', admitRate: 30, avgGMAT: 700, avgGPA: 3.5 };
  const mba = { category: 'MBA', gpa: 3.9, gmat: 730 };
  assert.equal(schoolLevel(school, { ...mba, workYears: 1 }).level, 'stretch');
  assert.equal(schoolLevel(school, mba).level, null);
  assert.equal(schoolLevel(school, mba).missing, 'work');
});

test('a gap that says more than a score stays on the card', () => {
  const evidenceGaps = ['Work experience and GPA not stated', 'GRE quant section breakdown not provided', 'GMAT score'];
  assert.equal(schoolRows({ programs: [{ name: 'X', tier: 'possible', fit: 60, evidenceGaps }], profile: { category: 'MBA', gpa: 3.6, gmat: 700 } })[0].holds.length, 2);
});
