import { EssayAgent } from '../lib/agents/sub/EssayAgent.js';
import { requireAiAccess } from '../lib/ai-access.js';
import { parseEssayReview } from '../lib/essay-review.js';
import { LANGUAGES } from '../src/constants.js';
import { recordUsage } from '../lib/usage.js';
import { getUserData } from '../lib/db.js';
import { checkReplacements } from '../lib/essay-facts.js';

const MAX_ESSAY_CHARS = 20000;
const RETRY = 'The feedback did not come through. Please try again.';

// The essay editor's Analyze: feedback only. Nothing saved is changed here.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // The same access as asking for feedback in chat.
  const user = await requireAiAccess(req, res, { name: 'essay-review', chat: 'Analyze my essay', limit: 30 });
  if (!user) return;

  const { text, school, question, narrativeText, conversationId, language } = req.body || {};
  if (!String(text || '').trim()) return res.status(400).json({ error: 'Paste your essay text first.' });
  if (String(text).length > MAX_ESSAY_CHARS) return res.status(413).json({ error: 'Essay text is too long.' });

  try {
    const agent = new EssayAgent();
    // The only facts a suggestion may use.
    const saved = (await getUserData(user.id).catch(() => null)) || {};
    const facts = { cv: saved.cvText || '', profile: saved.profile || {} };
    const result = await agent.review(String(text), String(question || 'Not given'), school, narrativeText, LANGUAGES.includes(language) ? language : undefined, facts);
    await recordUsage({
      userId: user.id, conversationId, feature: 'essay_review', model: result.raw?.model || agent.model,
      inputTokens: result.usage?.input_tokens, outputTokens: result.usage?.output_tokens,
    }).catch((error) => console.error('Failed to record usage:', error.message));
    const review = parseEssayReview(result.text);
    if (!review) return res.status(502).json({ error: RETRY });
    return res.status(200).json({ review: checkReplacements(review, [String(text), String(school || ''), facts.cv, facts.profile]) });
  } catch (error) {
    console.error('[essay-review]', error.message);
    return res.status(502).json({ error: RETRY });
  }
}
