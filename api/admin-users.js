import { canAccessCandidate, getActor, refuseActor } from '../lib/admin.js';
import { ensureSuperAdminAccount, getAllUserIds, getUserById, getUserData, publicUser, findPossibleDuplicates, ROLES } from '../lib/db.js';
import { countUnread } from '../lib/chat.js';
import { listPlanRequests } from '../lib/plan-requests.js';
import { cleanSessionData } from '../lib/safe-text.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const actor = await getActor(req);
  if (!actor) {
    refuseActor(req, res);
    return;
  }
  if (actor.role === ROLES.admin) await ensureSuperAdminAccount();
  const ids = await getAllUserIds();
  const users = await Promise.all(
    ids.map(async (id) => {
      const user = await getUserById(id);
      if (!user) return null;
      if (actor.role === ROLES.consultant && !canAccessCandidate(actor, user)) return null;
      const data = cleanSessionData(await getUserData(id));
      const unreadMessages = (user.role || ROLES.candidate) === ROLES.candidate ? await countUnread(id, ROLES.consultant) : 0;
      // Advisory near-duplicate signal for the admin candidate list (never blocks).
      // Computed only on this list endpoint — kept off login/chat paths.
      const possibleDuplicates = await findPossibleDuplicates(user.email, user.id);
      return {
        ...publicUser(user),
        unreadMessages,
        ...(possibleDuplicates.length ? { possibleDuplicates } : {}),
        chatLength: Array.isArray(data?.chat) ? data.chat.length : 0,
        sessionActive: Array.isArray(data?.chat) && data.chat.length > 1,
        stepIdx: data?.stepIdx || 0,
        scores: data?.scores || null,
        programCount: Array.isArray(data?.programs) ? data.programs.length : 0,
        degree: data?.profile?.degree || null,
        category: data?.profile?.category || null,
        topInsight: data?.strengths?.[0] || null,
        suspended: !!user.suspended,
        lastLoginAt: user.lastLoginAt || null,
        lastActiveAt: user.lastActiveAt || null,
        loginCount: user.loginCount || 0,
        loginHistory: user.loginHistory || [],
        sessionDurationMs: (user.lastLoginAt && user.lastActiveAt)
          ? Math.max(0, user.lastActiveAt - user.lastLoginAt)
          : null,
      };
    })
  );
  const visible = users.filter(Boolean);
  // Consultants see requests from their own candidates only.
  const visibleIds = new Set(visible.map((user) => user.id));
  const planRequests = (await listPlanRequests())
    .filter((request) => actor.role === ROLES.admin || visibleIds.has(request.userId));
  res.status(200).json({ actor: publicUser(actor), users: visible, planRequests });
}
