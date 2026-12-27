// What a person typed, kept in the browser until the server confirms it: one
// record per account, one entry per field and per school.
import { diffSession, mergeChat, mergeSession, same } from '../../lib/session-merge.js';
import { asTyped, split, valueAt } from '../../lib/draft-versions.js';

const TYPED = ['chat', 'essays', 'essayText', 'essaySchool', 'essayQuestion', 'essayReviews', 'narrative', 'narrativeText', 'narrativeTextUpdatedAt',
  'planner', 'profile', 'reminders', 'documents', 'chosenSchools', 'cvText', 'cvFile', 'interviews', 'completedTasks'];
const MAPS = ['essays', 'essayReviews', 'planner', 'profile', 'interviews'];

export function unsavedStore(userId, storage = globalThis.localStorage) {
  const name = `pathway_unsaved_${userId}`;
  return {
    read() {
      try { return JSON.parse(storage.getItem(name)) || null; } catch { return null; }
    },
    write(record) {
      try {
        if (record && Object.keys(record.items || {}).length) storage.setItem(name, JSON.stringify(record));
        else storage.removeItem(name);
      } catch (error) {
        console.error('[session] could not keep the unsaved text on this device:', error?.message);
      }
    },
  };
}

// Changed fields by key; of the chat, only the messages the server does not have.
function typedChanges(base, fields) {
  const found = {};
  for (const [field, value] of Object.entries(diffSession(base, fields))) {
    if (!TYPED.includes(field)) continue;
    if (field === 'chat') {
      const added = mergeChat(base.chat || [], value || []).slice((base.chat || []).length);
      if (added.length) found.chat = added;
    } else if (MAPS.includes(field) && value && typeof value === 'object') {
      for (const [sub, entry] of Object.entries(value)) found[`${field}.${sub}`] = entry;
    } else found[field] = value;
  }
  return found;
}

// Adds what is waiting to the record. `tab` removes its own entries once what
// they held was taken back.
export function keepTyped(record, { base, fields, tab, versions = {}, now = Date.now() }) {
  const items = { ...(record?.items || {}) };
  const changed = typedChanges(base, fields);
  for (const [key, item] of Object.entries(items)) if (item.by === tab && !(key in changed)) delete items[key];
  for (const [key, value] of Object.entries(changed)) {
    if (items[key] && same(items[key].value, value)) continue;
    items[key] = { value, at: now, by: tab, base: versions[key] || 0 };
  }
  return { sessionId: base.sessionId || fields.sessionId, items };
}

// Drops what the server has now confirmed, word for word.
export function dropConfirmed(record, sent) {
  if (!record) return record;
  const items = { ...record.items };
  for (const [key, item] of Object.entries(items)) {
    const [field, sub] = split(key);
    if (!(field in sent)) continue;
    if (key === 'chat') {
      const held = new Set((sent.chat || []).map((message) => JSON.stringify(message)));
      const left = item.value.filter((message) => !held.has(JSON.stringify(message)));
      if (left.length) items.chat = { ...item, value: left };
      else delete items.chat;
      continue;
    }
    if (MAPS.includes(field) && sub !== undefined && !(sub in (sent[field] || {}))) continue;
    if (same(item.value, valueAt(sent, key))) delete items[key];
  }
  return { ...record, items };
}

// The loaded session with anything still waiting on this device put back.
export function withUnsaved(data, store) {
  const record = store.read();
  if (!record) return { data, restored: null };
  if (record.sessionId && data?.sessionId && record.sessionId !== data.sessionId) {
    store.write(null);
    return { data, restored: null };
  }
  const held = asTyped(data || {});
  const items = {};
  let next = { ...(data || {}) };
  for (const [key, item] of Object.entries(record.items || {})) {
    if (key === 'chat') {
      const chat = mergeChat(next.chat || [], item.value);
      if (chat.length === (next.chat || []).length) continue;
      next.chat = chat;
    } else {
      if (same(item.value, valueAt(held, key))) continue;
      const [field, sub] = split(key);
      next = mergeSession(next, { [field]: sub === undefined ? item.value : { [sub]: item.value } });
    }
    items[key] = item;
  }
  const restored = { ...record, items };
  store.write(restored);
  return { data: next, restored: Object.keys(items).length ? restored : null };
}
