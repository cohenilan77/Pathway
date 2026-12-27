import { createAnthropicClient } from '../../anthropic-client.js';
import { normalizeProgramList } from '../../program-normalizer.js';
import { countFormatMatches } from '../../program-format.js';
import { repairProgramsInRaw } from '../../program-extract.js';
import { recordAgentMetric } from '../../agent-metrics.js';
import { getAgentArchitecture } from '../../agent-architecture.js';
import { getAgentConfig } from '../../agent-config.js';
import { MIN_GENERATED_PROGRAMS } from '../../program-validation.js';
import { stripStructuredBlocks } from '../../candidate-facts.js';

const client = createAnthropicClient();
const MODEL = 'claude-haiku-4-5-20251001';
const WEB_SEARCH_TOOL = { type: 'web_search_20250305', name: 'web_search', max_uses: 2 };
const MAX_OUTPUT_TOKENS = 16000;
const FALLBACK_OUTPUT_TOKENS = 8192;

// Wall-clock budget for chat()'s attempt loop below. Mirrors vercel.json's
// maxDuration for api/advisor.js and api/chat.js (280s on the current Pro
// plan) minus a margin for request setup, DB/metric writes, and response
// serialization that happen outside this loop. Callers that already track
// their own request start time (MainAgent.handle, api/chat.js's handler)
// should derive an explicit deadlineAt from it instead of relying on this
// default, since chat() itself doesn't know how much of the budget the
// caller already spent before invoking it.
export const ADVISOR_RETRY_BUDGET_MS = 260_000;

const CORRECTIVE_NOTE = '\n\nCORRECTION NEEDED: your previous attempt at this exact turn claimed that analysis, a portfolio/list, or a shortlist was ready but did not include the required structured blocks in that same response. If analysis is ready, put complete <PROFILE>, <SCORES>, <STRENGTHS>, <WEAKNESSES>, <TASKS>, and <PROGRAMS> blocks FIRST, before any visible sentence. If only a portfolio/list/shortlist is ready, put the complete <PROGRAMS> block first. Keep each object compact but valid. If exact published data is unavailable, use the closest comparable benchmark and say so briefly in notes; do not stall, do not apologize, and do not omit the block. For LLM programs, do not force LSAT/GRE if the program does not require/report it; omit irrelevant test fields and evaluate legal academic record, professional legal/policy experience, writing, language proof, specialization fit, and recommendations. If a program requires no standardized test, use test gap score 100 and skip the test locked gate.';

const FORMAT_SHORT_NOTE = '\n\nCORRECTION NEEDED: most programs in your previous <PROGRAMS> block do not match the candidate\'s selected duration and attendance format, so they will be filtered out and the candidate would see almost no schools. Regenerate the PROGRAMS block with at least 12 programs that ALL explicitly satisfy the selected format (e.g. 2-year full-time means no 1-year, 10/12/16-month, part-time, evening, weekend, online, or Executive MBA programs). Set "studyFormat" and numeric "durationYears" on every program object. If a school\'s flagship program is the wrong format, pick a different school rather than bending the format.';

const PORTFOLIO_MIX_NOTE = '\n\nCORRECTION NEEDED: your previous <PROGRAMS> block created a same-color or heavily clustered portfolio. Rebuild the PROGRAMS block as a strategic admissions portfolio, not a top-fit ranking: at least 10 schools, usually a visible spread of Strong Fit/safe, Competitive/possible, and realistic Reach/stretch for normal candidates. Do not add impossible elite schools just to create red rows. Keep fit bucket separate from selectivity label, preserve the existing scoring/fit rules, and make each programInfo paragraph specific, complete, and cut cleanly at a sentence boundary.';

const FINAL_COMPACT_NOTE = '\n\nFINAL RETRY FORMAT: Return ONLY strict structured blocks first, with no prose before them. If this is the analysis-ready flow, return <PROFILE>{...}</PROFILE><SCORES>{...}</SCORES><STRENGTHS>[...]</STRENGTHS><WEAKNESSES>[...]</WEAKNESSES><TASKS>[...]</TASKS> followed by exactly: Your analysis is ready. Do you want me to recommend a school portfolio, or do you already have specific schools? → Recommend my portfolio | I have schools in mind. If this is a portfolio/list request, return <PROGRAMS>[...]</PROGRAMS> followed by one short confirmation sentence. Generate at least 10 programs, normally 10-14 if needed to fit the token budget, using a dynamic portfolio mix rather than fixed bucket quotas. Every program object must have name, tier, fit, location, programGroup, admissionStatus, selectivityLabel, selectivitySource, selectivityScore, evidenceGaps, riskFlags, fitDrivers, programInfo, and notes. Omit unknown test/GPA fields rather than inventing them; record them as evidence gaps/tasks and never block portfolio generation.';

