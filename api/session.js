import { createHash } from 'crypto';
import { getUserIdByToken, getUserData, setUserData, getUserById, publicUser, touchActivity } from '../lib/db.js';
import { toEnglish } from '../lib/translate.js';
import { keepStaffEdits } from '../lib/staff-edits.js';
import { rememberFreeTrial } from '../lib/plans.js';
import { normalizeProgramList } from '../lib/program-normalizer.js';
import { getCandidateClock } from '../lib/candidate-clock.js';
import { getUserAssignments } from '../lib/assignments.js';
import { isUndergradProfile, scoresAreStale, recomputeUndergradScores } from '../lib/undergrad/recompute-scores.js';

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
    next.essays = Object.fromEntries(await Promise.all(Object.entries(next.essays).map(async ([school, entry]) => [school, {
      ...entry,
      question: await translate(`essays.${school}.question`, entry?.question, stored.essays?.[school]?.question),
      text: await translate(`essays.${school}.text`, entry?.text, stored.essays?.[school]?.text),
    }])));
  }

  next.translationSources = translationSources;
  return next;
}

export default async function handler(req, res) {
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
    res.status(200).json({
      user: publicUser(user),
      data,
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
    const { data } = req.body || {};
    const stored = (await getUserData(userId)) || {};
    const translated = await translateNonChatFields(data || {}, stored, userId);
    if (translated?.programs) translated.programs = normalizeProgramList(translated.programs);

    // A web tab saves the whole session. Preserve WhatsApp/system turns that may have
    // arrived after that tab loaded so one channel cannot erase the other.
    const current = (await getUserData(userId)) || {};
    const incomingChat = Array.isArray(translated.chat) ? translated.chat : [];
    const signature = (message) => message?.sourceMessageId
      || [message?.role, message?.channel, message?.timestamp, message?.text].join('|');
    const incomingSignatures = new Set(incomingChat.map(signature));
    const remoteOnly = (Array.isArray(current.chat) ? current.chat : [])
      .filter((message) => ['whatsapp', 'system'].includes(message?.channel))
      .filter((message) => !incomingSignatures.has(signature(message)));
    // Changes a consultant made after this tab loaded win over its older copy,
    // and are sent back so the tab can show them.
    const { data: merged, staffUpdates } = keepStaffEdits({ ...translated, chat: [...incomingChat, ...remoteOnly] }, current);
    await rememberFreeTrial(user, current, merged);
    await setUserData(userId, merged);
    await touchActivity(userId);
    res.status(200).json({ ok: true, ...(staffUpdates ? { staffUpdates, staffEdits: merged.staffEdits } : {}) });
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
