import { randomUUID } from 'node:crypto';
import { getStore } from './store.js';

// One save at a time per person: a save reads, merges and writes, and two that
// overlap would each write over the other. The hold expires on its own, so a
// save that dies part way cannot stop later ones.
export async function withSessionLock(userId, work, { waitMs = 4000, holdSeconds = 10 } = {}) {
  const store = getStore();
  const key = `lock:userdata:${userId}`;
  const token = randomUUID();
  const giveUpAt = Date.now() + waitMs;
  while (!(await store.set(key, token, { nx: true, ex: holdSeconds }))) {
    if (Date.now() >= giveUpAt) throw new Error('Another save is still in progress.');
    await new Promise((resolve) => setTimeout(resolve, 20 + Math.random() * 60));
  }
  try {
    return await work();
  } finally {
    // Only our own hold is removed; a failure here leaves it to expire.
    try {
      if (await store.get(key) === token) await store.del(key);
    } catch (error) {
      console.error('[session] Could not release the save hold:', error?.message);
    }
  }
}
