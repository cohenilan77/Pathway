import test from 'node:test';
import assert from 'node:assert/strict';
import { workAnswer } from '../../lib/candidate-facts.js';

const HOW_LONG = 'How long have you worked?';
const years = (text) => workAnswer(HOW_LONG, text)?.workYears;

test('years written in words are understood', () => {
  for (const [said, expected] of [['six years', 6], ['about six', 6], ['half a year', 0.5], ['a year and a half', 1.5], ['two and a half years', 2.5],
    ['one year', 1], ['a year', 1], ['18 months', 1.5], ['six months', 0.5], ['twelve', 12], ['over ten years', 10], ['twenty five years', 25], ['6', 6], ['5 to 7 years', 6]]) {
    assert.equal(years(said), expected, said);
  }
  for (const said of ['a while', 'quite long', 'no idea really, ages']) assert.equal(years(said), undefined, said);
});
