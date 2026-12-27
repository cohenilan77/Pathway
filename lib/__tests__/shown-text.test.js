import test from 'node:test';
import assert from 'node:assert/strict';
import { shownFromStudent, shownFromAdvisor } from '../shown-text.js';
import { listForPlaces } from '../school-places.js';

test('a bubble shows the file or the label that was tapped', () => {
  assert.equal(shownFromStudent('Here is my CV/resume profile source bundle.\nLong text', 'cv.pdf'), 'cv.pdf');
  assert.equal(shownFromStudent('Here is my CV. Text'), 'My CV');
  assert.equal(shownFromStudent(listForPlaces(['United Kingdom'])).startsWith('Search for schools in '), true);
  assert.equal(shownFromStudent('Recommend my portfolio'), 'Show schools');
  assert.equal(shownFromStudent('Help me with this step: Book GMAT. Give me one small thing I can do first.'), 'Help me with: Book GMAT');
  assert.equal(shownFromStudent('I want to study in France'), 'I want to study in France');
});

test('saving schools is said once, by the school card', () => {
  assert.equal(shownFromAdvisor('Your target schools are saved. More text'), 'More text');
  assert.equal(shownFromAdvisor('Your targets are locked in. Now let’s begin.'), 'Now let’s begin.');
  assert.equal(shownFromAdvisor('Your matched schools are ready.'), '');
  assert.equal(shownFromAdvisor('Cranfield is a good fit.'), 'Cranfield is a good fit.');
});
