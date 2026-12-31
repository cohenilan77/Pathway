import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERVIEW_QUESTIONS, interviewTurn } from '../interview.js';
import { readStudentScore } from '../../agents/sub/InterviewAgent.js';
import { MainAgent } from '../../agents/MainAgent.js';
import { HybridCoordinator } from '../../hybrid-coordinator.js';
import { normalizeUndergradAdvisorOutput } from '../advisor-output.js';
import { translator } from '../../../src/i18n/translate.js';

const START = "I'd like to do my mock interview for Purdue University.";
const ANSWER = 'I led the debate club for three years and we reached the state final.';
const noModel = () => { throw new Error('no model call here'); };

async function walk(answers, agent = noModel, history = []) {
  let reply = await interviewTurn(START, history, {}, agent);
  let chat = [...history, { role: 'user', text: START }, { role: 'ai', text: reply.message }];
  for (const text of answers) {
    chat = [...chat, { role: 'user', text }];
    reply = await interviewTurn(text, chat, {}, agent);
    chat = [...chat, { role: 'ai', text: reply?.message }];
  }
  return { reply, chat };
}

test('questions come one at a time, with no model call, and survive the chat rules', async () => {
  const { chat } = await walk([ANSWER, ANSWER, ANSWER, ANSWER, ANSWER]);
  const asked = chat.filter(entry => entry.role === 'ai').map(entry => entry.text);
  assert.equal(asked.length, INTERVIEW_QUESTIONS.length);
  asked.forEach((text, index) => {
    assert.ok(text.includes(INTERVIEW_QUESTIONS[index]));
    assert.equal(normalizeUndergradAdvisorOutput(text, { message: ANSWER }).chatMessage, text);
  });
});

test('the last answer is scored once, from every answer, and saved for the school', async () => {
  const calls = [];
  const agent = () => ({ scoreStudent: async (...args) => { calls.push(args); return { result: { rating: 7, feedback: 'Clear story.', nextSteps: ['Name one class.'] }, usage: null, model: 'm' }; } });
  const { reply } = await walk([ANSWER, 'Skip', ANSWER, ANSWER, ANSWER, 'The last one.'], agent);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], 'Purdue University');
  assert.deepEqual(calls[0][0].map(pair => pair.answer), [ANSWER, '(skipped)', ANSWER, ANSWER, ANSWER, 'The last one.']);
  assert.deepEqual(reply.statePatch.interviews, { 'Purdue University': { school: 'Purdue University', rating: 7, feedback: 'Clear story.', nextSteps: ['Name one class.'] } });
  assert.match(reply.message, /^Score 7 of 10\. Clear story\. Name one class\./);
});

test('a second interview does not use the answers of the first', async () => {
  let pairs;
  const agent = () => ({ scoreStudent: async (given) => { pairs = given; return { result: { rating: 5, feedback: 'Fine.', nextSteps: [] } }; } });
  const first = await walk(Array(6).fill('Old answer here.'), agent);
  await walk(['New answer here.', 'Skip', 'Skip', 'Skip', 'Skip', 'Skip'], agent, first.chat);
  assert.deepEqual(pairs.map(pair => pair.answer), ['New answer here.', ...Array(5).fill('(skipped)')]);
});

test('stopping and skipping everything give no score', async () => {
  assert.match((await walk([ANSWER, 'Stop the interview'])).reply.message, /Nothing was scored/);
  const none = await walk(Array(6).fill('Skip'));
  assert.match(none.reply.message, /no score/);
  assert.deepEqual(none.reply.statePatch, {});
});

test('other messages stay with the advisor', async () => {
  assert.equal(await interviewTurn(ANSWER, [{ role: 'ai', text: 'What are your grades?' }], {}, noModel), null);
  assert.equal((await walk(['Which tests do I need?'])).reply, null);
});

test('an unreadable score is an error, never a made-up number', () => {
  assert.throws(() => readStudentScore('Great job!'));
  assert.throws(() => readStudentScore('{"rating": 14, "feedback": "Good."}'));
  assert.throws(() => readStudentScore('{"rating": 7}'));
  assert.deepEqual(readStudentScore('Here: {"rating":"6","feedback":"Good → clear","nextSteps":["Slow down"]}'), { rating: 6, feedback: 'Good clear.', nextSteps: ['Slow down.'] });
});

test('both ways into the chat start the interview for a school student', async () => {
  const profile = { category: 'Undergraduate', grade: '12' };
  const main = await new MainAgent().handle('ug_interview_a', START, { extra: { profile, chosenSchools: ['Purdue University'] } });
  assert.match(main.result.text, /^Question 1 of 6\./);
  const turn = await new HybridCoordinator().execute({ candidateId: 'ug_interview_b', message: START, candidateState: { profile, chosenSchools: ['Purdue University'] } });
  assert.match(turn.message, /^Question 1 of 6\./);
});

test('the interview is known in every language', async () => {
  for (const code of ['es', 'fr', 'pt', 'he', 'ar', 'zh']) {
    const [main, pages] = await Promise.all([import(`../../../src/i18n/${code}.js`), import(`../../../src/i18n/${code}-pages.js`)]);
    const pack = main.default || Object.values(main).find(value => value?.words);
    const translate = translator({ ...pack, words: { ...pack.words, ...pages.words }, patterns: [...pages.patterns, ...(pack.patterns || [])] });
    for (const text of [...INTERVIEW_QUESTIONS.map((question, at) => `Question ${at + 1} of 6. ${question}`), 'Skip', 'Stop the interview', 'The interview is stopped. Nothing was scored.', 'You skipped every question, so there is no score.', 'Score 7 of 10. Good.', 'What should I do next?']) assert.ok(translate(text), `${code}: ${text}`);
  }
});