const MAX_TOKENS_COMPACT_NOTE = '\n\nCOMPACT RETRY: The previous response hit the output-token limit. Return the required structured blocks only, with no prose before them. For a portfolio request, return one complete <PROGRAMS> JSON block. Keep every program object valid but compact, and keep each PhD programInfo to approximately 45-70 words so the closing </PROGRAMS> tag fits within the output limit.';

const DATA_BLOCKS = ['PROFILE', 'SCORES', 'STRENGTHS', 'WEAKNESSES', 'TASKS', 'PROGRAMS', 'CHOSEN_SCHOOLS', 'INSIGHTS', 'ESSAY', 'INTERVIEW_RESULT'];
// The question every finished analysis must end with. It offers a portfolio; it
// does not claim that one exists.
const PORTFOLIO_OFFER = /Do you want me to recommend a school portfolio,? or do you already have specific schools\??/gi;

// Reads only what the candidate sees. Saved data (tasks, profile fields) also
// mentions programs and schools, and used to make a correct answer look like a
// false claim, which forced up to three needless retries.
export function claimsPortfolioReady(raw) {
  const text = stripStructuredBlocks(raw, DATA_BLOCKS).replace(PORTFOLIO_OFFER, '');
  return /(?:portfolio|programs?|school(?:\s+list)?|university\s+list|shortlist)[\s\S]{0,180}(?:analysis\s+tab|already\s+shared|\bready\b|matched|full\s+list)/i.test(text)
    || /(?:analysis\s+tab)[\s\S]{0,180}(?:portfolio|programs?|schools?|list|matches)/i.test(text)
    || /(?:matched\s+\d+|\d+[- ]school\s+portfolio|portfolio\s+spans|realistic\s+reaches|reach(?:es)?[,/ ]+targets?[,/ ]+(?:and\s+)?likel(?:y|ies))/i.test(text);
}

export function requestsProgramList(text, { hasPrograms = false } = {}) {
  const value = String(text || '').trim();
  // A pasted CV is not a request, whatever words it contains.
  if (value.length > 400) return false;
  return /(?:recommend|generate|regenerate|show|build|create|refresh|list|see)[\s\S]{0,80}(?:programs?|portfolio|schools?|school\s+list|university\s+list|matches)/i.test(value)
    || /(?:cannot|can't|do not|don't)\s+see[\s\S]{0,80}(?:programs?|portfolio|schools?|list|matches)/i.test(value)
    || /\bmatch\s+me\b|^\s*(?:recommend|portfolio|school\s+list|university\s+list)\s*[.!]?\s*$/i.test(value)
    || (!hasPrograms && (/(?:^|\b)continue\s+(?:with\s+)?(?:my\s+)?analysis\b/i.test(value) || /^(?:next|continue|proceed|move on)[.!]?$/i.test(value)));
}

