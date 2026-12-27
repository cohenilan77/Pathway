// Decides who may read or post in a community room (api/community-messages.js).
import { getUserById, getUserData, isBlocked, ROLES } from './db.js';
import { hasPlan } from './plans.js';
import { directMessageRoomId, programName, slugify } from '../src/lib/communityGroups.js';

const COMMUNITY_CATEGORIES = ['Undergraduate', 'Graduate', 'Postgraduate / Doctoral', 'Personal Development'];
const COMMUNITY_GRADES = ['11th', '12th'];

function otherParticipant(roomId, userId) {
  const pair = roomId.slice('dm-'.length);
  const me = String(userId);
  let other = null;
  if (pair.startsWith(`${me}-`)) other = pair.slice(me.length + 1);
  else if (pair.endsWith(`-${me}`)) other = pair.slice(0, -(me.length + 1));
  return other && directMessageRoomId(me, other) === roomId ? other : null;
}

export async function canAccessCommunityRoom(user, groupId) {
  if (!user?.id || user.role !== ROLES.candidate) return false;
  if (!hasPlan(user, 'ai')) return false;
  const roomId = String(groupId || '');
  if (!roomId) return false;

  const data = await getUserData(user.id);
  const profile = data?.profile || {};
  if (!COMMUNITY_CATEGORIES.includes(profile.category)) return false;
  if (profile.category === 'Undergraduate' && !COMMUNITY_GRADES.includes(profile.grade)) return false;

  if (roomId.startsWith('dm-')) {
    const otherId = otherParticipant(roomId, user.id);
    if (!otherId || otherId === String(user.id)) return false;
    const other = await getUserById(otherId);
    if (!other) return false;
    const [blockedByMe, blockedByThem] = await Promise.all([
      isBlocked(user.id, otherId),
      isBlocked(otherId, user.id),
    ]);
    return !blockedByMe && !blockedByThem;
  }

  // School rooms: the candidate must have that school in their saved list.
  const schools = [data?.chosenSchools, data?.programs].filter(Array.isArray).flat();
  return schools.some((school) => slugify(programName(school)) === roomId);
}
