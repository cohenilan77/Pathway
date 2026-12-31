// "New session" starts from zero. Besides the saved session itself, a
// candidate's work is kept under these keys and in file storage.
// Kept on purpose: the login, plan, registration details, use and free-trial
// counts, plan requests, bookings, strategist tasks, Community, Live Chat, and
// messages that came through another app.
import { del, list } from '@vercel/blob';
import { getStore } from './store.js';
import { getUserData } from './db.js';
import { withSessionLock } from './session-lock.js';
import { clearGreetingCache } from './greeting-generator.js';
import { withoutJourneyFacts } from './agents/tools/update.js';

const WORK_KEYS = id => [
  `docs:${id}`, `scholarships:${id}`, `calendar:${id}:events`,
  `user:${id}:undergrad`, `user:${id}:transcripts`, `undergrad:transcript:${id}`,
  `weeklycheckins:${id}`, `monthlyreviews:${id}`, `candidate:clock:${id}`, `candidate:nagger-plan:${id}`,
  `candidate:activity:${id}`, `places-searched:${id}`,
];

export async function clearStoredWork(userId) {
  const store = getStore();
  await Promise.all(WORK_KEYS(userId).map(key => store.del(key)));
  await clearGreetingCache(userId);
  // Profile facts are also copied to the account record.
  const user = await store.get(`user:${userId}`);
  if (user) await store.set(`user:${userId}`, withoutJourneyFacts(user));
}

// Messages from another app are stored only in the session's chat, so they are
// put aside before it goes. Repeating this adds nothing twice.
export async function keepOtherAppMessages(userId, chat) {
  const theirs = (Array.isArray(chat) ? chat : []).filter(message => ['whatsapp', 'telegram', 'system'].includes(message?.channel));
  if (!theirs.length) return;
  const key = `other-app-messages:${userId}`;
  const kept = (await getStore().get(key)) || [];
  const seen = new Set(kept.map(message => JSON.stringify(message)));
  await getStore().set(key, [...kept, ...theirs.filter(message => !seen.has(JSON.stringify(message)))]);
}

// A reply still being written when "New session" was pressed may store notes
// after the clear. They go too, unless the new session has already begun.
export async function dropLateWork(userId, conversationId) {
  if (!userId || !conversationId) return;
  const replaced = data => data?.startedAt && data.sessionId !== conversationId;
  if (!replaced(await getUserData(userId))) return;
  await withSessionLock(userId, async () => {
    const data = await getUserData(userId);
    if (replaced(data) && !data.cvText && !Object.keys(data.profile || {}).length) await clearStoredWork(userId);
  });
}

export const storage = { list, del, on: () => !!process.env.BLOB_READ_WRITE_TOKEN };

const uploadedAt = pathname => Number(/^candidate-uploads\/(?:[^/]+\/)?(\d{13})-/.exec(pathname)?.[1]) || 0;
// Uploads from before each candidate had a folder are named only in their own session.
const isOldUpload = pathname => typeof pathname === 'string' && /^candidate-uploads\/\d{13}-[^/]+$/.test(pathname);

// Deletes what this candidate uploaded up to `before`. False when it has to be tried again.
export async function deleteUploads(userId, before, oldFile = '') {
  if (!storage.on()) return true;
  try {
    const found = isOldUpload(oldFile) ? [oldFile] : [];
    let cursor;
    do {
      const page = await storage.list({ prefix: `candidate-uploads/${userId}/`, cursor });
      found.push(...page.blobs.filter(file => uploadedAt(file.pathname) <= before).map(file => file.url));
      cursor = page.hasMore ? page.cursor : null;
    } while (cursor);
    if (found.length) await storage.del(found);
    return true;
  } catch (error) {
    console.error('[new-session] files were not deleted yet:', error?.message);
    return false;
  }
}
