// The reply to a turn is kept with the session even when no page is listening,
// so it is still there after a reload. Messages are named by the browser's
// request id, so a reply is never stored or shown twice.
import { getUserData, setUserData } from './db.js';
import { withSessionLock } from './session-lock.js';

const BLOCK = /<([A-Z_]+)>[\s\S]*?(<\/\1>|$)/g;

// Only what a person would read: no data blocks, no screen that does not exist.
export const readableReply = (text) => String(text || '')
  .replace(BLOCK, '')
  .replace(/<\/?[A-Z_]+>/g, '')
  .replace(/[^.!?\n]*\bAnalysis tab\b[^.!?\n]*[.!?]?/g, '')
  .trim();

export async function saveTurnReply({ userId, conversationId, requestId, sent, reply }) {
  const text = readableReply(reply);
  if (!userId || !requestId || !text) return false;
  return withSessionLock(userId, async () => {
    const current = (await getUserData(userId)) || {};
    // "New session" since this turn began: the old reply does not belong there.
    if (conversationId && current.sessionId && conversationId !== current.sessionId) return false;
    const chat = Array.isArray(current.chat) ? [...current.chat] : [];
    const asked = `u-${requestId}`;
    const answered = `a-${requestId}`;
    if (chat.some(message => message?.sourceMessageId === answered)) return false;
    let at = chat.findIndex(message => message?.sourceMessageId === asked);
    if (at < 0 && sent?.sourceMessageId === asked) at = chat.push(sent) - 1;
    if (at < 0) return false;
    delete chat[at].state;
    chat.splice(at + 1, 0, { role: 'ai', channel: 'web', text, sourceMessageId: answered, fromServer: true });
    await setUserData(userId, {
      ...current,
      chat,
      chatVersion: Number(current.chatVersion || 0) + 1,
      stateVersion: Number(current.stateVersion || 0) + 1,
      updatedAt: Date.now(),
    });
    return true;
  });
}
