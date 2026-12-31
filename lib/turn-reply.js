// The reply to a turn is kept with the session even when no page is listening,
// so it is still there after a reload. Messages are named by the browser's
// request id, so a reply is never stored or shown twice.
import { getUserData, setUserData } from './db.js';
import { withSessionLock } from './session-lock.js';
import { mergeChat } from './session-merge.js';
import { cleanSessionData } from './safe-text.js';

const BLOCK = /<([A-Z_]+)>[\s\S]*?(<\/\1>|$)/g;

// Only what a person would read: no data blocks, no screen that does not exist.
export const readableReply = (text) => String(text || '')
  .replace(BLOCK, '')
  .replace(/<\/?[A-Z_]+>/g, '')
  .replace(/[^.!?\n]*\bAnalysis tab\b[^.!?\n]*[.!?]?/g, '')
  .trim();

export async function saveTurnReply({ userId, conversationId, requestId, sent, reply, before = [], patch = null }) {
  const text = readableReply(reply);
  if (!userId || !requestId || !text) return false;
  return withSessionLock(userId, async () => {
    const current = (await getUserData(userId)) || {};
    // "New session" since this turn began: the old reply does not belong there.
    if (conversationId && current.sessionId && conversationId !== current.sessionId) return false;
    // On a first message the page may not have saved what was said before it.
    const chat = current.chat?.length ? [...current.chat] : mergeChat([], before);
    const asked = `u-${requestId}`;
    const answered = `a-${requestId}`;
    if (chat.some(message => message?.sourceMessageId === answered)) return false;
    let at = chat.findIndex(message => message?.sourceMessageId === asked);
    if (at < 0 && sent?.sourceMessageId === asked) at = chat.push(sent) - 1;
    if (at < 0) return false;
    delete chat[at].state;
    chat.splice(at + 1, 0, { role: 'ai', channel: 'web', text, sourceMessageId: answered, fromServer: true });
    await setUserData(userId, cleanSessionData({
      ...current,
      // What the turn worked out is kept with it, so a reload finds the list too.
      ...(patch || {}),
      ...(patch?.profile ? { profile: { ...(current.profile || {}), ...patch.profile } } : {}),
      // One school's interview leaves the others as they are.
      ...(patch?.interviews ? { interviews: { ...(current.interviews || {}), ...patch.interviews } } : {}),
      chat,
      chatVersion: Number(current.chatVersion || 0) + 1,
      stateVersion: Number(current.stateVersion || 0) + 1,
      updatedAt: Date.now(),
    }));
    return true;
  });
}
