// The MBA chat, end to end through the real /api/advisor handler, with no AI
// available (no API key in tests). This is the exact sequence that used to end
// in "CV saved…" then "The school list needs one more generation pass":
// CV upload → questions → analysis → school list.
import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../advisor.js';
import { createManagedUser, createSessionToken } from '../../lib/db.js';
import { getAgentArchitecture, setAgentArchitecture } from '../../lib/agent-architecture.js';
import { getCandidateKpiSchema } from '../../lib/candidate-kpi-schemas.js';
import { lookupAdmitRate } from '../../lib/known-admit-rates.js';

const CV = `Here is my CV:
Tal Cohen
Senior Product Manager, Wix, Tel Aviv (2020 - Present). Promoted from Product Manager (2017-2020) at Check Point.
Led a team of 8; grew annual recurring revenue by $6M by launching a new pricing tier.
Education: BSc Industrial Engineering, Technion, 2017. GPA 3.5/4.0.
Languages: Hebrew, English.`;

async function session() {
  const user = await createManagedUser({ name: 'Tal', email: `tal-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`, password: 'pw-12345678', allowUnassigned: true });
  return createSessionToken(user.id);
}

function makeChat(token) {
  let state = { profile: { category: 'Graduate', degree: 'MBA — 2-year, full-time', name: 'Tal' }, scores: null, programs: [], insights: {} };
  let messages = [];
  return async function say(text, extras = {}) {
    messages = [...messages, { role: 'user', text }];
    let code = 200; let body;
    const req = {
      method: 'POST', headers: { authorization: `Bearer ${token}` },
      body: { action: 'candidate_message', message: text, messages, profile: state.profile, scores: state.scores, programs: state.programs, ...extras,
        candidateState: { profile: state.profile, scores: state.scores, programs: state.programs, insights: state.insights, ...(extras.profileSources ? { profileSources: extras.profileSources } : {}) } },
    };
    const res = { status(v) { code = v; return this; }, json(v) { body = v; return this; } };
    await handler(req, res);
    const patch = body?.statePatch || {};
    state = { ...state, profile: patch.profile || state.profile, scores: patch.scores || state.scores, programs: patch.programs || state.programs, insights: patch.insights || state.insights };
    messages = [...messages, { role: 'ai', text: String(body?.message || body?.raw || '') }];
    return { code, body, state };
  };
}

test('MBA chat: CV → one question round → analysis → school list, all without the AI', async () => {
  const original = await getAgentArchitecture();
  try {
    await setAgentArchitecture({ mode: 'hybrid', updatedBy: 'test' });
    const say = makeChat(await session());

    // 1. CV upload: answered at once with ONE short round of questions.
    let turn = await say(CV, { profileSources: { fileText: CV } });
    assert.equal(turn.code, 200);
    assert.equal(turn.body.agent, 'AnalysisEngine');
    assert.ok(!turn.state.scores, 'no partial analysis yet');
    assert.match(turn.body.message, /quick answers?/);
    assert.match(turn.body.message, /Where do you want to study/);
    assert.match(turn.body.message, /recommenders/i);
    assert.doesNotMatch(turn.body.message, /School path/i);

    // 2. One reply completes the analysis: answers are credited, nothing is
    //    asked again, and every KPI on the Analysis screen has a value.
    turn = await say('USA. After the MBA I want to lead product strategy at a large tech company. Why MBA: I need general management and finance skills; why now: I have reached the ceiling of the product track. GMAT 710. My recommenders are my direct manager and the VP Product. I mentor at a coding non-profit, weekly for 2 years.');
    assert.equal(turn.code, 200);
    assert.doesNotMatch(turn.body.message, /one more generation pass/i);
    assert.ok(turn.state.scores, 'analysis is produced after one reply');
    assert.match(turn.body.message, /analysis is ready/i);
    for (const [key] of getCandidateKpiSchema(turn.state.profile).kpis) {
      assert.ok(Number.isFinite(turn.state.scores[key]), `${key} must have a value`);
    }
    assert.ok(turn.state.scores.testScore > 55, 'GMAT answer credited');
    assert.ok(turn.state.scores.recommenders > 55, 'recommender answer credited');
    assert.ok(turn.state.scores.goalClarity > 55, 'goal answer credited');

    // 4. Asking for schools returns schools even though the AI is unavailable.
    turn = await say('show me schools');
    assert.equal(turn.code, 200);
    assert.ok(turn.state.programs.length >= 8, 'a school list is returned');
    assert.ok(turn.state.programs.every(p => p.durationYears === 2), 'respects the 2-year full-time choice');
    assert.ok(turn.state.programs.every(p => p.region === 'USA'), 'respects the target country');
    assert.match(turn.body.message, /school list/i);
  } finally {
    await setAgentArchitecture({ mode: original.mode, updatedBy: 'test-restore' });
  }
});

test('MBA chat: a candidate who just says "Continue my analysis." is not asked again and gets a complete analysis', async () => {
  const original = await getAgentArchitecture();
  try {
    await setAgentArchitecture({ mode: 'hybrid', updatedBy: 'test' });
    const say = makeChat(await session());
    await say(CV, { profileSources: { fileText: CV } });
    const turn = await say('Continue my analysis.');
    assert.equal(turn.code, 200);
    assert.doesNotMatch(turn.body.message, /one more generation pass/i);
    assert.match(turn.body.message, /analysis is ready/i);
    for (const [key] of getCandidateKpiSchema(turn.state.profile).kpis) {
      assert.ok(Number.isFinite(turn.state.scores[key]), `${key} must have a value`);
    }
  } finally {
    await setAgentArchitecture({ mode: original.mode, updatedBy: 'test-restore' });
  }
});

test('admit-rate lookup picks the business school, not the parent university', () => {
  assert.equal(lookupAdmitRate('MIT Sloan School of Management').admitRate, 16);
  assert.equal(lookupAdmitRate('NYU Stern School of Business').admitRate, 18);
  assert.equal(lookupAdmitRate('MIT').admitRate, 4);
  assert.equal(lookupAdmitRate('Harvard University').admitRate, 3.6);
});
