import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ANTHROPIC_API_KEY ||= 'test-placeholder';
const { BaseAgent } = await import('../agents/BaseAgent.js');

test('the time limit on a specialist call is cleared once it answers', async () => {
  const agent = new BaseAgent({ name: 'ProfileAgent', systemPrompt: 'x' });
  agent.client = { messages: { create: async () => ({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', usage: {} }) } };
  const timers = () => process.getActiveResourcesInfo().filter((type) => type === 'Timeout').length;
  const before = timers();
  await agent.execute([{ role: 'user', content: 'hello' }]);
  assert.equal(timers(), before);
});
