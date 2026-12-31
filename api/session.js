import { createHash } from 'crypto';
import { getUserIdByToken, getUserData, setUserData, getUserById, publicUser, touchActivity } from '../lib/db.js';
import { toEnglish } from '../lib/translate.js';
import { keepStaffEdits } from '../lib/staff-edits.js';
import { mergeSession, mergeChat } from '../lib/session-merge.js';
import { keepsWork, rememberFreeTrial } from '../lib/plans.js';
import { withSessionLock } from '../lib/session-lock.js';
import { clearStoredWork, deleteUploads, keepOtherAppMessages } from '../lib/clear-session.js';
import { cleanSessionData } from '../lib/safe-text.js';
import { keptCvFile } from '../lib/cv-files.js';
import { normalizeProgramList } from '../lib/program-normalizer.js';
import { getCandidateClock } from '../lib/candidate-clock.js';
import { getUserAssignments } from '../lib/assignments.js';
import { openPlanRequest } from '../lib/plan-requests.js';
import { instantPlans } from '../lib/instant-plans.js';
import { isUndergradProfile, scoresAreStale, recomputeUndergradScores } from '../lib/undergrad/recompute-scores.js';
import { traced } from '../lib/ai-call.js';
import { applyDrafts } from '../lib/draft-versions.js';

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
// A save never waits for that: what was typed is written first and translated
// afterwards. The browser re-sends every field, so `translationSources`
// remembers which original each stored translation came from.
export const translator = { toEnglish };

function textFields(data) {
  const fields = ['cvText', 'essayText', 'essayQuestion'].map((field) => [field, data[field]]);
  for (const [school, entry] of Object.entries(data.essays || {})) {
    fields.push([`essays.${school}.question`, entry?.question], [`essays.${school}.text`, entry?.text]);
  }
  return fields.filter(([, text]) => text && typeof text === 'string');
}

const at = (data, key) => (key.startsWith('essays.')
  ? data.essays?.[key.slice(7, key.lastIndexOf('.'))]?.[key.slice(key.lastIndexOf('.') + 1)]
  : data[key]);

function set(data, key, value) {
  if (!key.startsWith('essays.')) return { ...data, [key]: value };
  const school = key.slice(7, key.lastIndexOf('.'));
  const part = key.slice(key.lastIndexOf('.') + 1);
  return { ...data, essays: { ...data.essays, [school]: { ...data.essays[school], [part]: value } } };
}

// Puts back translations already made, and lists what still needs one.
function keepTranslations(data, stored) {
  let next = { ...data };
  const translationSources = {};
  const pending = [];
  for (const [key, text] of textFields(data)) {
    const previous = stored.translationSources?.[key];
    const held = at(stored, key);
    if (text === held) {
      if (previous) translationSources[key] = previous;
    } else if (held && previous === fingerprint(text)) {
      translationSources[key] = previous;
      next = set(next, key, held);
    } else pending.push([key, text]);
  }
  next.translationSources = translationSources;
  return { next, pending };
}

// Translates what was just stored, and writes each result only where the text it
// came from is still there.
async function translate(userId, conversationId, pending) {
  for (const [key, text] of pending) {
    const english = await translator.toEnglish(text, userId, conversationId);
    if (english === text) continue;
    await withSessionLock(userId, async () => {
      const current = (await getUserData(userId)) || {};
      if (at(current, key) !== text) return;
      const next = set(current, key, english);
      next.translationSources = { ...current.translationSources, [key]: fingerprint(text) };
      next.translationOriginals = { ...current.translationOriginals, [key]: { from: text, to: english } };
      await setUserData(userId, next);
    });
  }
}

const running = new Set();
export const translationsDone = () => Promise.all([...running]);

