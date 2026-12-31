import test from 'node:test';
import assert from 'node:assert/strict';
import { TOP, listPlace, placeCard, resultPlace } from '../chat-places.js';
import { ANALYSIS_READY_QUESTION, EXPLORE_READY_MESSAGE } from '../analysis-summary.js';

const ai = text => ({ role: 'ai', text });
const me = text => ({ role: 'user', text });

test('the result stands with the message that brought it, whatever is said later', () => {
  const career = [ai('Hello'), me('My CV'), ai(EXPLORE_READY_MESSAGE)];
  assert.equal(resultPlace(career), 2);
  assert.equal(resultPlace([...career, me('Help me explore career directions'), ai('Which one? → A | B')]), 2);
  assert.equal(resultPlace([ai(ANALYSIS_READY_QUESTION), me('Hi'), ai('Hi')]), 0);
  assert.equal(resultPlace([ai('Hello')]), null);
});

test('the school list stands with the answer to the last request for it', () => {
  const chat = [ai(ANALYSIS_READY_QUESTION), me('Recommend my portfolio'), ai('Your matched schools are ready.')];
  assert.equal(listPlace(chat), 2);
  assert.equal(listPlace([...chat, me('What is Booth like?'), ai('A big school.')]), 2);
  assert.equal(listPlace([me('Hi'), ai('Hello')]), null);
});

test('a card that arrives now stands last, and newer messages go below it', () => {
  let memory = placeCard({}, { key: '', last: 3 });
  memory = placeCard(memory, { key: 'a|b', last: 4 });
  assert.equal(memory.at, 4);
  memory = placeCard(memory, { key: 'a|b', last: 8 });
  assert.equal(memory.at, 4);
  assert.equal(placeCard(memory, { key: 'a|b|c', last: 9 }).at, 9);
});

test('a card saved earlier never lands under newer messages', () => {
  const loading = placeCard({}, { key: '', last: -1, ready: false });
  assert.equal(placeCard(loading, { key: 'a', last: 6 }).at, TOP);
  assert.equal(placeCard(loading, { key: 'a', known: 2, last: 6 }).at, 2);
});
