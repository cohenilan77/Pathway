import { getActor, refuseActor } from '../lib/admin.js';
import { publicMessage } from '../lib/user-error.js';
import { ROLES } from '../lib/db.js';
import { getAgentArchitecture, getAgentArchitectureAudit, setAgentArchitecture } from '../lib/agent-architecture.js';
import { getArchitectureMetrics } from '../lib/architecture-metrics.js';

export default async function handler(req, res) {
  const actor = await getActor(req);
  if (!actor) return refuseActor(req, res);
  if (actor.role !== ROLES.admin) return res.status(403).json({ error: 'Forbidden.' });

  if (req.method === 'GET') {
    const [config, audit, metrics] = await Promise.all([getAgentArchitecture(), getAgentArchitectureAudit(), getArchitectureMetrics()]);
    return res.status(200).json({ config, metrics, audit: (audit || []).slice(-20).reverse() });
  }
  if (req.method === 'POST') {
    try {
      const config = await setAgentArchitecture({ mode: req.body?.mode, updatedBy: actor.email || actor.id });
      return res.status(200).json({ ok: true, config });
    } catch (error) {
      return res.status(400).json({ error: publicMessage(error, 'Could not change the agent architecture.') });
    }
  }
  return res.status(405).json({ error: 'Method not allowed' });
}
