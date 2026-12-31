import { EssayAgent } from '../lib/agents/sub/EssayAgent.js';
import { requireAiAccess } from '../lib/ai-access.js';
import { parseEssayReview } from '../lib/essay-review.js';
import { LANGUAGES } from '../src/constants.js';
import { recordUsage } from '../lib/usage.js';
import { getUserData } from '../lib/db.js';
import { checkReplacements } from '../lib/essay-facts.js';
import { traced } from '../lib/ai-call.js';
import { keepReview } from '../lib/keep-review.js';

const MAX_ESSAY_CHARS = 20000;
// What else may be sent with the draft: the name used in a message, and its length.
const LIMITS = {
  question: ['The essay question', 1000],
  school: ['The school name', 200],
  narrativeText: ['Your story', 4000],
  conversationId: ['The conversation reference', 100],
};
// The app may send the saved strategy in place of the story text.
const MAX_STRATEGY_CHARS = 40000;

// Returns [status, message] for a field that cannot be used, otherwise null.
function fieldProblem(body) {
  for (const [key, [label, max]] of Object.entries(LIMITS)) {
    const value = body[key];
    if (value === undefined || value === null) continue;
    const strategy = key === 'narrativeText' && typeof value === 'object' && !Array.isArray(value);
    if (typeof value !== 'string' && !strategy) return [400, `${label} must be text.`];
    if (strategy ? JSON.stringify(value).length > MAX_STRATEGY_CHARS : value.length > max) return [413, `${label} is too long.`];
  }
  return null;
}
const RETRY = 'The feedback did not come through. Please try again.';

// The essay editor's Analyze: feedback only. Nothing saved is changed here.
async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Essay feedback is part of the paid plans only.
  const user = await requireAiAccess(req, res, { name: 'essay-review', plan: 'ai', limit: 30 });
  if (!user) return;

  const { text, school, question, narrativeText, conversationId, language, keep, askedAt } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'Paste your essay text first.' });
  if (text.length > MAX_ESSAY_CHARS) return res.status(413).json({ error: 'Essay text is too long.' });
  const problem = fieldProblem(req.body);
  if (problem) return res.status(problem[0]).json({ error: problem[1] });

  try {
    const agent = new EssayAgent();
    // A review takes longer than a chat reply. The page that asked from the chat
    // waits for it, and can stop or start again.
    if (keep) agent.minTimeoutMs = 90_000;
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
    const checked = checkReplacements(review, [String(text), String(school || ''), facts.cv, facts.profile]);
    if (!keep) return res.status(200).json({ review: checked });
    const stored = { ...checked, school: school || '', reviewedAt: Date.now(), askedAt: Number(askedAt) || 0 };
    await keepReview(user.id, school, stored, saved.sessionId || conversationId).catch((error) => console.error('[essay-review] not kept:', error.message));
    return res.status(200).json({ review: stored });
  } catch (error) {
    console.error('[essay-review]', error.message);
    return res.status(502).json({ error: RETRY });
  }
}

export default traced('essay-review', handler);
