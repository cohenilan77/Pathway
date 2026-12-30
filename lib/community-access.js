// Decides who may read or post in a community room (api/community-messages.js)
// and who is listed to whom (api/community-members.js).
import { getUserById, getUserData, isBlocked, ROLES } from './db.js';
import { hasPlan } from './plans.js';
import { communityGrade, directMessageRoomId, programName, slugify } from '../src/lib/communityGroups.js';
import { getStore } from './store.js';

const COMMUNITY_CATEGORIES = ['Undergraduate', 'Graduate', 'Postgraduate / Doctoral', 'Personal Development'];

function otherParticipant(roomId, userId) {
  const pair = roomId.slice('dm-'.length);
  const me = String(userId);
  let other = null;
  if (pair.startsWith(`${me}-`)) other = pair.slice(me.length + 1);
  else if (pair.endsWith(`-${me}`)) other = pair.slice(0, -(me.length + 1));
  return other && directMessageRoomId(me, other) === roomId ? other : null;
}

// The groups a candidate sees: confirmed schools, otherwise the school list (as
// src/components/candidate/Community.jsx builds them), plus any joined group.
// Each key carries the cohort, so different tracks and grades never match.
async function groupKeys(userId) {
  const data = await getUserData(userId);
  const { category, grade } = data?.profile || {};
  if (!COMMUNITY_CATEGORIES.includes(category)) return [];
  if (category === 'Undergraduate' && !communityGrade(grade)) return [];
  const cohort = category === 'Undergraduate' ? `${category}:${communityGrade(grade)}` : category;
  const chosen = Array.isArray(data.chosenSchools) ? data.chosenSchools : [];
  const listed = Array.isArray(data.programs) ? data.programs : [];
  const schools = (chosen.length ? chosen : listed).map((school) => slugify(programName(school)));
  const joined = (await getStore().smembers(`community:user:${userId}:groups`)) || [];
  return [...schools, ...joined].filter(Boolean).map((group) => `${cohort}|${group}`);
}

// Direct messages show initials only, never a full name.
export function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  // Already initials, in any alphabet.
  if (parts.length === 1 && [...parts[0]].length === 2 && parts[0] === parts[0].toUpperCase()) return parts[0];
  const last = parts.length > 1 ? parts[parts.length - 1][0].toUpperCase() : '';
  return `${parts[0][0].toUpperCase()}${last}`;
}

export async function hasMessages(store, roomId) {
  const [legacy, first] = await Promise.all([
    store.get(`messages:${roomId}`),
    store.lindex(`messages:list:${roomId}`, 0),
  ]);
  return !!first || (!!legacy && legacy !== '[]' && legacy.length !== 0);
}

// When this person last opened a direct chat.
export const dmSeenKey = (userId, roomId) => `community:dmseen:${userId}:${roomId}`;

// Whether the newest message in a direct chat is the other person's and unread.
export async function hasUnread(store, userId, roomId) {
  const [newest, legacy, seen] = await Promise.all([
    store.lindex(`messages:list:${roomId}`, -1),
    store.get(`messages:${roomId}`),
    store.get(dmSeenKey(userId, roomId)),
  ]);
  const read = value => { try { return typeof value === 'string' ? JSON.parse(value) : value; } catch { return null; } };
  const last = read(newest) || (read(legacy) || []).at?.(-1);
  return !!last && String(last.userId) !== String(userId) && (last.createdAt || 0) > Number(seen || 0);
}

// Returns a check for whether another candidate may be listed to this one: they
// share a group, are friends, or already have a direct chat (so it can still be
// opened). A block in either direction hides them.
export async function communityPeerFilter(userId) {
  const store = getStore();
  const mine = new Set(await groupKeys(userId));
  const friends = new Set(((await store.smembers(`friendship:friends:${userId}`)) || []).map(String));
  return async (otherId) => {
    const [blockedByMe, blockedByThem] = await Promise.all([isBlocked(userId, otherId), isBlocked(otherId, userId)]);
    if (blockedByMe || blockedByThem) return false;
    if (friends.has(String(otherId))) return true;
    if (mine.size && (await groupKeys(otherId)).some((key) => mine.has(key))) return true;
    return hasMessages(store, directMessageRoomId(userId, otherId));
  };
}

export async function canAccessCommunityRoom(user, groupId) {
  if (!user?.id || user.role !== ROLES.candidate) return false;
  if (!hasPlan(user, 'ai')) return false;
  const roomId = String(groupId || '');
  if (!roomId) return false;

  const data = await getUserData(user.id);
  const profile = data?.profile || {};
  if (!COMMUNITY_CATEGORIES.includes(profile.category)) return false;
  if (profile.category === 'Undergraduate' && !communityGrade(profile.grade)) return false;

  if (roomId.startsWith('dm-')) {
    const otherId = otherParticipant(roomId, user.id);
    if (!otherId || otherId === String(user.id)) return false;
    const other = await getUserById(otherId);
    if (!other) return false;
    const [blockedByMe, blockedByThem] = await Promise.all([
      isBlocked(user.id, otherId),
      isBlocked(otherId, user.id),
    ]);
    if (blockedByMe || blockedByThem) return false;
    // Partners only (both pressed Connect). A chat that already has messages
    // stays open.
    const store = getStore();
    return !!(await store.sismember(`friendship:friends:${user.id}`, otherId)) || hasMessages(store, roomId);
  }

  // School rooms: the candidate must have that school in their saved list.
  const schools = [data?.chosenSchools, data?.programs].filter(Array.isArray).flat();
  return schools.some((school) => slugify(programName(school)) === roomId);
}
