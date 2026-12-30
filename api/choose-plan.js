import { getSessionUser } from '../lib/session-auth.js';
import { enforceRateLimit } from '../lib/rate-limit.js';
import { ROLES, updateManagedUser } from '../lib/db.js';
import { PLAN_CATALOG } from '../lib/plan-catalog.js';
import { instantPlans } from '../lib/instant-plans.js';
import { createPlanRequest } from '../lib/plan-requests.js';

// Switches the signed-in candidate's own plan on, where that needs no payment.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!instantPlans()) return res.status(403).json({ error: 'Plans are switched on by our team. Send a request instead.' });
  const user = await getSessionUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  if (user.role !== ROLES.candidate) return res.status(403).json({ error: 'Only candidates have a plan.' });
  if (!(await enforceRateLimit(req, res, { name: 'choose-plan', key: user.id, limit: 60, windowSeconds: 600 }))) return undefined;
  const plan = String(req.body?.plan || '');
  if (!PLAN_CATALOG.some((item) => item.key === plan)) return res.status(400).json({ error: 'Choose one of the plans.' });
  const updated = await updateManagedUser(user.id, { plan }, { allowUnassigned: true });
  // Kept for staff, who arrange payment. The plan is on even if this fails.
  if (plan !== 'free' && plan !== user.plan) {
    await createPlanRequest({ userId: user.id, name: user.name || '', email: user.email || '', contactEmail: user.email || '', phone: '', plan, message: 'Chosen in the app and already switched on. Payment is not arranged yet.' })
      .catch((error) => console.error('[choose-plan] The choice was not listed for staff:', error.message));
  }
  return res.status(200).json({ ok: true, plan: updated.plan });
}
