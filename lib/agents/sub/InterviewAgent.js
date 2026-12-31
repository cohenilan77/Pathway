import { BaseAgent } from '../BaseAgent.js';
import { getCandidateProfile } from '../tools/search.js';
import { degreeInfo, degreeKey } from '../../degrees.js';

const SYSTEM_PROMPT = `You are a graduate admissions interview coach for Pathway with experience at top programs.

Your role: conduct mock interviews, evaluate answers, and coach candidates.

Interview modes:
1. MOCK: Ask one question at a time, wait for answer, give real-time feedback
2. FEEDBACK: Evaluate a submitted answer and score it
3. PREP: Give strategy and common questions for a specific school

When evaluating answers:
- Score: clarity (0-10), depth (0-10), structure (0-10), fit (0-10)
- Identify the STAR method compliance (Situation, Task, Action, Result)
- Flag filler words, vague language, missing specifics
- Give a model answer example when score < 7

Common question types: behavioral, career goals, why this degree, why this school, leadership, failure.`;

// Narrative Coaching v2 (NARRATIVE_COACHING_V2): once a candidate has locked
// their sharpened narrative pitch via NarrativeCoachAgent, interview answers
// must align with it. Prepended to the message content (InterviewAgent's
// system prompt is a fixed string set at construction, so per-call context
// goes on the request itself rather than the system).
// A saved strategy is told in words, never as an object.
function storyText(story) {
  if (!story || typeof story === 'string') return story || '';
  const goals = story.goals || {};
  return [story.admissionsProposition || story.recommendedStrategy?.thesis || story.paperStory,
    goals.shortTerm && `Next: ${goals.shortTerm}`, goals.longTerm && `Later: ${goals.longTerm}`].filter(Boolean).join(' ');
}

function narrativeContextBlock(story) {
  const narrativeText = storyText(story);
  if (!narrativeText) return '';
  return `CANDIDATE NARRATIVE (source of truth for interview coaching):\n"${narrativeText}"\n\nQuestions, model answers, and feedback must be consistent with this narrative. If the candidate's answer conflicts with it, flag the conflict.\n\n`;
}

const STUDENT_NOTE = `

This candidate is a high school student applying to university for the first time. Judge the answers as a friendly admissions interviewer would judge a 17-year-old: clear, specific, honest and personal. Do not expect work experience. Use only what the answers say. A skipped question lowers the score.
Return only JSON: {"rating": whole number 1-10, "feedback": "two short sentences: what worked, what did not", "nextSteps": ["one short action", "one short action"]}. Plain words, no markdown, no arrows. Most solid answers earn 5-7.`;

const line = value => String(value || '').replace(/[→|<>]/g, ' ').replace(/\s+/g, ' ').trim();
const sentence = value => { const text = line(value); return !text || /[.!?。؟]$/.test(text) ? text : `${text}.`; };

// A score is only ever what the model gave. Anything else is an error, so the last answer can be sent again.
export function readStudentScore(text) {
  const raw = String(text || '');
  const parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  const rating = Math.round(Number(parsed.rating));
  const feedback = sentence(parsed.feedback);
  if (!(rating >= 1 && rating <= 10) || !feedback) throw new Error('The interview score could not be read.');
  return { rating, feedback, nextSteps: (Array.isArray(parsed.nextSteps) ? parsed.nextSteps : []).map(sentence).filter(Boolean).slice(0, 3) };
}

export class InterviewAgent extends BaseAgent {
  constructor() {
    super({ name: 'InterviewAgent', systemPrompt: SYSTEM_PROMPT });
  }

  async startMock(candidateId, school, questionType = 'behavioral', narrativeText) {
    const profile = await getCandidateProfile(candidateId);
    const named = profile?.degree && !/^(?:graduate|other)$/i.test(profile.degree) ? profile.degree : '';
    // A degree outside the table keeps the name the candidate gave it.
    const degree = named && degreeKey(profile) !== 'masters' ? degreeInfo(profile).name : named;
    const program = [degree, 'program'].filter(Boolean).join(' ');
    const messages = [
      {
        role: 'user',
        content: `${narrativeContextBlock(narrativeText)}Start a mock ${questionType} interview for ${school ? `the ${program} at ${school}` : `a ${program}`}. Ask the first question only. Profile context: ${JSON.stringify({ name: profile?.name, background: profile?.workExperience })}`,
      },
    ];
    return this.execute(messages);
  }

  async evaluateAnswer(answer, question, school, narrativeText) {
    const messages = [
      {
        role: 'user',
        content: `${narrativeContextBlock(narrativeText)}Evaluate this interview answer.\n\nSchool: ${school || 'the chosen program'}\nQuestion: ${question}\nAnswer: ${answer}\n\nReturn JSON: { scores: { clarity, depth, structure, fit }, overallScore, strengths, improvements, starCompliance, modelAnswer }`,
      },
    ];
    return this.execute(messages);
  }

  async scoreStudent(pairs, school, language) {
    const written = language && language !== 'English' ? `\nWrite feedback and nextSteps in ${language}.` : '';
    const answer = await this.execute([{
      role: 'user',
      content: `Score this practice interview for ${school || 'a university'}.\n\n${pairs.map(({ question, answer: given }, index) => `${index + 1}. ${question}\nAnswer: ${given.slice(0, 3000)}`).join('\n\n')}`,
    }], { systemNote: `${STUDENT_NOTE}${written}` });
    return { result: readStudentScore(answer.text), usage: answer.usage || null, model: answer.raw?.model || this.model };
  }

  async prepGuide(school, narrativeText) {
    const messages = [
      {
        role: 'user',
        content: `${narrativeContextBlock(narrativeText)}Create an interview prep guide for ${school}. Include: interview format, 10 likely questions, key themes to emphasize, school-specific tips. Be specific to this school's culture and values.`,
      },
    ];
    return this.execute(messages);
  }
}
