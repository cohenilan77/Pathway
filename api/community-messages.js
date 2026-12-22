import { getStore } from '../lib/store.js';
import { randomBytes } from 'crypto';
import { getSessionUser } from '../lib/session-auth.js';

const MAX_MESSAGE_CHARS = 4000;

function parseMessages(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try { return JSON.parse(val); } catch { return []; }
}

export default async function handler(req, res) {
  const store = getStore();

  try {
    // Identity always comes from the session, never from the request body.
    const user = await getSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }

    if (req.method === 'POST') {
      const { groupId } = req.body || {};
      const text = String(req.body?.text || '').slice(0, MAX_MESSAGE_CHARS);
      const userId = user.id;
      const userName = user.name;

      if (!groupId || !text.trim()) {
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
      await store.set(key, messages);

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
    res.status(500).json({ error: error.message });
  }
}
