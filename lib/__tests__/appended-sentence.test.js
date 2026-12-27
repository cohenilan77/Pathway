import test from 'node:test';
import assert from 'node:assert/strict';
import { ANALYSIS_READY_QUESTION, appendSentence, withSchoolQuestion } from '../analysis-summary.js';
import { honourExclusions } from '../exclusions.js';

const options = text => String(text.split('→')[1] || '').split('|').map(item => item.trim());

test('a sentence added to a reply stays out of its choices', () => {
  const text = appendSentence('Pick one. → Yes | I have schools in mind', 'One more thing.');
  assert.deepEqual(options(text), ['Yes', 'I have schools in mind']);
  assert.match(text, /One more thing\./);
  assert.equal(appendSentence('Done.', 'One more thing.'), 'Done.\n\nOne more thing.');
});

test('the school question is not asked twice', () => {
  assert.equal(withSchoolQuestion(ANALYSIS_READY_QUESTION), ANALYSIS_READY_QUESTION);
  assert.equal(withSchoolQuestion('Which test? → GMAT | GRE'), 'Which test? → GMAT | GRE');
  assert.match(withSchoolQuestion('Thanks.'), /^Thanks\.\n\nDo you already have specific schools/);
});

test('the country notice keeps the choices whole', () => {
  const programs = [{ name: 'A', location: 'London, UK' }, { name: 'B', location: 'Paris, France' }];
  const reply = honourExclusions({ raw: `<PROGRAMS>${JSON.stringify(programs)}</PROGRAMS>Here they are. → Show schools | I have schools in mind` }, { excluded: ['UK'] });
  assert.equal(options(reply.raw).at(-1), 'I have schools in mind');
});
