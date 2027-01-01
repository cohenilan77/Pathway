import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';
import { diffSession, mergeSession } from '../../lib/session-merge.js';
import { FIELD_QUESTION } from '../../lib/catalog/program-list.js';
import { placeOf } from '../../lib/exclusions.js';

// Stand-in AI that ignores the exclusion and lists US schools. Nothing leaves
// the machine.
const school = (name, location) => ({ name, location, tier: 'possible', fit: 60, programGroup: 'MSc', studyFormat: 'full-time', durationYears: 2 });
const US = [['Harvard Business School', 'Cambridge, MA'], ['Wharton', 'Philadelphia, PA'], ['Stanford GSB', 'Stanford, CA'], ['Chicago Booth', 'Chicago, IL'], ['Kellogg', 'Evanston, Illinois'], ['Columbia Business School', 'New York, NY, USA'], ['MIT Sloan', 'Cambridge, Massachusetts, United States']].map(([n, l]) => school(n, l));
const ELSEWHERE = [['INSEAD', 'Fontainebleau, France / Singapore'], ['London Business School', 'London, UK'], ['IE Business School', 'Madrid, Spain'], ['IESE', 'Barcelona'], ['HEC Paris', 'Jouy-en-Josas, France'], ['Rotman', 'Toronto, ON'], ['IMD', 'Lausanne, Switzerland'], ['SDA Bocconi', 'Milan, Italy'], ['CEIBS', 'Shanghai, China']].map(([n, l]) => school(n, l));
const UNPLACED = school('Somewhere School', '');
let schools = [...US, ...ELSEWHERE, UNPLACED];
let prompts = [];
const ai = createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => { body += chunk; });
  req.on('end', () => {
    prompts.push(body);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: `<PROGRAMS>${JSON.stringify(schools)}</PROGRAMS>Your recommended programs are ready.` }] }));
  });
});
await new Promise((resolve) => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisor } = await import('../advisor.js');

const WHERE = 'Where do you want to study? → USA | UK | Europe | Open to anywhere';
const base = { category: 'Graduate', degree: 'MSc', postMbaGoal: 'Product or tech', workYears: 6, gpa: 3.6, gmat: 700, academic: 'GPA 3.6', currentRole: 'Product manager', leadershipEvidence: ['Led a team of 8'], achievementsImpact: ['Grew revenue 30%'], careerProgression: ['Analyst to manager'], schoolChoice: 'recommendations' };
const scores = { overall: 70, gpa: 70, gmat: 70, professional: 70, leadership: 70 };

