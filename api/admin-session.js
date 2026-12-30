import { canAccessCandidate, getActor, refuseActor } from '../lib/admin.js';
import { getUserById, getUserData, setUserData, publicUser } from '../lib/db.js';
import { markStaffEdit } from '../lib/staff-edits.js';
import { cleanSessionData, staffSessionData } from '../lib/safe-text.js';
import { normalizeProgramList } from '../lib/program-normalizer.js';

export default async function handler(req, res) {
  const actor = await getActor(req);
  if (!actor) {
    refuseActor(req, res);
    return;
  }

  if (req.method === 'GET') {
    const userId = new URL(req.url, 'http://x').searchParams.get('userId');
    if (!userId) {
      res.status(400).json({ error: 'userId is required.' });
      return;
    }
    const user = await getUserById(userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (!canAccessCandidate(actor, user)) {
      res.status(403).json({ error: 'You do not have access to this candidate.' });
      return;
    }
    const data = await getUserData(userId);
    if (data?.programs) data.programs = normalizeProgramList(cleanSessionData({ programs: data.programs }).programs);
    res.status(200).json({ user: publicUser(user), data: staffSessionData(data) });
    return;
  }

  if (req.method === 'POST') {
    const { userId, patch } = req.body || {};
    if (!userId || !patch) {
      res.status(400).json({ error: 'userId and patch are required.' });
      return;
    }
    const user = await getUserById(userId);
    if (!canAccessCandidate(actor, user)) {
      res.status(403).json({ error: 'You do not have access to this candidate.' });
      return;
    }
    const existing = (await getUserData(userId)) || {};
    // staffEdits is bookkeeping, and the overall score is applied to the latest
    // scores so a stale staff screen cannot roll back newer ones.
    // cvFile says where a candidate's upload is stored; only their own upload sets it.
    const { staffEdits, cvFile, ...edits } = cleanSessionData(patch);
    if (edits.override !== undefined && existing.scores) edits.scores = { ...existing.scores, overall: edits.override };
    const updated = markStaffEdit({ ...existing, ...edits }, Object.keys(edits));
    if (updated?.programs) updated.programs = normalizeProgramList(cleanSessionData({ programs: updated.programs }).programs);
    await setUserData(userId, updated);
    res.status(200).json({ ok: true, data: staffSessionData(updated) });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
