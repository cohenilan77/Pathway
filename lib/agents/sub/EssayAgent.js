import { BaseAgent } from '../BaseAgent.js';
import { degreeInfo } from '../../degrees.js';

const SYSTEM_PROMPT = `You are an expert graduate school essay coach for Pathway.

Your role: review, critique, and help draft compelling application essays.

When reviewing:
- Evaluate structure, storytelling, clarity, and authenticity
- Check if the essay answers the prompt fully
- Identify clichés, weak language, and missed opportunities
- Score on: structure (0-10), storytelling (0-10), authenticity (0-10), prompt fit (0-10)
- Give specific, actionable line-level feedback

When drafting:
- Create outlines first before full drafts
- Mirror the candidate's voice — do not make it sound generic
- Respect word limits strictly

Tone: direct and honest. Great essays require honest feedback, not flattery.`;

// Narrative Coaching v2 (NARRATIVE_COACHING_V2): once a candidate has locked
// their sharpened narrative pitch via NarrativeCoachAgent, every essay
// review/draft/revision must be consistent with it. Prepended to the message
// content (EssayAgent's system prompt is a fixed string set at construction,
// so per-call context goes on the request itself rather than the system).
function narrativeContextBlock(narrative) {
  if (!narrative) return '';
  if (typeof narrative === 'string') return `CANDIDATE NARRATIVE (source of truth for all essays):\n"${narrative}"\n\nEvery draft, review, and revision must be consistent with this narrative. If the candidate's request conflicts with it, note the conflict and ask before drifting.\n\n`;
  if (narrative.confirmationStatus !== 'confirmed' || narrative.status !== 'confirmed') {
    return 'STRATEGY GATE: The candidate strategy is not confirmed. Do not draft or rewrite an essay; explain that substantive strategy confirmation is required.\n\n';
  }
  const safe = {
    goals: narrative.goals,
    transition: narrative.transition,
    admissionsProposition: narrative.admissionsProposition,
    recommendedStrategy: narrative.recommendedStrategy,
    emphasisMap: narrative.emphasisMap,
    riskRegister: narrative.riskRegister,
    proofInventory: narrative.proofInventory,
    memoryTag: narrative.memoryTag,
    schoolStrategyCards: narrative.schoolStrategyCards,
  };
  return `CONFIRMED STRATEGY — IMMUTABLE INSTRUCTION SET:\n${JSON.stringify(safe, null, 2)}\n\nDo not change the candidate's goal, invent a narrative, or reclassify the transition. Use the emphasis map, risks, proof, and relevant school card. Adapt school emphasis without changing core identity. Flag contradictions instead of silently rewriting them.\n\n`;
}

export class EssayAgent extends BaseAgent {
  constructor() {
    super({ name: 'EssayAgent', systemPrompt: SYSTEM_PROMPT, maxTokens: 16000 });
  }

  async review(essay, prompt, school, narrativeText, language, facts = {}) {
    const profile = Object.entries(facts.profile || {}).filter(([, value]) => ['string', 'number'].includes(typeof value) && String(value).trim());
    const known = [
      facts.cv ? `CV:\n${String(facts.cv).slice(0, 12000)}` : '',
      profile.length ? `Saved profile:\n${profile.map(([key, value]) => `${key}: ${value}`).join('\n')}` : '',
    ].filter(Boolean).join('\n\n');
    const inLanguage = language && language !== 'English'
      ? `\n\nWrite every JSON string value in ${language}; keep the keys in English. Copy each "line" exactly as it is written in the essay, in the essay's own language.`
      : '';
    const messages = [
      {
        role: 'user',
        content: `${narrativeContextBlock(narrativeText)}Review this essay for ${school || 'a graduate program'}.\n\nPrompt: ${prompt}\n\nEssay:\n${essay}\n\n${known ? `${known}\n\n` : ''}Return JSON: { scores: { structure, storytelling, authenticity, promptFit }, overallScore, strengths, weaknesses, specificFeedback (array of { line, issue, why, suggestion, replacement }), verdict }\n"line" is a passage copied exactly from the essay. "why" is one sentence on what an admissions reader loses because of it. "replacement" is optional: new text that can stand in place of that passage as it is. It may use only facts found in the essay, the CV or the saved profile: no new result, number, name, place or event. If better text needs a detail that is not there, leave "replacement" out and ask for that detail in "suggestion" as a question.${inLanguage}`,
      },
    ];
    return this.execute(messages);
  }

  async draft(prompt, profile, school, wordLimit = 500, narrativeText) {
    const info = degreeInfo(profile);
    const piece = info.doc === 'Essays' ? `${info.name} essay`.trim() : info.doc.toLowerCase();
    const messages = [
      {
        role: 'user',
        content: `${narrativeContextBlock(narrativeText)}Draft this document, a ${piece}, for ${school || 'a graduate program'}.\n\nPrompt: ${prompt}\nWord limit: ${wordLimit}\n\nCandidate background:\n${JSON.stringify(profile, null, 2)}\n\nFirst provide a brief outline, then write the full draft.`,
      },
    ];
    return this.execute(messages);
  }

  async improve(essay, feedback, narrativeText) {
    const messages = [
      {
        role: 'user',
        content: `${narrativeContextBlock(narrativeText)}Rewrite this essay incorporating the following feedback:\n\n${feedback}\n\nOriginal essay:\n${essay}\n\nReturn the improved version only.`,
      },
    ];
    return this.execute(messages);
  }
}
