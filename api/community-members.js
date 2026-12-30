import { hasPlan, planRequiredMessage } from '../lib/plans.js';
import { getUserIdByToken, getAllUserIds, getUserById, ROLES } from '../lib/db.js';
import { communityPeerFilter, hasMessages, hasUnread, initials } from '../lib/community-access.js';
import { getStore } from '../lib/store.js';
import { directMessageRoomId } from '../src/lib/communityGroups.js';

export default async function handler(req, res) {
  const match = (req.headers.authorization || '').match(/^Bearer (.+)$/i);
  if (!match) return res.status(401).json({ error: 'Unauthorized' });

  const requestingUserId = await getUserIdByToken(match[1]);
  if (!requestingUserId) return res.status(401).json({ error: 'Invalid session' });
  if (!hasPlan(await getUserById(requestingUserId), 'ai')) return res.status(403).json({ error: planRequiredMessage('ai') });

  try {
    const isPeer = await communityPeerFilter(requestingUserId);
    const ids = await getAllUserIds();
    const members = [];

    const listing = async (id) => {
      if (String(id) === String(requestingUserId)) return null;
      const user = await getUserById(id);
      if (!user || user.role !== ROLES.candidate) return null;

      const memberId = user.uid || user.id || id;
      if (String(memberId) === String(requestingUserId)) return null;
      if (!(await isPeer(memberId))) return null;
      return { id: memberId, initials: initials(user.name) };
    };
    // A group at a time, so a long list does not outlast the request.
    for (let start = 0; start < ids.length; start += 20) {
      members.push(...(await Promise.all(ids.slice(start, start + 20).map(listing))).filter(Boolean));
    }

    // Where each listed person stands with this one, for the Connect button.
    const store = getStore();
    const listed = new Set(members.map((member) => String(member.id)));
    const inSet = async (key) => ((await store.smembers(key)) || []).map(String).filter((id) => listed.has(id));
    const partners = await inSet(`friendship:friends:${requestingUserId}`);
    const sent = await inSet(`friendship:requests:outgoing:${requestingUserId}`);
    const received = await inSet(`friendship:requests:incoming:${requestingUserId}`);
    // This person's own direct chats: the room ids come from their login.
    const chats = (await Promise.all([...listed].map(async (id) => {
      const roomId = directMessageRoomId(requestingUserId, id);
      if (!(await hasMessages(store, roomId))) return null;
      return { id, unread: await hasUnread(store, requestingUserId, roomId) };
    }))).filter(Boolean);
    const canMessage = [...new Set([...partners, ...chats.map((chat) => chat.id)])];

    res.json({ members, partners, sent, received, canMessage, chats });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}
