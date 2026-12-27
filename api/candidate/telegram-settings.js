import { isTelegramEnabled } from '../../lib/messaging-flags.js';
import { getUserById, getUserIdByToken, setCandidateTelegramIdIndex } from '../../lib/db.js';
import { getStore } from '../../lib/store.js';
import { sendViaTelegram } from '../../lib/telegram/outbound.js';

function getToken(req) {
  const header = req.headers.authorization || '';
  if (header.toLowerCase().startsWith('bearer ')) return header.slice(7).trim();
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!isTelegramEnabled()) {
    return res.status(403).json({ error: 'Telegram is not available at the moment.' });
  }

  const token = getToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const userId = await getUserIdByToken(token);
    if (!userId) {
      return res.status(401).json({ error: 'Invalid session' });
    }

    const user = await getUserById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { telegramUserId, telegramOptIn } = req.body || {};
    const enabling = telegramOptIn === true;
    const normalizedId = String(telegramUserId || user.telegramUserId || '').trim();

    if (enabling && !/^\d+$/.test(normalizedId)) {
      return res.status(400).json({
        error: 'Invalid Telegram User ID format',
        message: 'Telegram User ID must be a number (e.g., 987654321). Get it from @userinfobot',
      });
    }

    if (enabling) {
      const confirmation = await sendViaTelegram(
        normalizedId,
        `Hi ${user.name || 'there'}, Pathway Telegram is connected. Log out of the website, then message me here to continue with your AI Advisor. Send /livechat followed by a message whenever you want your consultant instead.`
      );
      if (!confirmation.success) {
        return res.status(400).json({
          error: confirmation.error || 'Could not contact this Telegram account.',
          message: 'Open the Pathway Telegram bot, tap Start, then save these settings again.',
        });
      }
    }

    const store = getStore();
    const updated = {
      ...user,
      telegramUserId: normalizedId,
      telegramOptIn: enabling,
      telegramOptInTimestamp: enabling ? Date.now() : null,
      telegramOptOut: enabling ? false : user.telegramOptOut,
      telegramAiAdvisorSessionActive: enabling,
      telegramAiAdvisorSessionStartedAt: enabling ? Date.now() : user.telegramAiAdvisorSessionStartedAt,
      telegramAiAdvisorSessionPausedAt: enabling ? null : Date.now(),
      telegramHumanChatActive: false,
      telegramHumanChatPending: false,
      telegramHumanChatPendingAt: null,
      telegramHumanChatPendingMessages: [],
      telegramHumanChatLastStaffAt: null,
    };
    await store.set(`user:${userId}`, updated);

    if (normalizedId) {
      await setCandidateTelegramIdIndex(userId, normalizedId);
    }

    return res.status(200).json({
      success: true,
      message: 'Telegram settings saved',
      data: {
        telegramUserId: updated.telegramUserId,
        telegramOptIn: updated.telegramOptIn,
        telegramOptInTimestamp: updated.telegramOptInTimestamp,
        telegramAiAdvisorSessionActive: updated.telegramAiAdvisorSessionActive,
      },
    });
  } catch (err) {
    console.error('Telegram settings error:', err.message);
    return res.status(500).json({ error: err.message });
  }
}
