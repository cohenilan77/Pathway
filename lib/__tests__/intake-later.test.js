// What a reply after the intake questions, or an awkward one during them, leaves behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCandidateFacts, goalCorrection, isIntakeDetour, isSchoolListRequest, wantsNewList } from '../candidate-facts.js';
import { exclusionChange, exclusionReply } from '../exclusions.js';

const GOAL = 'What do you want to do right after the program? → Consulting | Product or tech | Finance or investing | My own company';
const WHERE = 'Where do you want to study? → USA | UK | Europe | Open to anywhere';
const OFFER = 'Your analysis is ready. Do you want me to recommend a school portfolio, or do you already have specific schools? → Recommend my portfolio | I have schools in mind';
const saved = { category: 'Graduate', degree: 'MBA', postMbaGoal: 'Consulting', targetCountries: ['Global'], destination: 'Global' };
const facts = (question, reply, profile = saved) => buildCandidateFacts({
  candidateType: 'MBA', profile, messages: [{ role: 'ai', text: question }, { role: 'user', text: reply }],
});

test('a clear exclusion said later is saved', () => {
  for (const [reply, excluded] of [
    ['No US schools please', ['USA']], ['Anywhere but the US', ['USA']], ['Please leave out schools in the US', ['USA']],
    ['Exclude the UK', ['UK']], ['I do not want to study in Canada', ['Canada']], ['Actually, anywhere except France', ['France']],
    ['The US is not an option', ['USA']], ['No schools in Germany or Spain please', ['Germany', 'Spain']], ['Oh and nothing in the US', ['USA']],
  ]) {
    const result = facts(OFFER, reply);
    assert.deepEqual(result.excludedCountries, excluded, reply);
    assert.match(result.destination, /^Anywhere except /, reply);
  }
  const listed = facts(OFFER, 'No US schools please', { ...saved, targetCountries: ['USA', 'UK'], destination: 'USA, UK' });
  assert.equal(listed.destination, 'UK');
  // At the goal question it is an exclusion, never a goal.
  const early = facts(GOAL, 'No US schools please', { category: 'Graduate', degree: 'MBA' });
  assert.deepEqual(early.excludedCountries, ['USA']);
  assert.ok(!early.postMbaGoal);
});

test('a question or a remark about the past sets no exclusion', () => {
  for (const reply of ['why no US schools?', 'Why no US schools', 'Are there no US schools on the list?', 'No US schools?',
    'I have no US work experience', 'I did not go to school in the UK', 'Not London', 'The UK more than the US']) {
    assert.equal(exclusionChange(reply, saved), null, reply);
  }
});

test('lifting works the same way, and the free plan reply keeps the offer open', () => {
  const profile = { ...saved, excludedCountries: ['USA'], destination: 'Anywhere except USA', targetCountries: ['Anywhere except USA'] };
  const change = exclusionChange('Actually, the US is fine', profile);
  assert.deepEqual(change.excludedCountries, []);
  assert.equal(change.destination, 'Global');
  assert.match(exclusionReply(change, { hasList: false }), /Recommend my portfolio/);
  assert.match(exclusionReply(change, { hasList: true }), /before this change[\s\S]*paid plan/);
  assert.match(readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8'), /exclusionChange\(raw_t/);
});

test('a bare "no" never changes the goal; a correction phrase does', () => {
  for (const reply of ['no preference yet, still researching', 'no thoughts on that yet', 'no, still looking at consulting firms']) {
    assert.equal(goalCorrection(WHERE, reply), '', reply);
  }
  assert.equal(goalCorrection(WHERE, 'Can we change my goal to entrepreneurship?'), 'entrepreneurship');
  assert.equal(goalCorrection(WHERE, 'Could we change my goal to product management?'), 'product management');
  assert.equal(goalCorrection(WHERE, 'My goal is now healthcare consulting'), 'healthcare consulting');
  assert.equal(goalCorrection(WHERE, 'No, actually I want marketing'), 'marketing');
  assert.equal(facts(WHERE, 'Can we change my goal to entrepreneurship?').postMbaGoal, 'entrepreneurship');
});

test('unsure replies are not goals', () => {
  for (const reply of ['Not really sure yet to be honest', 'That depends honestly, hard to say', 'Whatever pays well I guess',
    'I was hoping you could suggest something', 'Honestly I am not really certain', 'Hard to say at this point',
    'I am still quite unsure', 'Really not sure', 'You tell me, what suits my background', 'I was hoping you would tell me']) {
    assert.equal(isIntakeDetour(GOAL, reply), true, reply);
    assert.ok(!facts(GOAL, reply, { category: 'Graduate', degree: 'MBA' }).postMbaGoal, reply);
  }
  assert.ok(facts(GOAL, 'Help people who are not sure about money make better choices', {}).postMbaGoal);
});

test('clear places are accepted', () => {
  for (const [reply, places, excluded] of [
    ['Anywhere is fine', ['Global']], ["I don't mind where", ['Global']], ["I really don't mind where", ['Global']],
    ['Actually London', ['UK']], ['No wait, Europe not the US', ['Europe'], ['USA']], ['US. The UK is not an option', ['USA'], ['UK']],
    ['France. Germany is out', ['France'], ['Germany']],
  ]) {
    const result = facts(WHERE, reply, { category: 'Graduate', degree: 'MBA', postMbaGoal: 'Consulting' });
    assert.deepEqual(result.targetCountries, places, reply);
    assert.deepEqual(result.excludedCountries || [], excluded || [], reply);
  }
  for (const reply of ['The UK more than the US', 'Europe but nowhere too cold']) assert.equal(isIntakeDetour(WHERE, reply), true, reply);
});

test('a goal about building schools answers the goal question', () => {
  for (const reply of ['I want to help build schools in rural areas', 'I want to build schools for girls', "I'd like to create programs that retrain miners"]) {
    assert.equal(isSchoolListRequest(reply, GOAL), false, reply);
    assert.ok(facts(GOAL, reply, { category: 'Graduate', degree: 'MBA' }).postMbaGoal, reply);
    assert.equal(facts(GOAL, reply, { category: 'Graduate', degree: 'MBA' }).schoolListRequested, false, reply);
  }
  for (const reply of ['Show me my school list', 'Can you recommend schools', 'I want to see my school list', 'I want to build my school list', 'Build schools list']) {
    assert.equal(isSchoolListRequest(reply, GOAL), true, reply);
  }
  // Anywhere else the rule is unchanged.
  assert.equal(isSchoolListRequest('I want to help build schools in rural areas'), true);
});

test('a new list is told apart from seeing the old one', () => {
  for (const reply of ['Recommend my portfolio', 'Recommend schools for me', 'Give me a new school list', 'Build my school list now', 'Please update my school list']) {
    assert.equal(wantsNewList(reply), true, reply);
  }
  for (const reply of ['Show my school list', 'Where is my list?', 'No US schools please', 'continue']) assert.equal(wantsNewList(reply), false, reply);
});
