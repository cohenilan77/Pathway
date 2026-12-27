import test from 'node:test';
import assert from 'node:assert/strict';
import { essayNotes } from '../essay-notes.js';
import { essayHint } from '../platform-hints.js';

const draft = 'I led a team that rebuilt payouts for small shops. It taught me to ask who waits for the money.';
const cv = 'Senior Product Manager, Northwind Payments. Managed the roadmap.';
const note = (replacement, sources = [cv]) => essayNotes({ specificFeedback: [{ line: 'I led a team that rebuilt payouts for small shops.', issue: 'x', replacement }] }, draft, sources)[0];
const actions = item => essayHint({ essayText: draft, note: item });

test('cutting, reordering and rephrasing can be accepted in one tap', () => {
  for (const text of ['I led a team that rebuilt payouts.', 'For small shops, I led the team that rebuilt payouts.', 'As a Senior Product Manager I led a team that rebuilt payouts for small shops.']) {
    assert.equal(note(text).check, false, text);
    assert.equal(actions(note(text)).actions[0].label, 'Accept', text);
  }
});

test('a claim the candidate never wrote has to be checked first', () => {
  for (const text of [
    'I led a team that rebuilt payouts for small shops, and the chief executive gave me an award for it.',
    'I led a team that rebuilt payouts, so small shops were paid the same day.',
    'I single-handedly rebuilt payouts for small shops.',
  ]) {
    assert.equal(note(text).check, true, text);
    const hint = actions(note(text));
    assert.equal(hint.actions[0].label, 'I checked, use it', text);
    assert.equal(hint.actions[0].type, 'note-accept');
    assert.equal(hint.caution, 'Check this is true before you use it.');
  }
});

test('with nothing to compare against but the draft, the check is asked for', () => {
  assert.equal(note('As a Senior Product Manager I led a team.', []).check, true);
});
