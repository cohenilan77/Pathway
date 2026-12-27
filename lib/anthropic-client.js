import Anthropic from '@anthropic-ai/sdk';
import { limited } from './ai-call.js';

export function createAnthropicClient(options = {}) {
  const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
    ...options,
  });
  client.messages.create = limited(client.messages.create.bind(client.messages));
  return client;
}
