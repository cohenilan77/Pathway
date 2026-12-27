import { createHash } from 'crypto';
import { getUserIdByToken, getUserData, setUserData, getUserById, publicUser, touchActivity } from '../lib/db.js';
import { toEnglish } from '../lib/translate.js';
import { keepStaffEdits } from '../lib/staff-edits.js';
import { mergeSession, mergeChat } from '../lib/session-merge.js';
import { keepsWork, rememberFreeTrial } from '../lib/plans.js';
import { withSessionLock } from '../lib/session-lock.js';
import { normalizeProgramList } from '../lib/program-normalizer.js';
import { getCandidateClock } from '../lib/candidate-clock.js';
import { getUserAssignments } from '../lib/assignments.js';
import { openPlanRequest } from '../lib/plan-requests.js';
import { isUndergradProfile, scoresAreStale, recomputeUndergradScores } from '../lib/undergrad/recompute-scores.js';
import { traced } from '../lib/ai-call.js';

// PRODUCTION HOTFIX (see commit message): self-heals any Undergraduate
// candidate who was already stuck with stale/empty scores before the
// api/advisor.js and api/agents/orchestrate.js fixes shipped — those only
// cover new turns going forward. A profile with real facts (grade known) but
// no real score gets recomputed and persisted once, here, on the next
// load, with no migration script needed.
async function backfillUndergradScoresIfStale(userId, data) {
  if (!data || !isUndergradProfile(data.profile) || !data.profile?.grade) return data;
  if (!scoresAreStale(data.scores)) return data;
  const kpi = recomputeUndergradScores(data.profile, data.chosenSchools || []);
  const next = { ...data, ...kpi };
  await setUserData(userId, next).catch(() => {});
  return next;
}

function getToken(req) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer (.+)$/);
  return match ? match[1] : null;
}

const fingerprint = (text) => createHash('sha256').update(text).digest('hex').slice(0, 32);

// Non-chat candidate text fields are stored in English. Chat messages are
// exempt: they stay in the candidate's language (see App.jsx chat schema).
//
// The browser re-sends every field on every save, so a field is only translated
// when its text changed. `translationSources` remembers which original each
// stored translation came from.
async function translateNonChatFields(data, stored, userId) {
  const next = { ...data };
  const conversationId = next.sessionId || 'legacy_session';
  const previousSources = stored.translationSources || {};
  const translationSources = {};

  const translate = async (key, text, storedText) => {
    if (!text || typeof text !== 'string') return text;
    if (text === storedText) {
      if (previousSources[key]) translationSources[key] = previousSources[key];
      return text;
    }
    const source = fingerprint(text);
    if (storedText && previousSources[key] === source) {
      translationSources[key] = source;
      return storedText;
    }
    const english = await toEnglish(text, userId, conversationId);
    if (english !== text) translationSources[key] = source;
    return english;
  };

  for (const field of ['cvText', 'essayText', 'essayQuestion']) {
    if (next[field]) next[field] = await translate(field, next[field], stored[field]);
  }

  if (next.essays) {
    next.essays = Object.fromEntries(await Promise.all(Object.entries(next.essays).map(async ([school, entry]) => [school, entry && {
      ...entry,
      question: await translate(`essays.${school}.question`, entry?.question, stored.essays?.[school]?.question),
      text: await translate(`essays.${school}.text`, entry?.text, stored.essays?.[school]?.text),
    }])));
  }

  next.translationSources = translationSources;
  return next;
}

// Stored translations of fields this save did not touch are still valid.
function mergeTranslationSources(stored, changes, added) {
  const touched = (key) => {
    const [field, school] = key.split('.');
    return field === 'essays' ? changes.essays && school in changes.essays : field in changes;
  };
  const kept = Object.entries(stored || {}).filter(([key]) => !touched(key));
  return { ...Object.fromEntries(kept), ...(added || {}) };
}

// A "New session" elsewhere replaced the one this tab is working on.
const isReplaced = (stored, sessionId) => !!stored.sessionId && !!sessionId && stored.sessionId !== sessionId;

// A web tab cannot erase WhatsApp/system turns that arrived after it loaded.
function keepRemoteChat(chat, stored) {
  const signature = (message) => message?.sourceMessageId
    || [message?.role, message?.channel, message?.timestamp, message?.text].join('|');
  const incoming = new Set(chat.map(signature));
  const remoteOnly = (Array.isArray(stored) ? stored : [])
    .filter((message) => ['whatsapp', 'system'].includes(message?.channel))
    .filter((message) => !incoming.has(signature(message)));
  return [...chat, ...remoteOnly];
}

const WORK = ['profile', 'scores', 'strengths', 'weaknesses', 'tasks', 'completedTasks', 'programs', 'chosenSchools', 'cvText', 'cvFile', 'essays', 'essayReviews', 'documents', 'insights', 'interviews', 'planner', 'reminders', 'scholarships'];
const empty = (value) => !value || (typeof value === 'object' && !Object.keys(value).length);

function keptWork(current, next, reset) {
  if (reset) return { ...current, sessionId: next.sessionId, chat: next.chat || [], ...('staffEdits' in next ? { staffEdits: next.staffEdits } : {}) };
  return { ...next, ...Object.fromEntries(WORK.filter((field) => empty(next[field]) && !empty(current[field])).map((field) => [field, current[field]])) };
}

