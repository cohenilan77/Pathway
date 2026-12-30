// "Correct this: ..." changes the saved story or profile, and says what happened.
import { parseScoreFacts } from './candidate-facts.js';
import { correctAll, correctStrategy, correctText, correctedTeamSize, correctionBody, storyFromText } from './story-card.js';

const HOW = 'Tell me the old words and the new words.';

// { reply, statePatch }, or null when the message goes to the advisor.
export function correctionReply(message, history = [], state = {}) {
  const body = correctionBody(message);
  if (!body) return null;
  const strategy = state.strategy || state.narrativeCoaching?.strategy;
  const narrative = String(state.narrativeText || '');
  const draft = [...history].reverse().find(item => ['ai', 'assistant'].includes(item?.role) && storyFromText(item.text))?.text;
  const statePatch = {};
  const next = correctStrategy(strategy, body);
  if (next) statePatch.strategy = next;
  if (narrative && correctText(narrative, body) !== narrative) statePatch.narrativeText = correctText(narrative, body);

  const size = correctedTeamSize(body);
  const { testScore, ...scores } = parseScoreFacts(body);
  const facts = { ...(size ? { teamSize: size } : {}), ...scores, ...(testScore ? { testScore } : {}) };
  // The lines quoted back on the result and in Progress change with it.
  const profile = correctAll(state.profile || {}, body);
  if (Object.keys(facts).length || JSON.stringify(profile) !== JSON.stringify(state.profile || {})) statePatch.profile = { ...profile, ...facts };
  if (state.strengths?.length && JSON.stringify(correctAll(state.strengths, body)) !== JSON.stringify(state.strengths)) statePatch.strengths = correctAll(state.strengths, body);

  const updated = `Updated: ${body}.`;
  const hasStory = !!(strategy || narrative.trim());
  if (statePatch.strategy || statePatch.narrativeText) return { reply: updated, statePatch };
  if (!hasStory && draft) {
    const redone = correctText(draft, body).replace(/^Updated: .*\n+/, '');
    if (redone !== draft) return { reply: `${updated}\n\n${redone}`, statePatch };
  }
  if (statePatch.profile) return { reply: updated, statePatch };
  return hasStory || draft ? { reply: `I could not change your story with that. ${HOW}`, statePatch: {} } : null;
}
