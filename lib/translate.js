import { recordUsage } from './usage.js';
import { createAnthropicClient } from './anthropic-client.js';

const client = createAnthropicClient();
const MODEL = 'claude-haiku-4-5-20251001';

const MAX_OUTPUT_TOKENS = 8000;
const COMMON_ENGLISH_WORDS = new Set(['the', 'and', 'of', 'to', 'for', 'with', 'is', 'my', 'that', 'by', 'from', 'this']);

// Cheap check that avoids a model call for text that is clearly English.
// Unsure (short or mixed text) returns false, so the model decides.
export function looksEnglish(text) {
  const letters = text.match(/\p{L}/gu) || [];
  if (!letters.length) return true;
  const nonLatin = letters.filter((letter) => !/\p{Script=Latin}/u.test(letter)).length;
  if (nonLatin / letters.length > 0.02) return false;
  const words = text.toLowerCase().match(/\p{L}+/gu) || [];
  if (words.length < 12) return false;
  const common = words.filter((word) => COMMON_ENGLISH_WORDS.has(word)).length;
  return common / words.length >= 0.05;
}

// Returns the English version, or the original text whenever a complete
// translation is not available. It never throws and never returns cut-off text,
// because callers store the result in place of what the candidate wrote.
export async function toEnglish(text, userId = 'anonymous', conversationId = 'legacy_session', { anthropic = client } = {}) {
  if (!text || !text.trim() || looksEnglish(text)) return text;

  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      messages: [{
        role: 'user',
        content: `Detect the language of the text below. If it is already English, output it unchanged. Otherwise, translate it to English, preserving structure and meaning as closely as possible. Output only the resulting text, no commentary, no preamble.\n\n---\n\n${text}`,
      }],
    });
    recordUsage({
      userId,
      conversationId,
      feature: 'translation',
      model: MODEL,
      inputTokens: response.usage?.input_tokens,
      outputTokens: response.usage?.output_tokens,
    }).catch((e) => console.error('Failed to record usage:', e));
    if (response.stop_reason !== 'end_turn') return text;
    return response.content[0]?.text || text;
  } catch (error) {
    console.error('Translation failed; keeping the original text:', error.message);
    return text;
  }
}

export async function fieldsToEnglish(fields, userId = 'anonymous', conversationId = 'legacy_session') {
  const translated = await Promise.all(fields.map((f) => toEnglish(f, userId, conversationId)));
  return translated;
}
