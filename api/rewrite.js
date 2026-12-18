import { EssayAgent } from '../lib/agents/sub/EssayAgent.js';
import { getSessionUser } from '../lib/session-auth.js';
import { enforceRateLimit } from '../lib/rate-limit.js';

const MAX_ESSAY_CHARS = 20000;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Not authenticated.' });
  }
  if (!(await enforceRateLimit(req, res, { name: 'rewrite', key: user.id, limit: 30, windowSeconds: 600 }))) return;

  const { text, school, narrative, narrativeText } = req.body || {};
  if (!text) {
    return res.status(400).json({ error: 'text is required' });
  }
  if (String(text).length > MAX_ESSAY_CHARS) {
    return res.status(413).json({ error: 'Essay text is too long.' });
  }

  try {
    const agent = new EssayAgent();
    const narrativeNote = narrative === 'pivot'
      ? 'The candidate chose a Pivot narrative — reframe past experience as preparation for a bold new direction.'
      : 'The candidate chose an Upgrade narrative — emphasize momentum and why this program is the next logical step.';
    const feedback = `Rewrite for ${school || 'a top business school'}. ${narrativeNote} Improve verb strength, specificity, and emotional resonance. Return ONLY the rewritten essay text, no commentary.`;
    const result = await agent.improve(text, feedback, narrativeText);
    return res.status(200).json({ result: result.text });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
