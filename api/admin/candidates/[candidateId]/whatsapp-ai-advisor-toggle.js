import { canAccessCandidate, getActor } from '../../../../lib/admin.js';
import { isWhatsAppEnabled } from '../../../../lib/messaging-flags.js';
import { getUserById, publicUser } from '../../../../lib/db.js';
import { pause, start } from '../../../../lib/whatsappAiAdvisor/service.js';

function candidateIdFromRequest(req) {
  if (req.body?.candidateId) return req.body.candidateId;
  const pathname = new URL(req.url, 'http://pathway.local').pathname;
  const match = pathname.match(/\/api\/admin\/candidates\/([^/]+)\/whatsapp-ai-advisor-toggle\/?$/);
  return match ? decodeURIComponent(match[1]) : '';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const actor = await getActor(req);
  if (!actor) return res.status(401).json({ error: 'Unauthorized.' });

  const candidateId = candidateIdFromRequest(req);
  const candidate = candidateId ? await getUserById(candidateId) : null;
  if (!candidate) return res.status(404).json({ error: 'Candidate not found.' });
  if (!canAccessCandidate(actor, candidate)) return res.status(403).json({ error: 'Forbidden.' });
  if (typeof req.body?.active !== 'boolean') return res.status(400).json({ error: 'active must be true or false.' });

  if (!isWhatsAppEnabled()) return res.status(403).json({ error: 'WhatsApp is turned off.' });

  try {
    const updated = req.body.active
      ? await start(candidateId, actor)
      : await pause(candidateId, actor);
    return res.status(200).json({
      ok: true,
      candidate: publicUser(updated),
      message: req.body.active
        ? 'Kickoff sent. AI Advisor will begin once the candidate replies.'
        : 'AI Advisor paused for this candidate.',
    });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Could not update WhatsApp AI Advisor.' });
  }
}
