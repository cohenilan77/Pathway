import { getStore } from '../lib/store.js';
import { randomBytes } from 'crypto';
import { getSessionUser } from '../lib/session-auth.js';
import { canAccessCommunityRoom, dmSeenKey, initials } from '../lib/community-access.js';

const MAX_MESSAGE_CHARS = 4000;
const MAX_MESSAGES_RETURNED = 500;

function parseMessages(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  try { return JSON.parse(val); } catch { return []; }
}

// New messages are appended to a list, so two people sending at the same moment
// cannot overwrite each other. Messages from before that change stay under the
// old key and are still shown.
const legacyKey = (groupId) => `messages:${groupId}`;
const listKey = (groupId) => `messages:list:${groupId}`;

async function readMessages(store, groupId) {
  const [legacy, recent] = await Promise.all([
    store.get(legacyKey(groupId)),
    store.lrange(listKey(groupId), -MAX_MESSAGES_RETURNED, -1),
  ]);
  return [...parseMessages(legacy), ...(recent || [])].slice(-MAX_MESSAGES_RETURNED);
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
      // Direct messages carry initials only.
      const userName = String(groupId || '').startsWith('dm-') ? initials(user.name) : user.name;

      if (!groupId || !text.trim()) {
        return res.status(400).json({ error: 'Missing fields' });
      }
      if (!(await canAccessCommunityRoom(user, groupId))) {
        return res.status(403).json({ error: 'You do not have access to this chat.' });
      }

      const message = {
        id: randomBytes(8).toString('hex'),
        groupId,
        userId,
        userName: userName || 'User',
        text,
        createdAt: Date.now(),
      };

      await store.rpush(listKey(groupId), message);

      return res.json(message);
    }

    if (req.method === 'GET') {
      const { groupId } = req.query;

      if (!groupId) {
        return res.status(400).json({ error: 'Missing groupId' });
      }
      if (!(await canAccessCommunityRoom(user, groupId))) {
        return res.status(403).json({ error: 'You do not have access to this chat.' });
      }

      const stored = await readMessages(store, groupId);
      // Also for direct messages saved before, which hold the full name.
      const messages = String(groupId).startsWith('dm-')
        ? stored.map((message) => ({ ...message, userName: initials(message.userName) }))
        : stored;
      if (String(groupId).startsWith('dm-') && messages.length) {
        await store.set(dmSeenKey(user.id, groupId), Date.now());
      }
      return res.json({ messages });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('[community-messages]', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