export class AdvisorAgent {
  async createCompletion({ system, messages, useWebSearch = true, maxTokens = MAX_OUTPUT_TOKENS }) {
    let runtime = null;
    if (!this.bypassRuntimeConfig && (await getAgentArchitecture()).mode === 'hybrid') {
      const record = await getAgentConfig('advisor');
      if (record.status !== 'active') throw new Error('AdvisorAgent is disabled.');
      runtime = record.publishedConfig;
    }
    const configuredSystem = runtime?.systemPrompt
      ? [...(Array.isArray(system) ? system : [{ type: 'text', text: String(system || '') }]), { type: 'text', text: `\n\nADMIN-PUBLISHED ADVISOR INSTRUCTIONS:\n${runtime.systemPrompt}` }]
      : system;
    const params = { model: runtime?.model || MODEL, max_tokens: Math.min(maxTokens, runtime?.maxTokens || maxTokens), system: configuredSystem, messages };
    if (useWebSearch) params.tools = [WEB_SEARCH_TOOL];
    const startedAt = Date.now();
    try {
      const response = await client.messages.create(params);
      await recordAgentMetric({ agentName: 'AdvisorAgent', model: MODEL, usage: response.usage, latencyMs: Date.now() - startedAt });
      return response;
    } catch (err) {
      await recordAgentMetric({ agentName: 'AdvisorAgent', model: MODEL, latencyMs: Date.now() - startedAt, error: true });
      if (/max_tokens|maximum output/i.test(err?.message || '') && maxTokens !== FALLBACK_OUTPUT_TOKENS) {
        console.error(`max_tokens=${maxTokens} rejected, retrying with ${FALLBACK_OUTPUT_TOKENS}:`, err.message);
        return this.createCompletion({ system, messages, useWebSearch, maxTokens: FALLBACK_OUTPUT_TOKENS });
      }
      if (useWebSearch && /web_search/i.test(err?.message || '')) {
        console.error('web_search tool unavailable, retrying without it:', err.message);
        return this.createCompletion({ system, messages, useWebSearch: false, maxTokens });
      }
      throw err;
    }
  }

  extractText(response) {
    // Neighbouring text blocks are one sentence split up (web citations do
    // this). Only a search between them starts a new line.
    let text = '';
    let gap = false;
    for (const block of response.content || []) {
      if (block.type !== 'text') { gap = !!text; continue; }
      text += `${gap ? '\n' : ''}${block.text}`;
      gap = false;
    }
    text = text.trim();
    return text || 'I was unable to generate a response. Please try again.';
  }

