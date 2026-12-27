import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTracker } from '../insight-tracker.js';

const timeline = destination => buildTracker({ profile: { category: 'Undergraduate', grade: '11', destination }, now: Date.parse('2026-12-27T12:00:00Z') }).timeline;

test('a ruled-out country is not shown as a target timeline', () => {
  assert.equal(timeline('Anywhere except USA').rows.length, 0);
  assert.equal(timeline('Anywhere except USA, UK').rows.length, 0);
});

test('named targets keep their timeline', () => {
  assert.match(timeline('USA').note, /Typical US timing/);
  assert.match(timeline('UK').note, /Typical UK timing/);
});
