import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { monthSpan } from '../insight-tracker.js';

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan'];

test('a span within one month shows that month once', () => {
  assert.equal(monthSpan({ start: 11, length: 1 }, months), 'Dec');
  assert.equal(monthSpan({ start: 11, length: 3 }, months), 'Dec to Jan');
  assert.equal(monthSpan({ start: 12, length: 2 }, months), 'Jan');
  assert.equal(monthSpan({ start: 8, length: 0 }, months), 'Sep');
});

test('the first message depends on the track as well as the layout', () => {
  const app = readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /function buildInitialChat\(language, name, profile\) \{[\s\S]{0,200}usesPlatformShell\(getTrackConfig\(profile \|\| \{\}\)\.key\)/);
  assert.match(app, /buildInitialChat\(loadLanguage\(\), user\?\.name, data\?\.profile\)/);
});
