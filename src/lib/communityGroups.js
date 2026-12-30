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

// "11th", "Grade 11" and "11" are the same grade. Community is for the last two.
export function communityGrade(grade) {
  const year = String(grade ?? '').match(/\b(11|12)(?:th)?\b/i)?.[1];
  return year ? `${year}th` : null;
}
