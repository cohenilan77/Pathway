import { isCvText } from '../../lib/candidate-facts.js';
import { afterStudentFile, withOpenQuestion } from '../../lib/undergrad/profile-questions.js';
import { excludedFrom, honourExclusions } from '../../lib/exclusions.js';
import { getUserById, ROLES } from '../../lib/db.js';
import { canAccessCandidate } from '../../lib/admin.js';
import { requireAiAccess } from '../../lib/ai-access.js';
import { MainAgent } from '../../lib/agents/MainAgent.js';
import { getAgentArchitecture } from '../../lib/agent-architecture.js';
import { noteFreeResult } from '../../lib/plans.js';
import { saveTurnReply } from '../../lib/turn-reply.js';
import { dropLateWork } from '../../lib/clear-session.js';
import { normalizeUndergradAdvisorOutput } from '../../lib/undergrad/advisor-output.js';
import { isUndergradProfile, recomputeUndergradScores } from '../../lib/undergrad/recompute-scores.js';
import { inLanguage, knownLanguage } from '../../lib/reply-language.js';
import { lastAsked, statedWishes, withReadBack } from '../../lib/stated-wishes.js';
import { publicMessage } from '../../lib/user-error.js';

// Only the profile facts this turn changed, so an older page never puts its own back.
export function turnPatch(statePatch, before = {}) {
  if (!statePatch) return null;
  const profile = Object.fromEntries(Object.entries(statePatch.profile || {})
    .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before?.[key])));
  // The track goes with the scores: without it they would read as a graduate's result.
  if (statePatch.profile?.category) profile.category = statePatch.profile.category;
  return { ...statePatch, profile };
}

const FILE_READ_MS = 40_000;
async function readWithin(work, ms) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('reading the file took too long')), ms); });
  try {
    return await Promise.race([work(), late]);
  } catch (error) {
    console.warn('[agents/orchestrate] the file was read without the model:', error.message);
    return { agent: 'advisor', intent: 'undergrad_file', result: {}, latencyMs: ms };
  } finally {
    clearTimeout(timer);
  }
}

