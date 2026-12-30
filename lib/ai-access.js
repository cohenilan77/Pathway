// The one gate in front of every AI endpoint: signed in, not suspended, within
// the plan, within the daily spend limit, and not sending requests too fast.
import { getSessionUser } from './session-auth.js';
import { enforceRateLimit } from './rate-limit.js';
import { costForUserToday, getUsageSettings } from './usage.js';
import { isSchoolListRequest } from './candidate-facts.js';
import { countFreeTurn, freeTrialBlock, hasPlan, planRequiredMessage } from './plans.js';

const LIMIT_MESSAGE = 'You have reached your usage limit for this period. Please contact your advisor or try again later.';

export async function overDailyLimit(userId, settings) {
  const max = Number(settings?.maxCostPerUser) || 0;
  if (settings?.limitAction !== 'block_messages' || max <= 0) return false;
  return (await costForUserToday(userId)) >= max;
}

// Returns the user when the request may go ahead. Otherwise it has already
// answered and the caller must return.
//   plan      lowest plan that includes the feature
//   chat      message being sent; applies the free-trial rule
//   reply     how a chat endpoint shows a message inside the conversation
//   placesSearch  this endpoint runs, and records, the one search for more places
//   withoutModel  says that this turn is answered by code alone, so the free
//                 trial and the spending limit do not apply to it
// `refused` names why, so the screen can offer something that works.
export async function requireAiAccess(req, res, { name, plan, chat, reply, withoutModel, placesSearch = false, limit = 40, windowSeconds = 600 }) {
  // api/advisor.js calls the chat handler internally; it has already been checked.
  if (req.aiUser) return req.aiUser;

  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Please sign in to continue.', refused: 'signed_out' });
    return null;
  }
  if (!(await enforceRateLimit(req, res, { name: `ai-${name}`, key: user.id, limit, windowSeconds }))) return null;

  const refuse = (status, message, refused) => {
    if (reply) res.status(200).json(reply(chat === '__idle_checkin__' ? '' : message, refused));
    else res.status(status).json({ error: message, ...(refused ? { refused } : {}) });
    return null;
  };

  if (plan && !hasPlan(user, plan)) return refuse(403, planRequiredMessage(plan));

  const settings = await getUsageSettings().catch(() => null);
  if (settings?.systemSuspended) return refuse(503, settings.suspensionMessage, 'unavailable');

  if (withoutModel && await withoutModel(user)) {
    req.aiUser = user;
    req.withoutModel = true;
    return user;
  }

  if (chat !== undefined) {
    const blocked = await freeTrialBlock(user, chat, { search: placesSearch });
    if (blocked) return refuse(403, blocked);
  }
  // A first school list is allowed past the limit; api/chat.js applies the
  // exact rule for that case.
  const chatDecides = chat !== undefined && isSchoolListRequest(chat);
  if (!chatDecides && await overDailyLimit(user.id, settings).catch(() => false)) return refuse(429, LIMIT_MESSAGE, 'daily_limit');

  if (chat && chat !== '__idle_checkin__') await countFreeTurn(user);
  req.aiUser = user;
  return user;
}
