import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';
import { PROFILE_QUESTIONS } from '../../lib/profile-questions.js';
import { analysisSummary } from '../../lib/analysis-summary.js';
import { FIELD_QUESTION } from '../../lib/catalog/program-list.js';

// Stand-in AI: a school list for a request for one, a question otherwise.
const rows = ['Cambridge PhD Computational Biology', 'Oxford DPhil Biochemistry', 'Imperial College PhD Bioinformatics', 'UCL PhD Structural Biology', 'Edinburgh PhD Informatics', 'Manchester PhD Biological Sciences']
  .map(name => ({ name, location: 'UK', tier: 'target', fit: 70 }));
let calls = 0;
const ai = createServer((req, res) => {
  let text = '';
  req.on('data', d => { text += d; }).on('end', () => {
    calls += 1;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', usage: {}, content: [{ type: 'text', text: `<PROGRAMS>${JSON.stringify(rows)}</PROGRAMS>Your matched programs are ready.` }] }));
  });
});
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
test.after(() => { ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
const { default: advisorHandler } = await import('../advisor.js');

const cv = `Here is my CV/background:
Test Candidate
EXPERIENCE
Research Assistant, Northwind Labs, 2022 - present. Built a data pipeline used by 3 teams.
EDUCATION
BSc Biology, University of Leeds, 2021.`;

export async function ask(t, degree, category, answers) {
  const user = await createManagedUser({ name: 'Research Person', email: `phd-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  const profile = { category, degree, firstVisit: true };
  const chat = [{ role: 'user', text: cv }];
  for (const [question, answer] of answers) chat.push({ role: 'ai', text: question }, { role: 'user', text: answer });
  chat.push({ role: 'ai', text: 'Should I recommend schools, or do you have some in mind? → Recommend my portfolio | I have schools in mind' }, { role: 'user', text: 'Recommend my portfolio' });
  await setUserData(user.id, { profile, chat, cvText: cv });
  let body;
  const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
  await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {},
    body: { message: 'Recommend my portfolio', messages: chat, profile, candidateState: { profile }, cvText: cv } }, res);
  return { body, saved: await getUserData(user.id) };
}

const doctoral = [['Research field — what field or specialization will your PhD focus on?', 'Computational biology'],
  ['Research interests — what problems or questions do you want to work on?', 'Protein folding'],
  ['Post-PhD goal — academia, industry research, or another direction right after the PhD?', 'Academic research'],
  ['Where do you want to study? → USA | UK | Europe | Open to anywhere', 'UK']];

test('a PhD candidate who asks for schools gets the list, marked provisional, and a result', async (t) => {
  const { body, saved } = await ask(t, 'PhD', 'Postgraduate / Doctoral', doctoral);
  assert.ok(body.statePatch?.programs?.length >= 6, body.message);
  // The field and the country they gave are used, and not asked for again.
  assert.ok(saved.programs.every(item => item.location.endsWith('UK') && item.programGroup === 'PhD'));
  assert.ok(saved.programs.some(item => /biolog/i.test(item.program)), JSON.stringify(saved.programs.map(item => item.program)));
  assert.equal(saved.profile.researchField, 'Computational biology');
  assert.ok(analysisSummary({ scores: saved.scores, profile: saved.profile, cvText: cv, chat: saved.chat }), 'there is a result card');
  assert.ok(saved.profile.listProvisional?.length, 'it says what would firm the list up');
  assert.doesNotMatch(body.message, /Build my school list now/);
});

test('another master’s candidate gets the list too', async (t) => {
  const { body } = await ask(t, 'MSc Data Science', 'Graduate', [['What do you want to do right after the program?', 'Data science'], ['Where do you want to study?', 'UK']]);
  assert.ok(body.statePatch?.programs?.length >= 6, body.message);
  assert.ok(body.statePatch.programs.every(item => item.location.endsWith('UK') && /data/i.test(item.program)));
});

test('the last research question ends in a result card', async (t) => {
  const user = await createManagedUser({ name: 'Research Person', email: `phd-${Date.now()}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  const profile = { category: 'Postgraduate / Doctoral', degree: 'PhD', firstVisit: true };
  const chat = [{ role: 'user', text: cv }];
  const file = [PROFILE_QUESTIONS.gapResearch, PROFILE_QUESTIONS.gapGrades, PROFILE_QUESTIONS.gapProfessors, PROFILE_QUESTIONS.gapPublications].map(item => [item.question, 'Skip']);
  for (const [question, answer] of [...file, ...doctoral]) chat.push({ role: 'ai', text: question }, { role: 'user', text: answer });
  await setUserData(user.id, { profile, chat: chat.slice(0, -1), cvText: cv });
  let body;
  const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
  await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {},
    body: { message: 'UK', messages: chat, profile, candidateState: { profile }, cvText: cv } }, res);
  const saved = await getUserData(user.id);
  assert.match(body.message, /recommend schools/i);
  assert.ok(analysisSummary({ scores: saved.scores, profile: saved.profile, cvText: cv, chat: saved.chat }), 'there is a result card');
});

test('a PhD candidate with nothing but skipped questions still gets the list asked for', async (t) => {
  const skipped = doctoral.map(([question]) => [question, 'Not sure yet']);
  const { body } = await ask(t, 'PhD', 'Postgraduate / Doctoral', skipped);
  assert.equal(body.statePatch?.programs?.length, 6, body.message);
});

test('a list asked for before the research questions gets the first of them, not "try again"', async (t) => {
  const { body } = await ask(t, 'PhD', 'Postgraduate / Doctoral', []);
  assert.doesNotMatch(body.message, /Build my school list now|did not finish/);
  assert.match(body.message, /What field/i);
});

test('a subject that was never given is asked for once, and the answer makes the list', async (t) => {
  const { body, saved } = await ask(t, 'MSc', 'Graduate', [['Where do you want to study?', 'UK']]);
  assert.equal(body.message, FIELD_QUESTION);
  assert.equal(saved.programs?.length || 0, 0);
  const { body: next } = await ask(t, 'MSc', 'Graduate', [['Where do you want to study?', 'UK'], ['Should I recommend schools?', 'Recommend my portfolio'], [FIELD_QUESTION, 'Robotics']]);
  assert.ok(next.statePatch.programs.length >= 6);
  assert.ok(next.statePatch.programs.some(item => /robot/i.test(item.program)));
  calls = 0;
  const { body: skipped } = await ask(t, 'MSc', 'Graduate', [['Where do you want to study?', 'UK'], ['Should I recommend schools?', 'Recommend my portfolio'], [FIELD_QUESTION, 'Not sure yet']]);
  assert.notEqual(skipped.message, FIELD_QUESTION);
  assert.ok(calls > 0);
});