export default async function orchestrate(req, res) {
  try {
    return await inLanguage(req.body?.extra?.language, () => handler(req, res));
  } finally {
    await dropLateWork(req.turnUser, req.body?.conversationId)
      .catch(error => console.error('[agents/orchestrate] late work was not cleared:', error.message));
  }
}

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await requireAiAccess(req, res, {
    name: 'chat',
    chat: String(req.body?.message || ''),
    reply: (text) => ({ ok: true, agent: 'AccessGate', text, statePatch: null }),
  });
  if (!user) return;
  const userId = user.id;

  const isCandidate = user.role === ROLES.candidate;
  const isStaff = user.role === ROLES.consultant || user.role === ROLES.admin;
  if (isCandidate) req.turnUser = userId;
  if (!isCandidate && !isStaff) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const architecture = await getAgentArchitecture();
  if (architecture.mode !== 'hybrid') {
    return res.status(409).json({
      error: 'Multi-agent architecture is disabled.',
      architecture: 'legacy',
    });
  }

  const {
    message,
    candidateId: requestedCandidateId,
    conversationHistory = [],
    extra = {},
  } = req.body || {};

  if (!message && !extra) {
    return res.status(400).json({ error: 'message is required' });
  }

  // Candidates can only operate on their own profile
  // Staff can specify a candidateId to operate on behalf of a candidate
  const candidateId = isCandidate
    ? userId
    : (requestedCandidateId || userId);
  if (candidateId !== userId && !canAccessCandidate(user, await getUserById(candidateId))) {
    return res.status(403).json({ error: 'You do not have access to this candidate.' });
  }

  try {
    const agent = new MainAgent();
    const work = () => agent.handle(candidateId, message || '', { conversationHistory, extra: { ...extra, language: knownLanguage(extra?.language) } });
    const student = extra?.profile?.category === 'Undergraduate';
    const file = student && isCvText(message);
    // A slow or failed read of a file still ends in the questions it leaves open.
    const response = file ? await readWithin(work, FILE_READ_MS) : await work();
    if (file) {
      const saved = response.result?.statePatch || {};
      const turn = afterStudentFile(message, { ...extra.profile, ...saved.profile }, { programs: extra.programs, chosenSchools: extra.chosenSchools });
      response.result = { ...response.result, text: turn.reply, statePatch: { ...saved, ...turn.statePatch } };
    } else if (student && response.agent !== 'interview' && response.result?.text) {
      const before = conversationHistory.at(-1)?.role === 'user' ? conversationHistory.slice(0, -1) : conversationHistory;
      response.result.text = withOpenQuestion(response.result.text, message, before, extra.profile);
    }

    // PRODUCTION HOTFIX (see commit message): this is the actual primary
    // path authenticated Undergraduate candidates use (src/App.jsx routes
    // them here, not to /api/advisor, whenever a token is present). Neither
    // this handler nor MainAgent.handle()/UndergradAgent.handle() ever
    // computed scores, so the client's scores state never updated and the
    // debounced /api/session save persisted the same stale (usually empty)
    // scores forever — the profile-percentage card stayed blank regardless
    // of how many facts UndergradAgent's save_profile_fact tool had saved.
    // Recompute live from whatever the profile knows right now, same as the
    // /api/advisor path (lib/undergrad/recompute-scores.js).
    let statePatch = response.result?.statePatch || null;
    const mergedProfile = { ...(extra?.profile || {}), ...(statePatch?.profile || {}) };
    if (isUndergradProfile(mergedProfile)) {
      const kpi = recomputeUndergradScores(mergedProfile, extra?.chosenSchools || []);
      statePatch = { ...(statePatch || {}), profile: mergedProfile, ...kpi };
    }

    const excluded = excludedFrom(extra?.profile);
    const settled = honourExclusions({ raw: response.result?.text || '', statePatch }, { excluded, message: message || '' });

    // What was understood is read back, so it can be corrected.
    const said = message || '';
    const earlier = conversationHistory.at(-1)?.text === said ? conversationHistory.slice(0, -1) : conversationHistory;
    if (!isCvText(said)) settled.raw = withReadBack(settled.raw, statedWishes(said, extra?.profile, lastAsked(earlier)));

    await noteFreeResult(user, { ...req.body, profile: mergedProfile }, settled)
      .catch(error => console.error('[agents/orchestrate] free use was not noted:', error.message));

    // Kept before it is sent, so a page that was closed or reloaded finds it.
    const requestId = req.headers?.['x-request-id'];
    if (isCandidate && requestId && settled.raw) {
      const reply = isUndergradProfile(mergedProfile)
        ? normalizeUndergradAdvisorOutput(settled.raw, { message: message || '' }).chatMessage : settled.raw;
      const sent = [...conversationHistory].reverse().find(item => item?.role === 'user');
      const before = conversationHistory.slice(0, Math.max(0, conversationHistory.lastIndexOf(sent)));
      await saveTurnReply({ userId, conversationId: req.body.conversationId, requestId, sent, reply, before, patch: turnPatch(settled.statePatch, extra?.profile) })
        .catch(error => console.error('[agents/orchestrate] the reply was not kept:', error.message));
    }

    return res.status(200).json({
      ok: true,
      agent: response.agent,
      intent: response.intent,
      text: settled.raw,
      toolUses: response.result?.toolUses || [],
      usage: response.result?.usage || null,
      // Only ever set by the Undergraduate deterministic path today (e.g. the
      // stage tracker's lastTopics bookkeeping); every other agent's result
      // has no statePatch field, so this stays undefined for them exactly as
      // before this field was added.
      statePatch: settled.statePatch,
      latencyMs: response.latencyMs,
      architecture: 'hybrid',
    });
  } catch (err) {
    console.error('[agents/orchestrate] error', { candidateId, error: err.message });
    return res.status(500).json({ error: publicMessage(err, 'Agent error') });
  }
}
