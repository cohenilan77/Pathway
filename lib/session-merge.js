// Shared by the browser and /api/session so that a save carries only what
// changed, and the server folds it into what it already holds.

// Maps saved key by key: one school's essay never replaces another's.
const KEYED = ['profile', 'essays', 'interviews', 'planner'];

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

const isEmpty = (value) => value === undefined || value === null || value === ''
  || (Array.isArray(value) && !value.length) || (isObject(value) && !Object.keys(value).length);

// JSON with sorted keys, so key order alone is never a change.
const stable = (value) => JSON.stringify(value, (_key, item) => (isObject(item)
  ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]))
  : item));

export const same = (a, b) => (isEmpty(a) && isEmpty(b)) || stable(a) === stable(b);

// The fields of `state` that differ from `base`. For keyed maps only the changed
// keys are returned (null for a removed one), for documents only changed ones.
export function diffSession(base = {}, state = {}) {
  const changes = {};
  for (const [field, value] of Object.entries(state)) {
    const before = base[field];
    if (field === 'staffEdits' || same(before, value)) continue;
    if (KEYED.includes(field) && isObject(before) && isObject(value)) {
      const keys = new Set([...Object.keys(before), ...Object.keys(value)]);
      const changed = [...keys].filter((key) => !same(before[key], value[key]));
      if (changed.length) changes[field] = Object.fromEntries(changed.map((key) => [key, value[key] ?? null]));
    } else if (field === 'documents' && Array.isArray(before) && Array.isArray(value)) {
      const stored = new Map(before.map((doc) => [doc?.id, stable(doc)]));
      const changed = value.filter((doc) => stored.get(doc?.id) !== stable(doc));
      if (changed.length) changes[field] = changed;
    } else {
      changes[field] = value ?? null;
    }
  }
  return changes;
}

function mergeDocuments(current, incoming) {
  const byId = new Map(incoming.map((doc) => [doc?.id, doc]));
  const kept = current.map((doc) => {
    const next = byId.get(doc?.id);
    byId.delete(doc?.id);
    return next && Number(next.updatedAt || 0) >= Number(doc.updatedAt || 0) ? next : doc;
  });
  return [...byId.values(), ...kept];
}

export function mergeSession(current = {}, changes = {}) {
  const merged = { ...current, ...changes };
  for (const field of KEYED) {
    if (!isObject(changes[field])) continue;
    const next = { ...(current[field] || {}), ...changes[field] };
    // A removed school is dropped; a cleared profile field stays, as null.
    if (field !== 'profile') {
      for (const [key, value] of Object.entries(changes[field])) if (value === null) delete next[key];
    }
    merged[field] = next;
  }
  if (Array.isArray(changes.documents) && Array.isArray(current.documents)) {
    merged.documents = mergeDocuments(current.documents, changes.documents);
  }
  return merged;
}

const messageKey = (message) => message?.sourceMessageId
  || [message?.role, message?.channel, message?.timestamp, message?.text].join('|');

// Keeps every stored message and adds the incoming ones not already there.
// Repeats are counted, so saying "yes" twice keeps both.
export function mergeChat(stored = [], incoming = []) {
  const counts = new Map();
  for (const message of stored) counts.set(messageKey(message), (counts.get(messageKey(message)) || 0) + 1);
  const added = incoming.filter((message) => {
    const left = counts.get(messageKey(message)) || 0;
    if (left) counts.set(messageKey(message), left - 1);
    return !left;
  });
  return [...stored, ...added];
}
