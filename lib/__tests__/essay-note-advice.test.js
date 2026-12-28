import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the advice in an open essay note is never hidden', () => {
  const css = readFileSync(new URL('../../src/components/journey/journey.css', import.meta.url), 'utf8');
  const hiding = [...css.matchAll(/([^{}]+)\{[^{}]*display:\s*none[^{}]*\}/g)].flatMap(match => match[1].split(',')).map(item => item.trim());
  assert.deepEqual(hiding.filter(item => /pj-note-body(\s+(p|h4|\*))?$/.test(item)), []);
});
