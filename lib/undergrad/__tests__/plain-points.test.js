import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { plainPoint } from '../plain-points.js';

test('every point the scoring engine can record has plain words', () => {
  const source = fs.readFileSync(new URL('../profile-temperature.js', import.meta.url), 'utf8');
  const recorded = [...source.matchAll(/detail\([^'"`\n]*?,\s*'([^']+)'/g)].map(match => match[1]);
  assert.ok(recorded.length > 30);
  for (const reason of recorded) {
    const shown = plainPoint(reason);
    assert.notEqual(shown, reason.split(' — ')[0].replace(/\.$/, ''), reason);
    assert.ok(shown.length <= 40, shown);
  }
  assert.equal(plainPoint('SAT 1450 falls in the deterministic testing band.'), 'Your SAT score is 1450');
  assert.equal(plainPoint('A point a person wrote.'), 'A point a person wrote');
});
