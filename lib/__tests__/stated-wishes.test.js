import test from 'node:test';
import assert from 'node:assert/strict';
import { statedWishes, savedLine, wishesForAdvisor, withReadBack } from '../stated-wishes.js';
import { readLimits } from '../study-limits.js';
import { intakeAnswer, goalCorrection, isIntakeDetour, INTAKE_QUESTIONS } from '../candidate-facts.js';
import { noCvStep } from '../first-visit.js';
import { fixedReply } from '../fixed-turns.js';
import { shownFromAdvisor } from '../shown-text.js';
import { shortUndergradChat } from '../undergrad/advisor-output.js';
import { missingPlaces, removalQuestion } from '../exclusions.js';

const MBA = { category: 'Graduate', degree: 'MBA' };
const STUDENT = { category: 'Undergraduate', grade: '12' };
const WHERE = INTAKE_QUESTIONS.targetGeography.question;
const WHO = INTAKE_QUESTIONS.gapRecommenders.question;

test('one sentence with place, length and budget fills all three, and answers the question', () => {
  for (const said of ['Europe, one year program, total cost under 90,000 euros', 'Europe, one year, under EUR 90,000 in total']) {
    const wishes = statedWishes(said, MBA, WHERE);
    assert.deepEqual(wishes.patch.targetCountries, ['Europe']);
    assert.equal(wishes.patch.programYears, 1);
    assert.deepEqual(wishes.patch.studyBudget, { amount: 90000, currency: 'EUR', per: 'total' });
    assert.equal(savedLine(wishes), 'Saved: Europe · one year · up to €90,000 in total.');
    assert.equal(isIntakeDetour(WHERE, said), false);
    assert.deepEqual(intakeAnswer(WHERE, said, MBA).targetCountries, ['Europe']);
  }
});

test('a later statement replaces the earlier one, field by field', () => {
  const first = { ...MBA, ...statedWishes('One year program, under 90,000 euros', MBA).patch };
  const next = { ...first, ...statedWishes('My budget is 60k euros in total', first).patch };
  assert.equal(next.programYears, 1);
  assert.equal(next.studyBudget.amount, 60000);
});

test('money, years and dates from a job or a question set nothing', () => {
  for (const said of ['I led 11 people to lend $28M for solar.', 'I managed a budget of $200,000', 'I saved my company 50,000 euros', 'My salary is $90,000', 'GMAT 745, GPA 3.85',
    'Which of these is under 90,000 euros and one year?', 'I have worked for 6 years', 'We raised 50,000 euros in one year']) assert.deepEqual(readLimits(said, { undergrad: true }).patch, {}, said);
});

test('a goal said at another question is the goal, and that question is asked again', () => {
  const said = 'I want to build a climate finance company';
  assert.equal(intakeAnswer(WHO, said, MBA), null);
  assert.equal(goalCorrection(WHO, said), said);
  assert.equal(isIntakeDetour(WHO, said), true);
  const step = noCvStep(said, [{ role: 'ai', text: WHO }], MBA);
  assert.match(step.reply, /^I saved that as your goal\. Who could recommend you\?/);
  assert.equal(step.patch.postMbaGoal, said);
  assert.equal(step.patch.recommenders, undefined);
  assert.equal(intakeAnswer(WHO, 'I want to ask my manager', MBA).recommenders, 'I want to ask my manager');
  assert.equal(intakeAnswer(WHO, 'My manager at the bank', MBA).recommenders, 'My manager at the bank');
});

test('a limit is never filed as a goal or a recommender', () => {
  const said = 'One year program, under 90,000 euros';
  assert.equal(intakeAnswer(WHO, said, MBA), null);
  assert.equal(intakeAnswer(INTAKE_QUESTIONS.postMbaGoal.question, said, MBA), null);
});

test('a story, a price limit and a complaint exclude no country', () => {
  for (const said of ['I saw a shop owner in Nairobi run a generator she could not afford.', 'In Kenya the bank did not lend to small shops', 'I said UK and Netherlands too. Why are there no schools there?',
    'There are no UK schools on this list', 'Europe, no more than 90,000 euros', 'I can not see any schools in the Netherlands']) assert.equal(removalQuestion(said, []), '', said);
  assert.deepEqual(missingPlaces('I said UK and Netherlands too. Why are there no schools there?'), ['UK', 'Netherlands']);
  assert.deepEqual(missingPlaces('Drop the UK, there are no good schools there'), []);
});

test('a school student who misses a country is offered a list that has it', () => {
  const state = { profile: { ...STUDENT, countries: ['UK', 'Netherlands', 'USA'] }, programs: [{ name: 'MIT', location: 'Cambridge, MA' }] };
  const turn = fixedReply('I said UK and Netherlands too. Why are there no schools there?', [], state);
  assert.match(turn.reply, /I keep the UK and the Netherlands in your plan\. A new list will look there\. → Regenerate my school list$/);
  assert.doesNotMatch(turn.reply, /leave out/);
  assert.equal(turn.patch.listOutdated, true);
});

