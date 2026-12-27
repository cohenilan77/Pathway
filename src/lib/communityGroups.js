// Community room ids. Shared by the browser and api/community-messages.js so
// both sides always agree on which rooms a candidate belongs to.
export function slugify(value) {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function programName(item) {
  if (typeof item === 'string') return item;
  return item?.name || item?.program || item?.school || String(item);
}

export function directMessageRoomId(userIdA, userIdB) {
  return `dm-${[String(userIdA), String(userIdB)].sort().join('-')}`;
}
