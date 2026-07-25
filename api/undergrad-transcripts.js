// Undergrad Rail v2 — consultant/admin transcript reader.
//
// Staff-only. Admins may read any student; consultants only their own assigned
// students (canAccessCandidate). Identity comes from the session token — never
// the body. Two actions:
//   list → per-session summaries + turn counts (+ a live peek if a session is
//          open right now). Full message bodies are NOT included here.
//   get  → the full verbatim messages for one archived session (drill-down).
import { getStore } from '../lib/store.js';
import { getChatActor } from '../lib/chat-auth.js';
import { canAccessCandidate } from '../lib/admin.js';
import { getUserById, ROLES } from '../lib/db.js';
import { getTranscripts, getTranscriptAt, peekLiveTranscript } from '../lib/undergrad/transcripts.js';
import { loadState } from '../lib/undergrad/state.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Auth: must be authenticated staff (admin or consultant).
  const actor = await getChatActor(req);
  if (!actor) return res.status(401).json({ error: 'Not authenticated.' });
  if (![ROLES.admin, ROLES.consultant].includes(actor.role)) {
    return res.status(403).json({ error: 'forbidden' });
  }

  const { action, userId, endedAt } = req.body || {};
  if (!userId) return res.status(400).json({ error: 'userId required' });

  // Authorize this staff member for THIS student.
  const candidate = await getUserById(userId);
  if (!candidate) return res.status(404).json({ error: 'student not found' });
  if (actor.role !== ROLES.admin && !canAccessCandidate(actor, candidate)) {
    return res.status(403).json({ error: 'forbidden' });
  }

  const store = getStore();

  try {
    if (action === 'list') {
      const sessions = await getTranscripts(userId, store, { limit: 50 });
      const state = await loadState(userId, store);
      return res.status(200).json({
        student: { name: state?.name, phase: state?.phase, mode: state?.mode },
        liveSession: await peekLiveTranscript(userId, store),   // null if none active
        sessions: sessions.map(s => ({
          endedAt: s.endedAt, phase: s.phase, summary: s.summary,
          flags: s.flags, turnCount: s.messages?.length || 0,
          // full messages intentionally omitted — the drill-down fetches them
        })),
      });
    }

    if (action === 'get') {
      const full = await getTranscriptAt(userId, endedAt, store);
      if (!full) return res.status(404).json({ error: 'not found' });
      return res.status(200).json(full);   // { endedAt, phase, summary, messages: [...] }
    }

    return res.status(400).json({ error: 'unknown action' });
  } catch (e) {
    console.error('[undergrad-transcripts] failed:', e.message);
    return res.status(500).json({ error: 'transcript_read_failed' });
  }
}