test('wishes on their own are saved and read back without AI', () => {
  const turn = fixedReply('Only small colleges that give aid', [], { profile: STUDENT, programs: [{ name: 'MIT', location: 'Cambridge, MA' }] });
  assert.match(turn.reply, /^Saved: small campus · financial aid\. Tell me if any of it is wrong\. A new list will use this\. → Regenerate my school list$/);
  assert.equal(turn.patch.listOutdated, true);
  assert.equal(turn.patch.sizeTier, 'small');
  const places = fixedReply('UK, Netherlands or US', [], { profile: STUDENT });
  assert.deepEqual(places.patch.countries, ['UK', 'Netherlands', 'USA']);
  assert.equal(fixedReply('UK', [{ role: 'ai', text: 'Where did you grow up?' }], { profile: STUDENT }), null);
});

test('the advisor is told the limits and may not invent figures', () => {
  const said = wishesForAdvisor({ ...MBA, targetCountries: ['Europe'], programYears: 1, studyBudget: { amount: 90000, currency: 'EUR', per: 'total' } });
  assert.match(said, /study in Europe; up to €90,000 in total; one year/);
  assert.match(said, /Never state a cost/);
});

test('said again, a limit keeps its place and what the amount covers', () => {
  const saved = { ...MBA, ...statedWishes('Europe, under 90,000 euros in total', MBA).patch };
  const again = statedWishes('I said Europe and under 90,000 euros', saved);
  assert.equal(savedLine(again), 'Saved: Europe · up to €90,000 in total.');
  assert.equal(again.patch.studyBudget.per, 'total');
});

test('a reply from the model reads back what was understood, once', () => {
  const wishes = statedWishes('We need financial aid, about $25,000 a year, and a small campus', STUDENT);
  const reply = withReadBack('What else matters to you?', wishes);
  assert.match(reply, /^Saved: .*small campus.*\. What else matters to you\?$/);
  assert.equal(withReadBack(reply, wishes), reply);
  assert.equal(withReadBack('Hello', null), 'Hello');
});

test('what someone refuses, owes or has already done is not a wish', () => {
  for (const said of ["I don't need financial aid", 'I do not need a scholarship', 'I do not want a small campus', "I don't want a one year program", 'I have under $10,000 of student debt',
    'I did a two-year degree course already', 'I volunteer with small schools, and I love it', 'I won a prize of $5,000, and I like biology', 'The flights alone cost under $2,000']) assert.deepEqual(readLimits(said, { undergrad: true }).patch, {}, said);
  assert.equal(readLimits("I can't pay more than 50,000 euros").patch.studyBudget.amount, 50000);
});

test('a short list of wishes keeps every item, whatever separates them', () => {
  const noa = statedWishes('UK, Netherlands and US, small campus, $25k a year', STUDENT);
  assert.deepEqual(noa.patch, { sizeTier: 'small', studyBudget: { amount: 25000, currency: 'USD', per: 'year' }, countries: ['UK', 'Netherlands', 'USA'] });
  assert.equal(savedLine(statedWishes('Europe, one year, €90k', MBA)), 'Saved: Europe · one year · up to €90,000.');
  assert.equal(savedLine(statedWishes('Europe. One year. Under €90k total', MBA)), 'Saved: Europe · one year · up to €90,000 in total.');
});

test('a budget for one country does not drop the others', () => {
  const saved = { ...STUDENT, countries: ['UK', 'Netherlands', 'USA'] };
  const wishes = statedWishes('In the US I can only pay $25,000 a year', saved);
  assert.equal(wishes.patch.countries, undefined);
  assert.equal(wishes.patch.studyBudget.amount, 25000);
  assert.deepEqual(statedWishes('Only the US, under $25,000 a year', saved).patch.countries, ['USA']);
});

test('other ways to rule a country out still get the question', () => {
  for (const said of ['UK is a no', 'Leave the US out', 'The UK is too expensive for me']) assert.match(removalQuestion(said, []), /^Should I leave out/, said);
});

test('the short chat text keeps what was saved and what the list does not cover', () => {
  assert.equal(shortUndergradChat('Saved: small campus. Good start. What next?').replace(/\s+/g, ' '), 'Saved: small campus. Good start. What next?');
  assert.match(shownFromAdvisor("Saved: small campus. Based on grade 12, here's a starting list: 4 Reach."), /^Saved: small campus\. Here are schools to start with\./);
  const shown = shownFromAdvisor("Based on grade 12, GPA 3.9, here's a starting list: 4 Reach. These are all in the US. I do not have checked schools in the UK yet. I cannot sort schools by Nursing yet, so check each one teaches it.");
  assert.equal(shown, 'Here are schools to start with. Add the ones you like. These are all in the US. I do not have checked schools in the UK yet. I cannot sort schools by Nursing yet, so check each one teaches it.');
});

test('a yearly amount beside a wish is the budget, and one in a story is not', () => {
  const read = text => readLimits(text, { undergrad: true }).patch.studyBudget || null;
  assert.deepEqual(read('We need financial aid, about $25,000 a year, and a small campus'), { amount: 25000, currency: 'USD', per: 'year' });
  assert.deepEqual(read('around 20k pounds a year'), { amount: 20000, currency: 'GBP', per: 'year' });
  assert.deepEqual(read('We can do 30k euros a year in the Netherlands'), { amount: 30000, currency: 'EUR', per: 'year' });
  for (const said of ['Our club costs the school about $3,000 a year', 'Our club budget is about $2,000 a year', 'MIT costs around $85,000 a year']) assert.equal(read(said), null, said);
  assert.deepEqual(read('total cost under 90,000 euros'), { amount: 90000, currency: 'EUR', per: 'total' });
  assert.deepEqual(read('The program should cost about $30,000 a year'), { amount: 30000, currency: 'USD', per: 'year' });
});
