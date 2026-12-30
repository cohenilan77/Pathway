import { getUserById } from '../lib/db.js';
import { canAccessCandidate, getActor, refuseActor } from '../lib/admin.js';
import { enforceRateLimit } from '../lib/rate-limit.js';
import { recordUsage } from '../lib/usage.js';
import { isHeadroomEnabled, compressText, estimateCompressionPercent, HeadroomFlags } from '../lib/headroom.js';
import { createAnthropicClient } from '../lib/anthropic-client.js';
import { traced } from '../lib/ai-call.js';
import { publicMessage } from '../lib/user-error.js';

const client = createAnthropicClient();
const MODEL = 'claude-haiku-4-5-20251001';

async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Session summaries are a staff tool.
  const actor = await getActor(req);
  if (!actor) return refuseActor(req, res);
  if (!(await enforceRateLimit(req, res, { name: 'ai-summarize', key: actor.id, limit: 30, windowSeconds: 600 }))) return;

  const { chat, conversationId, candidateId } = req.body || {};
  if (candidateId && !canAccessCandidate(actor, await getUserById(candidateId))) {
    return res.status(403).json({ error: 'You do not have access to this candidate.' });
  }
  if (!chat || !Array.isArray(chat)) return res.status(400).json({ error: 'chat array required' });

  let transcript = chat
    .filter(m => m.text && m.text.length > 2)
    .map(m => `${m.role === 'ai' ? 'Advisor' : 'Candidate'}: ${m.text.slice(0, 600)}`)
    .join('\n\n');

  const headroomStats = {
    enabled: isHeadroomEnabled(),
    mode: process.env.HEADROOM_MODE || 'off',
    error: null,
    originalInputChars: transcript.length,
    optimizedInputChars: transcript.length,
  };
  if (headroomStats.enabled && HeadroomFlags.compressChat) {
    const result = await compressText(transcript, { label: 'session_summary_transcript' });
    headroomStats.error = result.error;
    transcript = result.text;
    headroomStats.optimizedInputChars = transcript.length;
  }

  try {
    const { ChatAgent } = await import('../lib/agents/sub/ChatAgent.js');
    const agent = new ChatAgent();
    const agentResult = await agent.execute([{
      role: 'user',
      content: `Summarize this admissions consulting session for the consultant in 4-5 concise bullet points. Cover: candidate background/credentials, key strengths, program interest and school targets, narrative direction if discussed, and current stage in the process. Be specific and use the actual data from the conversation.\n\nTranscript:\n${transcript}`,
    }]);
    const response = agentResult.raw;
    const userId = candidateId || actor.id;
    recordUsage({
      userId,
      conversationId: conversationId || 'legacy_session',
      feature: 'session_summary',
      model: MODEL,
      inputTokens: response.usage?.input_tokens,
      outputTokens: response.usage?.output_tokens,
      endpoint: 'summarize',
      headroomEnabled: headroomStats.enabled,
      headroomMode: headroomStats.mode,
      headroomError: headroomStats.error,
      originalInputChars: headroomStats.originalInputChars,
      optimizedInputChars: headroomStats.optimizedInputChars,
      estimatedCompressionPercent: estimateCompressionPercent(headroomStats.originalInputChars, headroomStats.optimizedInputChars),
    }).catch((e) => console.error('Failed to record usage:', e));
    return res.status(200).json({ summary: response.content[0]?.text || '' });
  } catch (err) {
    return res.status(500).json({ error: publicMessage(err, 'Could not create the summary. Please try again.') });
  }
}

export default traced('summarize', handler);
