// Shared by the browser and /api/session so that a save carries only what
// changed, and the server folds it into what it already holds.

// Maps saved key by key: one school's essay never replaces another's.
const KEYED = ['profile', 'essays', 'essayReviews', 'interviews', 'planner'];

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
    } else if (field === 'reminders' && Array.isArray(value)) {
      const patch = diffReminders(reminderList(before), value);
      if (patch.upsert.length || patch.remove.length) changes[field] = patch;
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

// Two tabs on one school's review: the newer review wins, and on the same one
// each note keeps whichever was decided last.
function mergeReview(current, incoming) {
  if (!current) return incoming;
  const age = Number(incoming.reviewedAt || 0) - Number(current.reviewedAt || 0);
  if (age) return age > 0 ? incoming : current;
  const done = { ...(current.done || {}) };
  for (const [index, entry] of Object.entries(incoming.done || {})) {
    if (!done[index] || Number(entry?.when || 0) >= Number(done[index].when || 0)) done[index] = entry;
  }
  return { ...incoming, done };
}

// Reminders travel as what changed and what was removed, by id.
const REMINDER_LIMIT = 50;
function diffReminders(before, after) {
  const stored = new Map(before.map((item) => [item?.id, stable(item)]));
  const kept = new Set(after.map((item) => item?.id));
  return {
    upsert: after.filter((item) => stored.get(item?.id) !== stable(item)),
    remove: before.map((item) => item?.id).filter((id) => !kept.has(id)),
  };
}
// The reminders in a stored value. A copy saved by another version may hold the
// changes ({ upsert, remove }) where the list belongs.
export function reminderList(value) {
  if (Array.isArray(value)) return value;
  if (!Array.isArray(value?.upsert)) return [];
  const gone = new Set(Array.isArray(value.remove) ? value.remove : []);
  return value.upsert.filter((item) => !gone.has(item?.id));
}

// A school's date has one reminder: the newest of those for it.
function onePerDate(list, saved) {
  const newest = new Map();
  for (const item of saved) {
    if (!String(item?.ref || '').startsWith('date:')) continue;
    newest.set(item.ref, item.id);
  }
  return list.filter((item) => !newest.has(item?.ref) || item.id === newest.get(item.ref));
}

function mergeReminders(current, { upsert, remove }) {
  const gone = new Set(Array.isArray(remove) ? remove : []);
  const incoming = Array.isArray(upsert) ? upsert : [];
  const next = new Map(incoming.map((item) => [item?.id, item]));
  const kept = reminderList(current).filter((item) => !gone.has(item?.id)).map((item) => {
    const change = next.get(item?.id);
    next.delete(item?.id);
    return change || item;
  });
  return onePerDate([...kept, ...next.values()], incoming).slice(-REMINDER_LIMIT);
}

export function mergeSession(current = {}, changes = {}) {
  const merged = { ...current, ...changes };
  for (const field of KEYED) {
    if (!isObject(changes[field])) continue;
    const next = { ...(isObject(current[field]) ? current[field] : {}), ...changes[field] };
    // A removed school is dropped; a cleared profile field stays, as null.
    if (field !== 'profile') {
      for (const [key, value] of Object.entries(changes[field])) if (value === null) delete next[key];
    }
    if (field === 'essayReviews') {
      for (const [school, review] of Object.entries(changes[field])) if (review) next[school] = mergeReview(current[field]?.[school], review);
    }
    merged[field] = next;
  }
  if (isObject(changes.reminders)) merged.reminders = mergeReminders(current.reminders, changes.reminders);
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
  // A reply the server kept is replaced by the page's own copy of it.
  const own = new Map(incoming.filter((message) => message?.sourceMessageId).map((message) => [message.sourceMessageId, message]));
  const kept = stored.map((message) => (message?.fromServer && own.get(message.sourceMessageId)) || message);
  const counts = new Map();
  for (const message of stored) counts.set(messageKey(message), (counts.get(messageKey(message)) || 0) + 1);
  const added = incoming.filter((message) => {
    const left = counts.get(messageKey(message)) || 0;
    if (left) counts.set(messageKey(message), left - 1);
    return !left;
  });
  return [...kept, ...added];
}
