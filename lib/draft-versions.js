// What a person types is versioned field by field (and school by school), so a
// late or older copy never takes the place of a newer one. When two copies of
// a long text were both changed, both are kept for the student to choose from.
import { same } from './session-merge.js';

// Saved key by key.
export const DRAFT_MAPS = ['essays', 'planner', 'profile'];
const PLAIN = ['narrativeText', 'cvText', 'chosenSchools'];

const isText = (key) => key.startsWith('essays.') || key === 'narrativeText' || key === 'cvText' || key === 'essayText';

export const split = (key) => {
  const dot = key.indexOf('.');
  return dot < 0 ? [key] : [key.slice(0, dot), key.slice(dot + 1)];
};
export const valueAt = (data, key) => {
  const [field, sub] = split(key);
  return sub === undefined ? data?.[field] : data?.[field]?.[sub];
};
function put(data, key, value) {
  const [field, sub] = split(key);
  if (sub === undefined) data[field] = value;
  else {
    const map = { ...(data[field] || {}) };
    if (value === undefined) delete map[sub];
    else map[sub] = value;
    data[field] = map;
  }
}

export function draftKeys(changes = {}) {
  const keys = [];
  for (const [field, value] of Object.entries(changes)) {
    if (DRAFT_MAPS.includes(field) && value && typeof value === 'object') keys.push(...Object.keys(value).map((sub) => `${field}.${sub}`));
    // With a school open the editor's text is a copy of that school's draft.
    else if (PLAIN.includes(field) || (field === 'essayText' && !changes.essaySchool && !changes.essays)) keys.push(field);
  }
  return keys;
}

// The stored value in the words it was typed in, where it holds a translation.
export function asTyped(data = {}) {
  const next = { ...data };
  for (const [key, { from, to }] of Object.entries(data.translationOriginals || {})) {
    const [field, school, part] = key.split(/^essays\./).length > 1
      ? ['essays', key.slice(7, key.lastIndexOf('.')), key.slice(key.lastIndexOf('.') + 1)]
      : [key];
    if (school === undefined) {
      if (next[field] === to) next[field] = from;
    } else if (next[field]?.[school]?.[part] === to) {
      next[field] = { ...next[field], [school]: { ...next[field][school], [part]: from } };
    }
  }
  return next;
}

// `current` is what is stored, `changes` what this save typed, `next` the
// merged result. `drafts` says, per key, when it was typed, by which tab and
// which version that tab had seen.
export function applyDrafts({ current, changes, next, drafts = {}, resolved = [], now = Date.now() }) {
  const typed = asTyped(current);
  const versions = { ...(current.draftVersions || {}) };
  const times = { ...(current.draftAt || {}) };
  const writers = { ...(current.draftBy || {}) };
  const conflicts = { ...(current.draftConflicts || {}) };
  let conflicted = false;
  for (const { key, id } of resolved) if (conflicts[key]?.id === id) delete conflicts[key];

  for (const key of draftKeys(changes)) {
    const incoming = valueAt(changes, key) ?? undefined;
    const held = valueAt(current, key);
    if (same(incoming, held) || same(incoming, valueAt(typed, key))) continue;
    const meta = drafts[key] || {};
    const at = Math.min(Number(meta.at) || now, now);
    const unseen = meta.base !== undefined && (versions[key] || 0) > meta.base && writers[key] !== meta.by;
    const older = unseen && at < (times[key] || 0);
    if (unseen && isText(key) && !(key === 'essayText' && next.essaySchool)) {
      const other = older ? incoming : valueAt(typed, key);
      if (other !== undefined) conflicts[key] = { id: `${key}:${now}`, value: other, at: older ? at : times[key] };
      conflicted = true;
    }
    if (older) {
      put(next, key, held);
      // The editor's own copy follows the draft that stayed.
      if (key.startsWith('essays.') && key.slice(7) === next.essaySchool) {
        next.essayText = held?.text || '';
        next.essayQuestion = held?.question || '';
      }
      continue;
    }
    versions[key] = (versions[key] || 0) + 1;
    times[key] = at;
    writers[key] = meta.by || null;
  }
  Object.assign(next, { draftVersions: versions, draftAt: times, draftBy: writers, draftConflicts: conflicts });
  return conflicted;
}
