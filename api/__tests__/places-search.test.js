import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData, updateManagedUser } from '../../lib/db.js';
import { listForPlaces } from '../../lib/school-places.js';

// Stand-in AI whose new list has no school in Canada either.
let calls = 0;
const found = Array.from({ length: 10 }, (_, i) => ({ name: `New School ${i}`, tier: 'possible', fit: 70, location: 'Boston, USA', programGroup: 'MPP' }));
const ai = createServer((req, res) => {
  req.resume();
  req.on('end', () => {
    calls += 1;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'stand-in', usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: 'end_turn', content: [{ type: 'text', text: `<PROGRAMS>${JSON.stringify(found)}</PROGRAMS> Your list is ready.` }] }));
  });
});
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisor } = await import('../advisor.js');

const programs = Array.from({ length: 10 }, (_, i) => ({ name: `School ${i}`, tier: 'possible', fit: 70, location: 'New York, USA', programGroup: 'MPP' }));
// Canada: not in the school file, so the advisor searches.
const profile = { category: 'Graduate', degree: 'MPP', destination: 'Canada', targetGeography: 'Canada', postMbaGoal: 'Consulting', workYears: 5, currentRole: 'Product manager' };
const cvText = `Here is my CV/background:
Product manager at Northwind Payments since 2020. Led a team of 6 and grew monthly volume by 40%.
BSc Economics, University of Leeds, 2019. GPA 3.6/4.0. GMAT 710.
My goal after the MBA is consulting. I want to study in Canada. My manager will recommend me.`;
const scores = { academic: 70, professional: 70, testScore: 70, overall: 70 };

async function person(t, plan) {
  const user = await createManagedUser({ name: 'Places Person', email: `places-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  if (plan) await updateManagedUser(user.id, { plan });
  await setUserData(user.id, { profile, scores, programs });
  return { user, token: await createSessionToken(user.id) };
}

async function search(token, state) {
  const message = listForPlaces(['Canada']);
  let out;
  const res = { setHeader() {}, status() { return this; }, json(value) { out = value; return this; } };
  await advisor({ method: 'POST', headers: { authorization: `Bearer ${token}` }, query: {}, body: {
    action: 'candidate_message', message, cvText, profileSources: { fileText: cvText }, messages: [{ role: 'user', text: message }], profile: state.profile, scores, programs: state.programs, candidateState: state,
  } }, res);
  return out;
}

for (const plan of [null, 'ai']) {
  test(`the search for schools in the chosen country runs once per list (${plan || 'free'})`, async (t) => {
    const { user, token } = await person(t, plan);
    calls = 0;
    const first = await search(token, { profile, programs, scores });
    assert.ok(calls > 0, first.raw);
    const stored = await getUserData(user.id);
    assert.equal(stored.programs[0].name.startsWith('New School'), true, first.raw);
    assert.ok(stored.profile.placesSearched);
    calls = 0;
    // Neither the new list nor the one it replaced can be searched again.
    for (const list of [stored.programs, programs]) {
      await setUserData(user.id, { ...stored, programs: list });
      const again = await search(token, { profile: stored.profile, programs: list, scores });
      assert.match(again.raw, /already searched for schools in Canada/i);
    }
    assert.equal(calls, 0);
  });
}
