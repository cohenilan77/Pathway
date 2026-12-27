import test from 'node:test';
import assert from 'node:assert/strict';
import { formatOptionsAsArrowPipe } from '../../lib/agents/tools/respond-with-options.js';
import { parseOptions } from '../../lib/advisor-turn.js';

test('choices are not appended to a reply that already offers its own', () => {
  const message = 'Do you want schools? → Recommend my portfolio | I have schools in mind';
  const reply = formatOptionsAsArrowPipe({ message, options: ['Tell me more', 'Not sure', 'Skip for now'] });
  assert.deepEqual(parseOptions(reply).options, ['Recommend my portfolio', 'I have schools in mind']);
});

test('a reply with an arrow in its prose still gets its choices', () => {
  const reply = formatOptionsAsArrowPipe({ message: 'Grades → essays. What next?', options: ['Grades', 'Essays'] });
  assert.match(reply, /→ Grades \| Essays$/);
});