  normalizeProgramsInRaw(raw) {
    if (typeof raw !== 'string' || !raw.includes('<PROGRAMS>')) return raw;
    return raw.replace(/<PROGRAMS>([\s\S]*?)<\/PROGRAMS>/g, (match, body) => {
      const cleanBody = String(body || '').trim().replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '').trim();
      try {
        const parsed = JSON.parse(cleanBody);
        const normalized = normalizeProgramList(parsed);
        if (!Array.isArray(normalized)) return match;
        return `<PROGRAMS>${JSON.stringify(normalized)}</PROGRAMS>`;
      } catch {
        return match;
      }
    });
  }

  parseProgramsFromRaw(raw) {
    if (typeof raw !== 'string' || !raw.includes('<PROGRAMS>')) return [];
    const programs = [];
    const matches = raw.matchAll(/<PROGRAMS>([\s\S]*?)<\/PROGRAMS>/g);
    for (const match of matches) {
      const cleanBody = String(match[1] || '').trim().replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '').trim();
      try {
        const parsed = JSON.parse(cleanBody);
        const normalized = normalizeProgramList(parsed);
        if (Array.isArray(normalized)) programs.push(...normalized);
      } catch {
        // Invalid JSON is handled by the existing missing-block retry path.
      }
    }
    return programs;
  }

  programTier(program) {
    const tier = String(program?.tier || '').toLowerCase();
    if (['safe', 'possible', 'stretch', 'locked'].includes(tier)) return tier;
    const fit = Number(program?.fit);
    if (Number.isFinite(fit)) {
      if (fit >= 80) return 'safe';
      if (fit >= 50) return 'possible';
      return 'stretch';
    }
    return 'possible';
  }

  needsPortfolioMixRetry(raw) {
    const programs = this.parseProgramsFromRaw(raw);
    if (programs.length < 10) return false;

    const unlocked = programs.filter((p) => this.programTier(p) !== 'locked');
    if (unlocked.length < 8) return false;

    const counts = unlocked.reduce((acc, p) => {
      const tier = this.programTier(p);
      acc[tier] = (acc[tier] || 0) + 1;
      return acc;
    }, {});
    const activeTiers = Object.entries(counts).filter(([, count]) => count > 0);
    const largestShare = Math.max(...Object.values(counts)) / unlocked.length;

    const allStrong = activeTiers.length === 1 && counts.safe === unlocked.length;
    if (allStrong) {
      const averageFit = unlocked.reduce((sum, p) => sum + (Number(p?.fit) || 0), 0) / unlocked.length;
      const ultraCount = unlocked.filter((p) => /ultra/i.test(String(p?.selectivityLabel || ''))).length;
      return !(averageFit >= 86 && ultraCount >= 2);
    }

    return activeTiers.length <= 1 || largestShare >= 0.85;
  }

  // Main entry point: runs the advisor chat with up to 4 retry attempts.
  // systemPrompt: the pre-built (possibly headroom-compressed) system prompt string.
  // onAttempt(response, attempt, { useWebSearch }): called after each Claude response for usage logging.
  async chat(messages, { systemPrompt, onAttempt, formatConstraint = null, hasPrograms = false, deadlineAt = Date.now() + ADVISOR_RETRY_BUDGET_MS } = {}) {
    let raw;
    let bestProgramsRaw = '';
    let retryReason = '';
    let usedCompactRetry = false;
    let usedMixRetry = false;
    const loopStartedAt = Date.now();

    // The portfolio-mix retry exists for the initial portfolio generation.
    // On a selection/advance turn (candidate confirming targets or asking to
    // move on) it must never fire: it regenerates the whole portfolio, eats
    // the confirmation, and traps the candidate in a pick-your-schools loop.
    const lastUserContent = String([...messages].reverse().find(m => m.role === 'user')?.content || '');
    const isAdvanceTurn = /move forward with|take me to the next step|advance to the next step/i.test(lastUserContent);
    const undergradReadyForPrograms = !hasPrograms
      && /"selectedCandidateType"\s*:\s*"Undergraduate"/i.test(String(systemPrompt || ''))
      && /"readyForPrograms"\s*:\s*true/i.test(String(systemPrompt || ''));
    const mustGeneratePrograms = requestsProgramList(lastUserContent, { hasPrograms }) || undergradReadyForPrograms;

    // balanceMbaPortfolio spreads the tiers of an MBA list afterwards, so asking
    // the model for a better spread only costs time (about 45 s an attempt).
    const mixIsBalancedLater = formatConstraint?.family === 'mba'
      || /"selectedCandidateType"\s*:\s*"MBA"/i.test(String(systemPrompt || ''));

    for (let attempt = 0; attempt < 4; attempt++) {
      const elapsedMs = Date.now() - loopStartedAt;
      if (attempt > 0 && Date.now() >= deadlineAt) {
        console.error(`[AdvisorAgent] Retry budget exhausted before attempt ${attempt} (elapsed=${elapsedMs}ms); shipping best response so far instead of retrying.`);
        break;
      }
      console.error(`[AdvisorAgent] attempt ${attempt} start, elapsed=${elapsedMs}ms`);
      const retryNote = attempt === 0
        ? ''
        : retryReason === 'max_tokens'
          ? MAX_TOKENS_COMPACT_NOTE
          : `${retryReason === 'portfolio_mix' ? PORTFOLIO_MIX_NOTE : retryReason === 'format_short' ? FORMAT_SHORT_NOTE : CORRECTIVE_NOTE}${attempt >= 2 ? FINAL_COMPACT_NOTE : ''}`;
      const system = [
        { type: 'text', text: systemPrompt, cache_control: { type: 'ephemeral' } },
        ...(retryNote ? [{ type: 'text', text: retryNote }] : []),
      ];
      // Forced portfolio generation uses the saved profile and skips search
      // so the full token/time budget is available for the structured block.
      // Other turns may search on attempt 0, but never on corrective retries.
      const useWebSearch = attempt === 0 && !mustGeneratePrograms;
      const response = await this.createCompletion({ system, messages, useWebSearch });

      if (onAttempt) onAttempt(response, attempt, { useWebSearch });

      raw = repairProgramsInRaw(this.extractText(response));

      const claimsPortfolioLive = claimsPortfolioReady(raw);
      const claimsAnalysisReady = /Your analysis is ready/i.test(raw);
      const programsCount = this.parseProgramsFromRaw(raw).length;
      if (programsCount > 0) bestProgramsRaw = raw;
      const hasProgramsBlock = /<PROGRAMS>[\s\S]*?<\/PROGRAMS>/.test(raw) && (!mustGeneratePrograms || programsCount >= MIN_GENERATED_PROGRAMS);
      const hasAnalysisBlocks = /<PROFILE>[\s\S]*?<\/PROFILE>/.test(raw)
        && /<SCORES>[\s\S]*?<\/SCORES>/.test(raw)
        && /<STRENGTHS>[\s\S]*?<\/STRENGTHS>/.test(raw)
        && /<WEAKNESSES>[\s\S]*?<\/WEAKNESSES>/.test(raw)
        && /<TASKS>[\s\S]*?<\/TASKS>/.test(raw);
      const hasRequiredBlocks = (!(claimsPortfolioLive || mustGeneratePrograms) || hasProgramsBlock) && (!claimsAnalysisReady || hasAnalysisBlocks);
      const isGenerationTurn = hasRequiredBlocks && hasProgramsBlock && !isAdvanceTurn && !/<CHOSEN_SCHOOLS>/i.test(raw);
      // Would the candidate's selected duration/attendance format filter gut
      // this portfolio? A big list that shrinks below 10 after filtering
      // needs regeneration, or the candidate ends up with 3-4 schools.
      const formatCounts = isGenerationTurn && formatConstraint ? countFormatMatches(raw, formatConstraint) : null;
      const formatShort = !!formatCounts && formatCounts.total >= 10 && formatCounts.kept < 10;
      const badPortfolioMix = isGenerationTurn && !formatShort && !mixIsBalancedLater && !usedMixRetry && this.needsPortfolioMixRetry(raw);
      if (badPortfolioMix) usedMixRetry = true;

      if (hasRequiredBlocks && !badPortfolioMix && !formatShort) break;

      if (response.stop_reason === 'max_tokens' && !usedCompactRetry) {
        retryReason = 'max_tokens';
        usedCompactRetry = true;
      } else {
        retryReason = formatShort ? 'format_short' : badPortfolioMix ? 'portfolio_mix' : 'missing_blocks';
      }
      console.error(`[AdvisorAgent] attempt ${attempt} rejected: ${retryReason}`);
      if (response.stop_reason === 'max_tokens') {
        console.error(`[AdvisorAgent] Response hit max_tokens on attempt ${attempt}`);
      } else if (formatShort) {
        console.error(`[AdvisorAgent] Portfolio mostly fails the selected format on attempt ${attempt} (${formatCounts.kept}/${formatCounts.total} match); retrying.`);
      } else if (badPortfolioMix) {
        console.error(`[AdvisorAgent] Clustered same-color portfolio on attempt ${attempt}; retrying.`);
      }
    }

    if (mustGeneratePrograms && this.parseProgramsFromRaw(raw).length === 0 && bestProgramsRaw) raw = bestProgramsRaw;
    raw = this.normalizeProgramsInRaw(raw);

    const claimsPortfolioLive = claimsPortfolioReady(raw) || mustGeneratePrograms;
    const claimsAnalysisReady = /Your analysis is ready/i.test(raw);
    const finalProgramsCount = this.parseProgramsFromRaw(raw).length;
    const hasAnyProgramsBlock = /<PROGRAMS>[\s\S]*?<\/PROGRAMS>/.test(raw) && finalProgramsCount > 0;
    const hasAnalysisBlocks = /<PROFILE>[\s\S]*?<\/PROFILE>/.test(raw)
      && /<SCORES>[\s\S]*?<\/SCORES>/.test(raw)
      && /<STRENGTHS>[\s\S]*?<\/STRENGTHS>/.test(raw)
      && /<WEAKNESSES>[\s\S]*?<\/WEAKNESSES>/.test(raw)
      && /<TASKS>[\s\S]*?<\/TASKS>/.test(raw);

    if (mustGeneratePrograms && hasAnyProgramsBlock && finalProgramsCount < MIN_GENERATED_PROGRAMS) {
      // Exhausted all 4 attempts still short of the generated-school minimum for a
      // Branch B (recommended, not candidate-named) portfolio. Shipping the
      // real, if short, portfolio beats discarding it for a generic
      // non-answer — but this must never happen silently.
      console.warn(`[AdvisorAgent] Shipping a short portfolio (${finalProgramsCount}/${MIN_GENERATED_PROGRAMS} minimum) after exhausting all retries.`);
    } else if (claimsPortfolioLive && !hasAnyProgramsBlock) {
      raw = 'I saved your profile. Your next step is to choose one academic or activity priority.';
    }
    if (claimsAnalysisReady && !hasAnalysisBlocks) {
      raw = 'I still need the missing profile details before I can generate accurate scores and school matches.';
    }

    return raw;
  }
}