function translateLater(userId, conversationId, pending) {
  if (!pending.length) return;
  const job = translate(userId, conversationId, pending)
    .catch((error) => console.error('[session] translation was not saved:', error?.message))
    .finally(() => running.delete(job));
  running.add(job);
  // On Vercel, keeps the function alive after the answer is sent.
  globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil?.(job);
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

// "New session": everything the candidate did is deleted, on every plan. Sent
// again after a lost answer it changes nothing, so newer work is safe.
const FILES_WAIT_MS = 8000;
async function startOver(user, userId, { sessionId, again, replaces }) {
  const saved = await withSessionLock(userId, async () => {
    const current = (await getUserData(userId)) || {};
    // A retry of an earlier press: another "New session" has cleared that one since.
    if (again && replaces && current.sessionId && ![sessionId, replaces].includes(current.sessionId)) return null;
    if (current.sessionId !== sessionId) {
      const before = Date.now();
      const fresh = {
        sessionId,
        stateVersion: Number(current.stateVersion || 0) + 1,
        chatVersion: Number(current.chatVersion || 0) + 1,
        startedAt: before,
        updatedAt: before,
      };
      // The used free analysis is remembered first, and the session goes last, so a failure can be repeated.
      await rememberFreeTrial(user, current, fresh);
      await keepOtherAppMessages(userId, current.chat);
      await clearStoredWork(userId);
      // Files are named here until storage confirms that they are gone.
      fresh.filesToDelete = { before, old: current.cvFile?.pathname || '' };
      await setUserData(userId, fresh);
      await touchActivity(userId);
      return fresh;
    }
    return current;
  });
  if (!saved) return { ok: true, stale: true };
  // Not under the hold: storage may be slow, and the next visit tries again.
  if (saved.filesToDelete) {
    const files = finishDeleting(userId, saved.filesToDelete);
    inBackground(files);
    await Promise.race([files.catch(() => {}), new Promise(resolve => setTimeout(resolve, FILES_WAIT_MS).unref?.())]);
  }
  return { ok: true, stateVersion: saved.stateVersion, chatVersion: saved.chatVersion };
}

// Files that storage could not delete at the time are tried again on the next visit.
async function finishDeleting(userId, { before, old }) {
  if (!await deleteUploads(userId, before, old)) return;
  await withSessionLock(userId, async () => {
    const { filesToDelete, ...data } = (await getUserData(userId)) || {};
    if (filesToDelete?.before === before) await setUserData(userId, data);
  });
}

function inBackground(job) {
  running.add(job);
  job.catch(error => console.error('[session] background work failed:', error?.message)).finally(() => running.delete(job));
  globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil?.(job);
}

// Never roll this file or lib/session-merge.js back alone: open tabs send only what changed.
// `partial` saves carry only what the tab changed. A tab opened before that
// sends the whole session and no `partial` flag.
async function saveSession(user, userId, body) {
  const { partial, reset, staffEdits, sessionId } = body;
  const data = body.data || {};
  const stored = (await getUserData(userId)) || {};
  if (partial && !reset && isReplaced(stored, sessionId)) return { ok: true, stale: true };

  const { next: prepared, pending } = keepTranslations(partial ? { ...data, sessionId } : data, stored);
  if (prepared.programs) prepared.programs = normalizeProgramList(prepared.programs);

  // Read again while taking turns with other saves.
  const answer = await withSessionLock(userId, () => writeSession(user, userId, body, prepared));
  if (!answer.stale) translateLater(userId, sessionId || data.sessionId || 'legacy_session', pending);
  return answer;
}

async function writeSession(user, userId, body, translated) {
  const { partial, reset, staffEdits, sessionId } = body;
  const data = body.data || {};
  const current = (await getUserData(userId)) || {};
  if (partial && !reset && isReplaced(current, sessionId)) return { ok: true, stale: true };

  // Where a stored file is, is decided by the server, not the browser.
  if ('cvFile' in translated) translated = { ...translated, cvFile: keptCvFile(userId, translated.cvFile, current.cvFile) };
  const merging = partial && !reset;
  let next = translated;
  if (merging) {
    next = mergeSession(current, translated);
    next.translationSources = mergeTranslationSources(current.translationSources, data, translated.translationSources);
  }
  const conflicted = merging && applyDrafts({ current, changes: data, next, drafts: body.drafts, resolved: body.resolved });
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
  // A whole-session save cannot empty a used free account's work, and neither can
  // "New session" from a page opened when it still promised to keep it.
  if (!merging && keepsWork(user, current)) next = keptWork(current, next, reset);
  const { data: merged, staffUpdates } = keepStaffEdits(next, current);
  merged.stateVersion = Number(current.stateVersion || 0) + 1;
  merged.chatVersion = Number(current.chatVersion || 0) + (writesChat ? 1 : 0);
  await rememberFreeTrial(user, current, merged);
  await setUserData(userId, merged);
  await touchActivity(userId);

  const behind = merging && (conflicted || Number(body.stateVersion || 0) < Number(current.stateVersion || 0) || (writesChat && olderChat));
  // Essays stored in other words than sent (translated): the tab keeps the
  // writer's words, and needs to know what the server's copy of them says.
  const translatedEssays = Object.fromEntries(Object.entries(data.essays || {})
    .filter(([school, entry]) => entry?.text && merged.essays?.[school]?.text !== entry.text)
    .map(([school]) => [school, merged.essays?.[school]?.text || '']));
  return {
    ok: true,
    ...(Object.keys(translatedEssays).length ? { translated: translatedEssays } : {}),
    stateVersion: merged.stateVersion,
    ...(body.drafts ? { draftVersions: Object.fromEntries(Object.keys(body.drafts).map((key) => [key, merged.draftVersions?.[key] || 0])) } : {}),
    chatVersion: merged.chatVersion,
    ...(behind ? { latest: cleanSessionData(merged) } : {}),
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
    if (data?.filesToDelete) {
      inBackground(finishDeleting(userId, data.filesToDelete));
      data = { ...data };
      delete data.filesToDelete;
    }
    if (data?.programs) data.programs = normalizeProgramList(cleanSessionData({ programs: data.programs }).programs);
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
      data: cleanSessionData(data),
      planRequest,
      instantPlans: instantPlans(),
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
    const body = req.body || {};
    if (body.reset && body.clear) {
      if (typeof body.sessionId !== 'string' || !body.sessionId) return void res.status(400).json({ error: 'A new session needs an id.' });
      return void res.status(200).json(await startOver(user, userId, body));
    }
    res.status(200).json(await saveSession(user, userId, { ...body, data: cleanSessionData(body.data) }));
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}

export default traced('session', handler, { kind: 'translate', callMs: 90_000, budgetMs: 100_000 });
