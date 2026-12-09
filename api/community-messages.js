import { getStore } from '../lib/store.js';
import { randomBytes } from 'crypto';
import { requireUser } from '../lib/request-auth.js';

const MAX_TEXT = 2000;
const MAX_MESSAGES = 500;

function parseMessages(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try { return JSON.parse(val); } catch { return []; }
}

export default async function handler(req, res) {
  const store = getStore();
  const user = await requireUser(req, res);
  if (!user) return;

  try {
    if (req.method === 'POST') {
      const { groupId } = req.body || {};
      const text = String(req.body?.text || '').trim().slice(0, MAX_TEXT);
      // Identity always comes from the session, never from the request body.
      const userId = String(user.id);
      const userName = user.name || 'User';

      if (!groupId || !text) {
        return res.status(400).json({ error: 'Missing fields' });
      }

      const key = `messages:${groupId}`;
      const existing = await store.get(key);
      const messages = parseMessages(existing);

      const message = {
        id: randomBytes(8).toString('hex'),
        groupId,
        userId,
        userName: userName || 'User',
        text,
        createdAt: Date.now(),
      };

      messages.push(message);
      await store.set(key, messages.slice(-MAX_MESSAGES));

      return res.json(message);
    }

    if (req.method === 'GET') {
      const { groupId } = req.query;

      if (!groupId) {
        return res.status(400).json({ error: 'Missing groupId' });
      }

      const key = `messages:${groupId}`;
      const existing = await store.get(key);
      const messages = parseMessages(existing);

      return res.json({ messages });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('[community-messages]', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
