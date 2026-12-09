import { EssayAgent } from '../lib/agents/sub/EssayAgent.js';
import { requireUser } from '../lib/request-auth.js';
import { getUserData } from '../lib/db.js';

function targetLabel(profile = {}) {
  const degree = String(profile.degree || profile.program || '').trim();
  const category = String(profile.category || '').trim();
  if (category === 'Undergraduate') return 'an undergraduate university application';
  if (category === 'Postgraduate / Doctoral') return 'a doctoral (PhD) program application';
  if (degree && !/^graduate$/i.test(degree)) return `a ${degree} program application`;
  return 'a graduate program application';
}

function narrativeNoteFor(narrative, profile = {}) {
  if (profile.category === 'Postgraduate / Doctoral') return 'Keep the research motivation, question, and fit with the program at the centre.';
  if (profile.category === 'Undergraduate') return 'Keep the student\'s own voice; show reflection and growth, not a list of achievements.';
  if (narrative === 'pivot') return 'The candidate chose a Pivot narrative — reframe past experience as preparation for a bold new direction.';
  if (narrative === 'upgrade') return 'The candidate chose an Upgrade narrative — emphasize momentum and why this program is the next logical step.';
  return 'Keep the candidate\'s goals and reasons for this program clear and specific.';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const user = await requireUser(req, res);
  if (!user) return;

  const { text, school, narrative, narrativeText } = req.body || {};
  if (!text) {
    return res.status(400).json({ error: 'text is required' });
  }

  try {
    const agent = new EssayAgent();
    const stored = await getUserData(user.id).catch(() => null);
    const profile = stored?.profile || {};
    const feedback = `Rewrite for ${school || targetLabel(profile)}. ${narrativeNoteFor(narrative, profile)} Improve verb strength, specificity, and emotional resonance. Do not invent facts. Return ONLY the rewritten essay text, no commentary.`;
    const result = await agent.improve(text, feedback, narrativeText);
    return res.status(200).json({ result: result.text });
  } catch (err) {
    console.error('[rewrite]', err);
    return res.status(500).json({ error: 'Rewrite failed. Please try again.' });
  }
}