async function candidate(t, profile = base, programs) {
  const user = await createManagedUser({ name: 'Where Person', email: `where-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', plan: 'ai', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, { profile, scores, ...(programs ? { programs } : {}) });
  // No subject was given when asked, so these lists come from the model.
  const messages = profile.specialism ? [] : [{ role: 'ai', text: FIELD_QUESTION }, { role: 'user', text: 'Skip' }];
  const say = async (message, after) => {
    if (after) messages.push({ role: 'ai', text: after });
    messages.push({ role: 'user', text: message });
    const state = await getUserData(user.id);
    let body; let code = 200;
    const res = { setHeader() {}, status(value) { code = value; return this; }, json(value) { body = value; return this; }, end() { return this; } };
    await advisor({ method: 'POST', query: {}, headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, body: { message, messages: [...messages], profile: state.profile, scores: state.scores, programs: state.programs, candidateState: { profile: state.profile, scores: state.scores, programs: state.programs } } }, res);
    assert.equal(code, 200, JSON.stringify(body));
    const raw = String(body.raw || body.message);
    messages.push({ role: 'ai', text: raw.replace(/<([A-Z_]+)>[\s\S]*?<\/\1>/g, '') });
    const sent = raw.match(/<PROGRAMS>([\s\S]*?)<\/PROGRAMS>/);
    return { body, raw, sent: sent ? JSON.parse(sent[1]).map((item) => item.name) : [], saved: await getUserData(user.id) };
  };
  return { say };
}

const inTheUS = (names) => names.filter((name) => US.some((item) => item.name === name));

test('"anywhere but the US" holds whatever the model lists', async (t) => {
  const { say } = await candidate(t);
  const answered = await say('Anywhere but the US', WHERE);
  assert.deepEqual(answered.saved.profile.excludedCountries, ['USA']);
  assert.equal(answered.saved.profile.destination, 'Anywhere except USA');
  prompts = [];
  const listed = await say('Recommend schools for me');
  assert.match(prompts.join(' '), /EXCLUDED COUNTRIES[^"]*not a target[^"]*USA/);
  assert.deepEqual(inTheUS(listed.sent), []);
  assert.deepEqual(inTheUS(listed.saved.programs.map((item) => item.name)), []);
  assert.deepEqual(inTheUS((listed.body.statePatch.programs || []).map((item) => item.name)), []);
  assert.equal(listed.saved.programs.length, ELSEWHERE.length);
  assert.ok(!listed.saved.programs.some((item) => item.name === 'Somewhere School'), 'an unplaced school cannot be checked');
  assert.deepEqual(listed.saved.profile.excludedCountries, ['USA']);

  const lifted = await say('Actually, the US is fine');
  assert.deepEqual(lifted.saved.profile.excludedCountries, []);
  assert.equal(lifted.saved.profile.destination, 'Global');
  const again = await say('Recommend schools for me');
  assert.ok(inTheUS(again.saved.programs.map((item) => item.name)).length > 0);
});

test('a list from the school file holds an exclusion too, with no model call', async (t) => {
  const { say } = await candidate(t, { ...base, degree: 'MPP', specialism: 'Public policy' });
  await say('Anywhere but the US', WHERE);
  prompts = [];
  const { saved } = await say('Recommend schools for me');
  assert.ok(saved.programs.length >= 6);
  assert.ok(saved.programs.every((item) => placeOf(item, ['USA']) === 'outside'), JSON.stringify(saved.programs.map((item) => item.location)));
  assert.ok(!prompts.some((prompt) => prompt.includes('EXCLUDED COUNTRIES')));
});

test('too few schools outside the excluded country is said plainly', async (t) => {
  t.after(() => { schools = [...US, ...ELSEWHERE, UNPLACED]; });
  schools = [...US, ...ELSEWHERE.slice(0, 2)];
  const short = await candidate(t);
  await short.say('Anywhere but the US', WHERE);
  const few = await short.say('Recommend schools for me');
  assert.deepEqual(few.sent, ['INSEAD', 'London Business School']);
  assert.match(few.raw, /left out 7 schools in the US, as you asked\. Only 2 schools/);

  schools = US;
  const none = await candidate(t);
  await none.say('Anywhere but the US', WHERE);
  const nothing = await none.say('Recommend schools for me');
  assert.deepEqual(nothing.sent, []);
  assert.deepEqual(nothing.saved.programs || [], []);
  assert.match(nothing.raw, /Every school on that list was in the US/);
  assert.doesNotMatch(nothing.raw, /programs are ready/);
});

test('a profile without the field keeps every school', async (t) => {
  const { say } = await candidate(t, { ...base, destination: 'Global', targetCountries: ['Global'] });
  const listed = await say('Recommend schools for me');
  assert.equal(inTheUS(listed.saved.programs.map((item) => item.name)).length, US.length);
  assert.equal(listed.saved.profile.excludedCountries, undefined);
});

test('the field survives the session merge, including being cleared', () => {
  const stored = { profile: { name: 'A', excludedCountries: ['USA'] } };
  const added = mergeSession({ profile: { name: 'A' } }, diffSession({ profile: { name: 'A' } }, stored));
  assert.deepEqual(added.profile.excludedCountries, ['USA']);
  const cleared = mergeSession(stored, diffSession(stored, { profile: { name: 'A', excludedCountries: [] } }));
  assert.deepEqual(cleared.profile.excludedCountries, []);
  const untouched = mergeSession(stored, diffSession(stored, { profile: { name: 'B', excludedCountries: ['USA'] } }));
  assert.deepEqual(untouched.profile.excludedCountries, ['USA']);
});

test('the list instructions never read an exclusion as "only that country", and the app keeps the field', () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
  for (const path of ['api/chat.js', 'lib/agents/sub/MatchingAgent.js']) assert.match(read(path), /never read an exclusion as "only that country"/, path);
  assert.match(read('src/App.jsx'), /typedPatch\.profile\?\.excludedCountries \?\? requestProfile\?\.excludedCountries/);
});

test('an exclusion said at any later point is saved and held by the next list', async (t) => {
  const { say } = await candidate(t, { ...base, destination: 'Global', targetCountries: ['Global'] });
  const asked = await say('why no US schools?');
  assert.equal(asked.saved.profile.excludedCountries, undefined);
  const said = await say('No US schools please', 'Should I recommend them now? → Recommend my portfolio');
  assert.deepEqual(said.saved.profile.excludedCountries, ['USA']);
  assert.equal(said.saved.profile.destination, 'Anywhere except USA');
  const listed = await say('Recommend schools for me');
  assert.deepEqual(inTheUS(listed.saved.programs.map((item) => item.name)), []);
});

test('after exclusions change, a request for a new list builds one', async (t) => {
  t.after(() => { schools = [...US, ...ELSEWHERE, UNPLACED]; });
  const { say } = await candidate(t, { ...base, destination: 'Global', targetCountries: ['Global'] });
  const first = await say('Recommend schools for me');
  assert.ok(inTheUS(first.saved.programs.map((item) => item.name)).length);
  const changed = await say('No US schools please');
  assert.equal(changed.saved.profile.listOutdated, true);
  // Nothing new comes back: the old list is kept, and not offered as a new one.
  schools = [];
  const failed = await say('Give me a new school list');
  assert.doesNotMatch(failed.raw, /Here's your school list again/);
  assert.equal(failed.saved.profile.listOutdated, true);
  schools = ELSEWHERE.map((item) => ({ ...item, name: `${item.name} two` }));
  prompts = [];
  const rebuilt = await say('Give me a new school list');
  assert.ok(prompts.length, 'the model was asked for a list');
  assert.ok(rebuilt.saved.programs.every((item) => item.name.endsWith(' two')), JSON.stringify(rebuilt.saved.programs.map((item) => item.name)));
  assert.equal(rebuilt.saved.profile.listOutdated, false);
});

test('an earlier list is made again from the school file when a new one is asked for', async (t) => {
  const earlier = US.slice(0, 6);
  const undergrad = { category: 'Undergraduate', degree: 'Undergraduate', grade: '12', gpa: 3.3, satScore: 1250, intendedMajor: 'Business', countries: ['USA'] };
  for (const profile of [{ ...base, degree: 'MPP', specialism: 'Public policy' }, undergrad]) {
    const { say } = await candidate(t, profile, earlier);
    prompts = [];
    const { saved } = await say('Build a new list');
    assert.ok(saved.programs.length >= 6, profile.category);
    assert.ok(saved.programs.every((item) => item.sourceTag === 'school_catalog'), profile.category);
    assert.equal(prompts.length, 0);
  }
});

test('what was added to a profile since counts in the new list', async (t) => {
  const undergrad = { category: 'Undergraduate', degree: 'Undergraduate', grade: '12', gpa: 3.3, satScore: 1250, intendedMajor: 'Business', countries: ['USA'] };
  const names = async (profile) => (await (await candidate(t, profile, US.slice(0, 6))).say('Build a new list')).saved.programs.map((item) => item.name);
  const before = await names(undergrad);
  const after = await names({ ...undergrad, courseDifficulty: 'The hardest classes', activities: ['Robotics, 3 years', 'Debate, 2 years'], strongestActivity: 'Robotics, 3 years', leadership: 'Founder of the robotics club', serviceAwards: 'National science award' });
  assert.notDeepEqual(after, before);
});
