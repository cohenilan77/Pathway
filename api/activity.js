import { getUserById, getUserIdByToken, touchActivity } from '../lib/db.js';
import { openPlanRequest } from '../lib/plan-requests.js';
import { recordCandidateActivity } from '../lib/candidate-activity.js';
import { strategistUnread } from '../lib/chat.js';

function getToken(req) {
  const match = String(req.headers.authorization || '').match(/^Bearer (.+)$/i);
  return match ? match[1] : '';
}

async function planNow(userId) {
  const [user, planRequest] = await Promise.all([getUserById(userId), openPlanRequest(userId)]);
  if (!user) return undefined;
  const consultant = user.consultantId ? await getUserById(user.consultantId).catch(() => null) : null;
  return { plan: user.plan || 'free', planRequest: planRequest || null, strategist: consultant?.name || '' };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const userId = await getUserIdByToken(getToken(req));
  if (!userId) return res.status(401).json({ error: 'Not authenticated.' });
  await touchActivity(userId);
  const event = req.body?.event;
  if (event === 'navigation') {
    const tab = String(req.body?.tab || 'workspace').slice(0, 80);
    await recordCandidateActivity(userId, {
      type: 'navigation',
      label: `Opened ${tab}`,
      detail: `Candidate navigated to the ${tab} area.`,
      metadata: { tab },
    }).catch(() => {});
  }
  // The heartbeat doubles as the check for new strategist replies.
  const unread = await strategistUnread(userId).catch(() => undefined);
  // So that a page left open follows a plan being switched on, off or requested.
  const plan = await planNow(userId).catch(() => undefined);
  return res.status(200).json({ ok: true, unread, ...plan });
}
