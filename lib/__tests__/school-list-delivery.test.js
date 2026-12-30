// A finished school list was deleted because the server still wanted to confirm
// score details, and the candidate saw "could not build your school list".
import test from 'node:test';
import assert from 'node:assert/strict';

import { applyDeterministicKpiToResponse } from '../deterministic-kpi-response.js';
import { AdvisorAgent } from '../agents/sub/AdvisorAgent.js';
import { scoringComplete } from '../program-ready-gate.js';

const ASK = 'Generate my complete school list now. I cannot see any schools in Chat or Analysis.';
// Everything required is known; test score, recommenders and community are not.
const profile = {
  category: 'Graduate', degree: 'MBA', gpa: 3.6, workYears: 6, currentRole: 'Manager', currentCompany: 'Acme',
  achievementsImpact: 'Grew revenue 30%', leadershipEvidence: 'Led a team of 8', careerProgression: 'Promoted to manager',
  whyMBA: 'Move into strategy', whyNow: 'Ready now', postMbaGoal: 'Strategy consultant',
};
const programs = Array.from({ length: 12 }, (_, i) => ({ name: `MBA ${i + 1}`, fit: 70, tier: 'possible', programGroup: 'MBA' }));

function reply(message, patch, state = {}) {
  return applyDeterministicKpiToResponse(
    { raw: 'Here.', message: 'Here.', statePatch: patch, metadata: {} },
    { candidateState: { profile, message, messages: [{ role: 'user', text: message }], ...state } },
  );
}

test('details still to confirm do not delete a requested school list', () => {
  assert.equal(reply('Here is my CV', { profile }).metadata.reason, 'needs_confirmation', 'this profile must have details to confirm');
  const listed = reply(ASK, { profile, programs });
  assert.equal(listed.statePatch.programs.length, 12);
  assert.equal(scoringComplete(listed.statePatch), true, 'the app must accept the list');

  const next = reply('Thanks', { profile: listed.statePatch.profile }, { ...listed.statePatch, message: 'Thanks' });
  assert.notEqual(next.metadata.reason, 'needs_confirmation', 'the next turn must not hide the list again');
});

function clustered(systemPrompt) {
  const agent = new AdvisorAgent();
  let calls = 0;
  agent.createCompletion = async () => {
    calls += 1;
    return { content: [{ type: 'text', text: `<PROGRAMS>${JSON.stringify(programs)}</PROGRAMS>Done.` }], usage: {}, stop_reason: 'end_turn' };
  };
  return agent.chat([{ role: 'user', content: ASK }], { systemPrompt }).then(() => calls);
}

test('a list on one level is never asked for again to get a mix: the app sets the levels', async () => {
  assert.equal(await clustered('{"selectedCandidateType":"MBA"}'), 1);
  assert.equal(await clustered('{"selectedCandidateType":"Graduate"}'), 1);
});
