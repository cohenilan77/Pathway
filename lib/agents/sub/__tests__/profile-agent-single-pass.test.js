// A CV was read in one model call, then the model was asked to write the same
// profile out again. That second call hit the 60 s limit, the extracted facts
// were discarded, and the candidate's browser gave up before a reply arrived.
import test from 'node:test';
import assert from 'node:assert/strict';

import { ProfileAgent } from '../ProfileAgent.js';
import { AdvisorAgent, claimsPortfolioReady } from '../AdvisorAgent.js';
import { specialistPatch } from '../../../hybrid-coordinator.js';

const toolCall = (updates) => ({
  text: '', stopReason: 'tool_use', usage: {},
  toolUses: [{ type: 'tool_use', id: 't1', name: 'update_profile', input: { updates } }],
  raw: { content: [{ type: 'tool_use', id: 't1', name: 'update_profile', input: { updates } }] },
});

function agentWith(replies) {
  const agent = new ProfileAgent();
  agent.calls = 0;
  agent.execute = async () => replies[agent.calls++];
  agent.handleToolUse = async () => 'saved';
  return agent;
}

test('a CV is read in one model call and its facts reach the profile', async () => {
  const agent = agentWith([toolCall({ currentRole: 'Analyst', missingFields: ['gmat'] })]);
  const result = await agent.parse('c1', 'CV text');
  assert.equal(agent.calls, 1);
  assert.equal(specialistPatch('profile', result).profile.currentRole, 'Analyst');
  assert.deepEqual(JSON.parse(result.text).missingFields, ['gmat']);
});

test('a CV is saved in short form, for graduates and school students', async () => {
  const agent = new ProfileAgent();
  const sent = [];
  agent.execute = async (messages) => { sent.push(messages[0].content); return toolCall({ currentRole: 'Analyst' }); };
  agent.handleToolUse = async () => 'saved';
  await agent.parse('c1', 'CV text');
  await agent.parseUndergrad('c1', 'CV text', 11);
  assert.equal(sent.length, 2);
  for (const content of sent) assert.match(content, /leave out every field the sources do not answer/);
  assert.doesNotMatch(agent.systemPrompt, /even if empty/);
});

test('an empty save does not end the turn', async () => {
  const agent = agentWith([toolCall({}), { text: '{"profile":{"currentRole":"Analyst"}}', stopReason: 'end_turn', toolUses: [], raw: { content: [] } }]);
  const result = await agent.parse('c1', 'CV text');
  assert.equal(agent.calls, 2);
  assert.equal(specialistPatch('profile', result).profile.currentRole, 'Analyst');
});

const READY = 'Your analysis is ready. Do you want me to recommend a school portfolio, or do you already have specific schools? → Recommend my portfolio | I have schools in mind';
const ANALYSIS = `<PROFILE>{"program":"MBA"}</PROFILE><SCORES>{"academic":70}</SCORES><STRENGTHS>["Led a team"]</STRENGTHS><WEAKNESSES>["No test"]</WEAKNESSES><TASKS>["Confirm geography for the school portfolio"]</TASKS>${READY}`;

test('a finished analysis is accepted first time, not mistaken for a school-list claim', async () => {
  assert.equal(claimsPortfolioReady(ANALYSIS), false);
  const agent = new AdvisorAgent();
  let calls = 0;
  agent.createCompletion = async () => { calls += 1; return { content: [{ type: 'text', text: ANALYSIS }], usage: {}, stop_reason: 'end_turn' }; };
  const raw = await agent.chat([{ role: 'user', content: 'Here is my CV' }], { systemPrompt: 'system' });
  assert.equal(calls, 1);
  assert.match(raw, /Your analysis is ready/);
});

test('a false school-list claim is still caught', () => {
  assert.equal(claimsPortfolioReady(`${READY} Your portfolio is ready in the Analysis tab.`), true);
});

test('a CV upload is filed without a model call, then read once', async () => {
  const { HybridCoordinator } = await import('../../../hybrid-coordinator.js');
  const { MainAgent } = await import('../../MainAgent.js');
  const { getStore } = await import('../../../store.js');
  const original = MainAgent.prototype.handle;
  const ran = [];
  MainAgent.prototype.handle = async (id, message, { forcedAgent }) => {
    ran.push(forcedAgent);
    return { agent: forcedAgent, latencyMs: 1, result: { text: '{"profile":{"currentRole":"Analyst"}}' } };
  };
  const candidateId = `cv-single-pass-${Date.now()}`;
  try {
    const result = await new HybridCoordinator().runSpecialistPlan({
      candidateId, message: 'Here is my CV', conversationHistory: [], payload: {},
      candidateState: { profileSources: { combinedOriginal: 'Full CV text' } },
      plan: ['document', 'profile'], routingMetadata: {},
    });
    assert.deepEqual(ran, ['profile']);
    assert.equal(result.statePatch.profile.currentRole, 'Analyst');
    assert.match(JSON.stringify(await (await import('../../tools/update.js')).getDocuments(candidateId)), /Full CV text/);
  } finally {
    MainAgent.prototype.handle = original;
    await getStore().del?.(`docs:${candidateId}`);
  }
});