// Never roll this file or lib/session-merge.js back alone: open tabs send only what changed.
// `partial` saves carry only what the tab changed. A tab opened before that
// sends the whole session and no `partial` flag.
async function saveSession(user, userId, body) {
  const { partial, reset, staffEdits, sessionId } = body;
  const data = body.data || {};
  const stored = (await getUserData(userId)) || {};
  if (partial && !reset && isReplaced(stored, sessionId)) return { ok: true, stale: true };

  const translated = await translateNonChatFields(partial ? { ...data, sessionId } : data, stored, userId);
  if (translated.programs) translated.programs = normalizeProgramList(translated.programs);

  // Translating takes long enough for another save to land, so the rest reads
  // again, and takes turns with other saves.
  return withSessionLock(userId, () => writeSession(user, userId, body, translated));
}

async function writeSession(user, userId, body, translated) {
  const { partial, reset, staffEdits, sessionId } = body;
  const data = body.data || {};
  const current = (await getUserData(userId)) || {};
  if (partial && !reset && isReplaced(current, sessionId)) return { ok: true, stale: true };

  const merging = partial && !reset;
  let next = translated;
  if (merging) {
    next = mergeSession(current, translated);
    next.translationSources = mergeTranslationSources(current.translationSources, data, translated.translationSources);
  }
  const olderChat = Number(body.chatVersion || 0) < Number(current.chatVersion || 0);
  const writesChat = !merging || 'chat' in data;
  if (writesChat) {
    let chat = Array.isArray(translated.chat) ? translated.chat : [];
    if (merging && olderChat) chat = mergeChat(current.chat || [], chat);
    next = { ...next, chat: keepRemoteChat(chat, current.chat) };
  }
  // Changes a consultant made after this tab loaded win over its older copy,
  // and are sent back so the tab can show them.
  if (partial) next = { ...next, staffEdits, sessionId: sessionId || next.sessionId };
  // "New session" on a used free account clears the chat and nothing else, and
  // a whole-session save cannot empty the work either.
  if (!merging && keepsWork(user, current)) next = keptWork(current, next, reset);
  const { data: merged, staffUpdates } = keepStaffEdits(next, current);
  merged.stateVersion = Number(current.stateVersion || 0) + 1;
  merged.chatVersion = Number(current.chatVersion || 0) + (writesChat ? 1 : 0);
  await rememberFreeTrial(user, current, merged);
  await setUserData(userId, merged);
  await touchActivity(userId);

  const behind = merging && (Number(body.stateVersion || 0) < Number(current.stateVersion || 0) || (writesChat && olderChat));
  // Essays stored in other words than sent (translated): the tab keeps the
  // writer's words, and needs to know what the server's copy of them says.
  const translatedEssays = Object.fromEntries(Object.entries(data.essays || {})
    .filter(([school, entry]) => entry?.text && merged.essays?.[school]?.text !== entry.text)
    .map(([school]) => [school, merged.essays?.[school]?.text || '']));
  return {
    ok: true,
    ...(Object.keys(translatedEssays).length ? { translated: translatedEssays } : {}),
    stateVersion: merged.stateVersion,
    chatVersion: merged.chatVersion,
    ...(behind ? { latest: merged } : {}),
    ...(staffUpdates ? { staffUpdates, staffEdits: merged.staffEdits } : {}),
  };
}

async function handler(req, res) {
  try {
    await handleSession(req, res);
  } catch (error) {
    // Storage is unreachable: the login is still good, so this must not look like 401.
    console.error('[session] Could not reach saved work:', error?.message);
    res.status(503).json({ error: 'Your saved work could not be reached. Please try again.' });
  }
}

async function handleSession(req, res) {
  const token = getToken(req);
  const userId = await getUserIdByToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }

  if (req.method === 'GET') {
    const user = await getUserById(userId);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'This account has been suspended.' });
      return;
    }
    let data = await getUserData(userId);
    if (data?.programs) data.programs = normalizeProgramList(data.programs);
    data = await backfillUndergradScoresIfStale(userId, data);

    // Load journey information
    const clock = await getCandidateClock(userId);
    let journey = null;
    let assignments = [];

    if (clock) {
      assignments = await getUserAssignments(userId);
      journey = {
        type: clock.journeyType,
        stage: clock.stage,
        stageNumber: clock.stageNumber,
        currentStageStartedAt: clock.currentStageStartedAt,
        daysInStage: Math.floor((Date.now() - clock.currentStageStartedAt) / (24 * 60 * 60 * 1000)),
        nextBestAction: clock.currentNextBestAction,
        lastWeeklyCheckInAt: clock.lastWeeklyCheckInAt,
        lastMonthlyReviewAt: clock.lastMonthlyReviewAt,
      };
    }

    await touchActivity(userId);
    // Their own open request and strategist; neither may stop the page loading.
    const [planRequest, consultant] = await Promise.all([
      openPlanRequest(userId).catch(() => null),
      user.consultantId ? getUserById(user.consultantId).catch(() => null) : null,
    ]);
    res.status(200).json({
      user: publicUser(user),
      data,
      planRequest,
      strategist: consultant?.name || '',
      journey,
      assignmentStats: {
        total: assignments.length,
        overdue: assignments.filter(a => a.status === 'overdue').length,
        inProgress: assignments.filter(a => a.status === 'in-progress').length,
        completed: assignments.filter(a => a.status === 'completed').length,
      },
    });
    return;
  }

  if (req.method === 'POST') {
    const user = await getUserById(userId);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'This account has been suspended.' });
      return;
    }
    res.status(200).json(await saveSession(user, userId, req.body || {}));
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}

export default traced('session', handler, { kind: 'translate', callMs: 30_000, budgetMs: 40_000 });
