// Advisor messages already in the chat, in the language chosen since.
import { requireAiAccess } from '../lib/ai-access.js';
import { traced } from '../lib/ai-call.js';
import { enforceRateLimit } from '../lib/rate-limit.js';
import { MAX_CHARS, MAX_LINES, saidByAdvisor, translateLines } from '../lib/chat-translation.js';
import { getUserData } from '../lib/db.js';
import { knownLanguage } from '../lib/reply-language.js';

async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const user = await requireAiAccess(req, res, { name: 'translate', limit: 40 });
  if (!user) return undefined;
  const { texts, conversationId } = req.body || {};
  const language = knownLanguage(req.body?.language);
  if (!language || !Array.isArray(texts) || !texts.length || texts.length > MAX_LINES || texts.some(text => typeof text !== 'string' || !text.trim())) return res.status(400).json({ error: 'Unknown request.' });
  if (texts.reduce((sum, text) => sum + text.length, 0) > MAX_CHARS) return res.status(413).json({ error: 'This is too long.' });
  // A message still being saved is asked for again a moment later.
  const said = saidByAdvisor(await getUserData(user.id));
  const known = texts.filter(said);
  if (!known.length) return res.status(200).json({ texts: texts.map(() => null) });
  if (!(await enforceRateLimit(req, res, { name: 'translate-day', key: user.id, limit: 150, windowSeconds: 86400 }))) return undefined;
  try {
    const lines = await translateLines(known, language, { userId: user.id, conversationId: typeof conversationId === 'string' ? conversationId.slice(0, 80) : undefined });
    let at = 0;
    return res.status(200).json({ texts: texts.map(text => (said(text) ? lines[at++] : null)) });
  } catch (error) {
    console.error('[translate]', error.message);
    return res.status(502).json({ error: 'This did not come through. Please try again.' });
  }
}

export default traced('translate', handler, { kind: 'translate', callMs: 45_000 });
