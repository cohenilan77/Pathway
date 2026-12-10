// An MBA candidate must never see an analysis with empty KPIs. Anything the CV
// does not cover is asked for as a direct question; whatever is still unknown
// after that is scored conservatively. Also: a school-list request shows schools.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { finalizeKpiResponse } from '../advisor.js';
import { inferTrack } from '../../lib/profile-facts.js';
import { getCandidateKpiSchema, resolveCandidateSchemaKey } from '../../lib/candidate-kpi-schemas.js';
import { applyDeterministicKpiToResponse } from '../../lib/deterministic-kpi-response.js';

const CV = `Here is my CV:
David Levy
Senior Process Engineer, Shell, Houston TX (2019 - Present). Promoted from Process Engineer (2016-2019) at ExxonMobil.
Led a team of 6 engineers; delivered $4M annual savings by redesigning a distillation unit.
Education: BSc Chemical Engineering, Texas A&M University, 2016. GPA 3.6/4.0.
Languages: English, Spanish.
I want to study in the USA. After the MBA I want to be a strategy consultant at McKinsey in the energy sector. Why MBA: I need general management skills to move from engineering into strategy. Why now: I have hit the ceiling of the technical track. Please recommend a portfolio.`;

const MBA_KEYS = getCandidateKpiSchema({ category: 'Graduate', degree: 'MBA' }).kpis.map(([key]) => key);

async function converse(turns) {
  let state = { profile: { category: 'Graduate', degree: 'MBA', name: 'David' }, scores: null, messages: [], insights: {}, profileSources: { fileText: CV } };
  const replies = [];
  for (const text of turns) {
    state.messages = [...state.messages, { role: 'user', text }];
    state.message = text;
    const r = await finalizeKpiResponse({ raw: 'ok', message: 'ok', statePatch: { profile: state.profile } }, state, null);
    const p = r.statePatch || {};
    replies.push({ message: String(r.message || r.raw), scores: p.scores, raw: String(r.raw || '') });
    state = { ...state, profile: p.profile || state.profile, scores: p.scores || state.scores, insights: p.insights || state.insights };
    state.messages = [...state.messages, { role: 'ai', text: String(r.message || r.raw) }];
  }
  return replies;
}

test('MBA: gaps in the CV are asked as direct questions before any analysis is shown', async () => {
  const [first] = await converse([CV]);
  assert.equal(first.scores, undefined, 'no partial analysis while questions are open');
  assert.match(first.message, /please answer these/i);
  assert.match(first.message, /standardized test score/i);
  assert.match(first.message, /recommenders/i);
  assert.doesNotMatch(first.message, /activities|volunteering or service work/i, 'never asks about KPIs the MBA track does not score');
});

test('MBA: answers are credited and every KPI on the Analysis screen has a value', async () => {
  const replies = await converse([CV, 'GMAT 720. My recommenders are my direct manager and a VP who supervised my project. I have volunteered weekly at the Houston food bank for 3 years.']);
  const final = replies.at(-1);
  assert.ok(final.scores, 'analysis is produced after the answers');
  for (const key of MBA_KEYS) assert.ok(Number.isFinite(final.scores[key]), `${key} must have a value`);
  assert.ok(final.scores.testScore > 55, 'the GMAT answer is credited');
  assert.ok(final.scores.recommenders > 55, 'the recommender answer is credited');
  assert.ok(final.raw.includes(JSON.stringify(final.scores)), 'the SCORES block in the reply equals the saved scores');
});

test('MBA: a candidate who skips is asked at most twice, then scored conservatively with no empty KPI', async () => {
  const replies = await converse([CV, 'continue', 'skip']);
  assert.equal(replies[1].scores, undefined);
  assert.match(replies[1].message, /I still need these/);
  const final = replies.at(-1);
  for (const key of MBA_KEYS) assert.ok(Number.isFinite(final.scores[key]), `${key} must have a value`);
});

test('scoring and the Analysis screen always resolve a Graduate candidate to the same track', () => {
  for (const degree of ['MBA', 'MBA — 2-year, full-time', 'Master of Business Administration', 'MSc Finance', 'BSc Chemical Engineering', 'LLM', 'Graduate']) {
    for (const selectedCandidateType of [undefined, 'MBA', 'Graduate']) {
      const profile = { category: 'Graduate', degree, candidateFacts: { selectedCandidateType } };
      assert.equal(inferTrack(profile), resolveCandidateSchemaKey(profile), `${degree} / ${selectedCandidateType}`);
      assert.notEqual(resolveCandidateSchemaKey(profile), 'Undergraduate');
    }
  }
});

test('a school-list request that carries a list is not held back by open KPI questions', () => {
  const profile = { category: 'Graduate', degree: 'MBA', gpa: 3.6, workYears: 7, currentRole: 'Senior Engineer', currentCompany: 'Shell',
    achievementsImpact: 'Saved $4M', leadershipEvidence: 'Led 6 engineers', careerProgression: 'Promoted 2019', whyMBA: 'Move to strategy', whyNow: 'Ceiling',
    postMbaGoal: 'Strategy consultant at McKinsey', targetCountries: ['USA'], schoolChoice: 'portfolio' };
  const programs = Array.from({ length: 10 }, (_, i) => ({ name: `School ${i + 1}`, tier: 'possible', fit: 70, location: 'USA' }));
  const r = applyDeterministicKpiToResponse({ raw: 'x', message: 'x', statePatch: { profile, programs } }, {
    candidateState: { profile, scores: { academic: 70 }, message: 'show me schools', messages: [{ role: 'user', text: 'show me schools' }] },
  });
  assert.notEqual(r.metadata?.reason, 'needs_confirmation');
  assert.ok(Array.isArray(r.statePatch.programs) && r.statePatch.programs.length > 0, 'the list survives');
});

test('browser: "show my schools" keeps non-undergraduates in the chat, and Workspace has a Schools tab', () => {
  const app = readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /if \(profile\?\.category === 'Undergraduate'\) setCandTab\('universities'\);/);
  assert.match(app, /if \(typedPatch\.scores\) parsed\.scores = typedPatch\.scores;/);
  const portal = readFileSync(new URL('../../src/components/candidate/CandidatePortal.jsx', import.meta.url), 'utf8');
  assert.match(portal, /GRAD_WORKSPACE_TAB_KEYS = \['analysis', 'universities'/);
  assert.match(portal, /candTab === 'universities' && <Analysis \{\.\.\.props\} focus="schools" \/>/);
});
