import test from 'node:test';
import assert from 'node:assert/strict';
import { afterFreeReply } from '../../lib/platform-hints.js';

const next = 'Your free school list is ready to build. Should I start it now? → Recommend my portfolio | See plans';

test('a side question after the free analysis is not passed off as answered', () => {
  const reply = afterFreeReply('How important is the GMAT?', next);
  assert.match(reply, /^A test score shows you can handle the coursework\. /);
  assert.match(reply, /Questions after the free analysis are part of the AI plan\./);
  assert.equal(reply.split('school list is ready').length, 2);
  assert.ok(reply.endsWith(next));
  assert.equal(afterFreeReply('What about visas?', next), `Questions after the free analysis are part of the AI plan. ${next}`);
});

test('anything that is not a question gets the next step alone', () => {
  assert.equal(afterFreeReply('ok thanks', next), next);
});
