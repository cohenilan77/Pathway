import { getWebhookInfo, registerWebhook } from '../../lib/telegram/outbound.js';
import { isTelegramEnabled } from '../../lib/messaging-flags.js';
import { getUserById, getUserIdByToken, ROLES } from '../../lib/db.js';

function getToken(req) {
  const header = req.headers.authorization || '';
  if (header.toLowerCase().startsWith('bearer ')) return header.slice(7).trim();
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Require a valid admin session
  const sessionToken = getToken(req);
  if (!sessionToken) return res.status(401).json({ error: 'Unauthorized' });

  const userId = await getUserIdByToken(sessionToken);
  if (!userId) return res.status(401).json({ error: 'Invalid session' });
  const user = await getUserById(userId);
  if (!user || user.role !== ROLES.admin) return res.status(403).json({ error: 'Admin access required' });

  if (!isTelegramEnabled()) return res.status(403).json({ error: 'Telegram is turned off.' });

  const webhookUrl = process.env.TELEGRAM_WEBHOOK_URL;
  if (!webhookUrl) {
    return res.status(500).json({ error: 'TELEGRAM_WEBHOOK_URL env var is not set' });
  }

  const result = await registerWebhook(webhookUrl);
  if (!result.success) return res.status(500).json(result);
  const verification = await getWebhookInfo();
  if (!verification.success) return res.status(502).json(verification);
  if (verification.info?.url !== webhookUrl) {
    return res.status(502).json({ error: 'Telegram webhook verification returned a different URL.', webhook: verification.info });
  }
  return res.status(200).json({ success: true, webhook: verification.info });
}
