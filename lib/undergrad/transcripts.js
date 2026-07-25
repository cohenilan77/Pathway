// Undergrad Rail v2 — raw transcript ARCHIVE.
//
// Separate key from live session state (user:{id}:transcripts) so it can grow
// without bloating the state object the Run agent reads every turn. A Redis
// list, newest-first, capped at MAX_ARCHIVED sessions per student.
//
// Messages are normalized to { role: 'student' | 'coach', text } at archive
// time so consultant tooling renders them without knowing the wire format the
// live buffer uses ('user' / 'assistant' / content).
import { getStore } from '../store.js';
import { getTranscript } from './transcript.js';

const MAX_ARCHIVED = 200;   // keep last 200 sessions per student
const key = userId => `user:${userId}:transcripts`;

// Live-buffer turns are { role: 'user'|'assistant', content }. Normalize for
// the archive + consultant UI.
export function normalizeMessages(messages = []) {
  return messages.map(m => ({
    role: m.role === 'assistant' ? 'coach' : 'student',
    text: m.text ?? m.content ?? '',
  }));
}

export async function archiveTranscript(userId, record, store = getStore()) {
  await store.lpush(key(userId), JSON.stringify(record));
  await store.ltrim(key(userId), 0, MAX_ARCHIVED - 1);   // cap growth
}

/** All archived sessions for one student, newest first. */
export async function getTranscripts(userId, store = getStore(), { limit = 50 } = {}) {
  const raw = (await store.lrange(key(userId), 0, limit - 1)) || [];
  // The file store's lrange ignores the range args, so slice defensively.
  return raw.slice(0, limit).map(r => (typeof r === 'string' ? JSON.parse(r) : r));
}

/** One specific archived session by its endedAt timestamp. */
export async function getTranscriptAt(userId, endedAt, store = getStore()) {
  const all = await getTranscripts(userId, store, { limit: MAX_ARCHIVED });
  return all.find(t => t.endedAt === endedAt) || null;
}

/** Peek at an IN-PROGRESS session (still in the live buffer, not yet archived). */
export async function peekLiveTranscript(userId, store = getStore()) {
  const messages = await getTranscript(userId, store);   // [{role, content}]
  return messages?.length ? { live: true, messages: normalizeMessages(messages) } : null;
}
