import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createManagedUser, createSessionToken, deleteUser, getUserData, setUserData } from '../../lib/db.js';

// Stand-in AI: `reply` decides by what it is asked. No real model, no real search.
let reply;
const asked = [];
const ai = createServer((req, res) => {
  let raw = '';
  req.on('data', part => { raw += part; });
  req.on('end', () => {
    const body = JSON.parse(raw);
    asked.push(body);
    // The real tools refuse these with a 400, before anything is searched.
    const refused = (body.tools || []).some(tool => tool.user_location || (tool.allowed_domains && tool.blocked_domains));
    const out = refused ? { status: 400 } : reply(body);
    res.statusCode = out.status || 200;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(out.status ? { type: 'error', error: { type: 'api_error', message: 'x' } } : { id: 'm', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', usage: { input_tokens: 5, output_tokens: 5 }, content: Array.isArray(out) ? out : [{ type: 'text', text: JSON.stringify(out) }] }));
  });
});
await new Promise(resolve => ai.listen(0, '127.0.0.1', resolve));
const realFetch = globalThis.fetch;
test.after(() => { globalThis.fetch = realFetch; ai.closeAllConnections(); ai.close(); });
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${ai.address().port}`;
process.env.ANTHROPIC_API_KEY = 'test-placeholder';
let closed = false;
const AD = 'We sell payments. You need fluent Spanish. You will run enterprise deals from start to close and report to the CRO.';
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith('https://boards-api.greenhouse.io/')) return realFetch(url, options);
  if (closed) return new Response('{}', { status: 404 });
  return Response.json({ id: 7, title: 'Sales Director', company_name: 'Acme', absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/7', location: { name: 'London' }, content: AD, first_published: '2026-12-20T00:00:00Z' });
};
const { default: handler } = await import('../assist.js');
// The count for all accounts together is kept between runs on this computer.
const { getStore } = await import('../../lib/store.js');
for (const kind of ['jobs', 'facts']) await getStore().del(`assist-day:${kind}:${new Date().toISOString().slice(0, 10)}`);

const cvText = 'Test Candidate\nHead of sales, Northwind\n• Led a team of 8 and grew sales in Europe\n• Closed deals with banks';
const profile = { category: 'Personal Development', careerWant: 'A step up', careerPlace: 'UK' };
const call = async (user, body) => {
  let status = 200;
  let sent;
  const res = { setHeader() {}, status(code) { status = code; return this; }, json(value) { sent = value; return this; } };
  await handler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {}, body }, res);
  return { status, body: sent };
};
let count = 0;
const person = async (t, data = {}) => {
  const user = await createManagedUser({ name: 'Career Person', email: `assist-${Date.now()}-${count += 1}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  await setUserData(user.id, { profile, cvText, ...data });
  return user;
};
const found = [{ type: 'web_search_tool_result', tool_use_id: 's', content: [{ type: 'web_search_result', url: 'https://job-boards.greenhouse.io/acme/jobs/7', title: 'x' }] }, { type: 'text', text: 'done' }];
const none = [{ type: 'web_search_tool_result', tool_use_id: 's', content: [] }, { type: 'text', text: '{}' }];
const kindOf = body => (!body.tools ? 'match' : body.tools.some(tool => tool.name === 'web_fetch') ? 'web' : body.tools[0].allowed_domains.includes('linkedin.com') ? 'linkedin' : 'boards');
const jobsReply = body => (kindOf(body) === 'boards' ? found : body.tools ? none : { jobs: [{ n: 1, quote: 'Led a team of 8 and grew sales in Europe', why: 'You have led sellers.', missing: 'fluent Spanish' }, { n: 4, quote: 'x', why: 'y' }] });

test('three roles rest on real lines of the CV and are saved', async (t) => {
  const user = await person(t);
  reply = () => ({ roles: [{ title: 'Sales Director', quote: 'Led a team of 8 and grew sales in Europe', why: 'You lead sellers.', gap: 'No P&L yet.' }, { title: 'Made up', quote: 'Won a Nobel prize', why: 'x' }] });
  const { status, body } = await call(user, { action: 'roles', askedAt: 5 });
  assert.equal(status, 200);
  assert.deepEqual(body.planner['career:roles'].items.map(role => role.title), ['Sales Director']);
  assert.equal((await getUserData(user.id)).planner['career:roles'].at, 5);
});

test('a job is shown once its board confirms it, and the search carries nothing personal', async (t) => {
  const user = await person(t);
  asked.length = 0; closed = false; reply = jobsReply;
  const { body } = await call(user, { action: 'jobs', role: 'Sales Director' });
  const [job, ...rest] = body.planner['career:jobs'].items;
  assert.equal(rest.length, 0);
  assert.equal(job.url, 'https://job-boards.greenhouse.io/acme/jobs/7');
  assert.equal(job.missing, 'fluent Spanish');
  assert.equal(job.text, undefined);
  assert.doesNotMatch(JSON.stringify(asked.find(item => item.tools)), /Northwind|Candidate|Career Person/);
  const again = await call(user, { action: 'jobs', role: 'Sales Director' });
  assert.equal(again.status, 403);
  assert.equal(again.body.refused, 'plan');
});

test('a run that finds nothing, or fails, is not counted', async (t) => {
  const user = await person(t);
  closed = true; reply = jobsReply;
  assert.match((await call(user, { action: 'jobs', role: 'Sales Director' })).body.nothing, /no open job/);
  closed = false; reply = () => ({ status: 500 });
  assert.equal((await call(user, { action: 'jobs', role: 'Sales Director' })).status, 502);
  reply = jobsReply;
  assert.ok((await call(user, { action: 'jobs', role: 'Sales Director' })).body.planner);
});

const PAGE = `Head of Sustainability Sales
GreenCo, Tel Aviv, Israel. Posted December 10, 2026.
You will sell ESG advisory services to banks and large companies, lead a small team and report to the CEO. You need fluent Hebrew. Send your CV through the form on this page and we will reply within two weeks. ${'We work with companies on their reporting. '.repeat(4)}`;
const page = (url, text, id = 'f') => ({ type: 'web_fetch_tool_result', tool_use_id: id, content: { type: 'web_fetch_result', url, content: { type: 'document', title: 'Careers', source: { type: 'text', data: text } } } });
const webReply = (url, text = PAGE) => [...none.slice(0, 1), page(url, text), { type: 'text', text: JSON.stringify({ jobs: [{ url, title: 'Head of Sustainability Sales', company: 'GreenCo', place: 'Tel Aviv, Israel' }] }) }];
const LIST = 'https://il.linkedin.com/jobs/sustainability-jobs';
const linkedInReply = [{ type: 'web_search_tool_result', tool_use_id: 's', content: [{ url: LIST, title: '119 Sustainability jobs in Israel (9 new) | LinkedIn' }, { url: 'https://www.linkedin.com/in/someone', title: 'Someone' }] }, { type: 'text', text: JSON.stringify({ urls: [LIST, 'https://www.linkedin.com/in/someone', 'https://www.linkedin.com/jobs/view/1'] }) }];
const match = { jobs: [{ n: 1, quote: 'Closed deals with banks', why: 'You sell to banks.', missing: 'fluent Hebrew' }] };
const israel = { profile: { ...profile, careerPlace: 'Israel' } };

test('a job in Israel is found on the open web, with LinkedIn pages beside it, and can be prepared', async (t) => {
  const user = await person(t, israel);
  const url = 'https://greenco.example.com/careers/12';
  asked.length = 0;
  reply = body => ({ boards: none, web: webReply(url), linkedin: linkedInReply, match })[kindOf(body)];
  const { status, body } = await call(user, { action: 'jobs', role: 'Head of ESG Advisory Sales' });
  assert.equal(status, 200);
  const saved = body.planner['career:jobs'];
  assert.deepEqual(saved.items.map(job => [job.title, job.company, job.url, job.missing]), [['Head of Sustainability Sales', 'GreenCo', url, 'fluent Hebrew']]);
  assert.deepEqual(saved.links, [{ url: LIST, title: 'Sustainability jobs in Israel', site: 'LinkedIn' }]);
  assert.equal(saved.partial, undefined);
  for (const search of asked.filter(item => item.tools)) assert.doesNotMatch(JSON.stringify(search), /Northwind|Candidate|Career Person|banks/);
  reply = () => ({ note: 'I closed deals with banks.', lines: [], questions: [] });
  const made = await call(user, { action: 'prepare', key: saved.items[0].key });
  assert.equal(made.body.planner[`job-app:${saved.items[0].key}`].company, 'GreenCo');
});

test('one search that fails leaves the others, and all three failing is said so', async (t) => {
  const user = await person(t, israel);
  reply = body => ({ boards: { status: 500 }, web: { status: 500 }, linkedin: linkedInReply })[kindOf(body)];
  const { body } = await call(user, { action: 'jobs', role: 'ESG Sales' });
  assert.deepEqual(body.planner['career:jobs'].items, []);
  assert.equal(body.planner['career:jobs'].links.length, 1);
  assert.equal(body.planner['career:jobs'].partial, true);
  // Links alone did not use up the one free search.
  reply = body => ({ boards: none, web: { status: 500 }, linkedin: none })[kindOf(body)];
  assert.equal((await call(user, { action: 'jobs', role: 'ESG Sales' })).status, 502);
  reply = () => none;
  assert.match((await call(user, { action: 'jobs', role: 'ESG Sales' })).body.nothing, /no open job/);
});

test('half a search keeps the free search, and a later one with only links keeps the jobs found', async (t) => {
  const user = await person(t, israel);
  const url = 'https://greenco.example.com/careers/12';
  reply = body => ({ boards: { status: 500 }, web: webReply(url), linkedin: none, match })[kindOf(body)];
  const first = (await call(user, { action: 'jobs', role: 'ESG Sales', askedAt: 5 })).body.planner['career:jobs'];
  assert.equal(first.items.length, 1);
  assert.equal(first.partial, true);
  reply = body => ({ boards: none, web: none, linkedin: linkedInReply })[kindOf(body)];
  const next = (await call(user, { action: 'jobs', role: 'ESG Sales', askedAt: 9 })).body.planner['career:jobs'];
  assert.deepEqual([next.items.length, next.links.length, next.at, next.checked], [1, 1, 9, 5]);
});

test('open jobs that could not be matched are said to be missing', async (t) => {
  const user = await person(t, israel);
  reply = body => ({ boards: none, web: webReply('https://greenco.example.com/careers/12'), linkedin: linkedInReply, match: { status: 500 } })[kindOf(body)];
  const saved = (await call(user, { action: 'jobs', role: 'ESG Sales' })).body.planner['career:jobs'];
  assert.deepEqual([saved.items.length, saved.links.length, saved.partial], [0, 1, true]);
});

test('an application claims nothing that is not in the CV, and works from a pasted ad', async (t) => {
  const user = await person(t);
  let notes = 0;
  reply = () => ({ title: 'Sales Director', company: 'Zeta', note: (notes += 1) === 1 ? 'I grew sales by 300%.' : 'I led a team of 8 and closed deals with banks.', missing: ['fluent Spanish', 'a pilot licence'],
    lines: [{ before: 'Closed deals with banks', after: 'Closed deals with banks across Europe' }, { before: 'Closed deals with banks', after: 'Closed enterprise deals in fluent Spanish' }, { before: 'Flew planes', after: 'Flew' }], questions: [{ q: 'How do you lead?', tip: 'Your team of 8.' }] });
  assert.equal((await call(user, { action: 'prepare', ad: 'short' })).status, 400);
  const { body } = await call(user, { action: 'prepare', ad: `Sales Director. ${AD} ${AD}`, askedAt: 9 });
  const app = body.planner['job-app:pasted:9'];
  assert.equal(notes, 2);
  assert.equal(app.note, 'I led a team of 8 and closed deals with banks.');
  assert.deepEqual(app.lines.map(line => line.after), ['Closed deals with banks across Europe']);
  assert.deepEqual(app.missing, ['fluent Spanish']);
  assert.equal(app.title, 'Sales Director');
  assert.equal(app.company, '');
});

test('a job that closed in the meantime is said so and costs nothing', async (t) => {
  const user = await person(t, { planner: { 'career:jobs': { at: 1, items: [{ key: 'greenhouse:acme:7', url: 'https://job-boards.greenhouse.io/acme/jobs/7' }] } } });
  closed = true;
  const { status, body } = await call(user, { action: 'prepare', key: 'greenhouse:acme:7' });
  closed = false;
  assert.equal(status, 410);
  assert.match(body.error, /just closed/);
  assert.equal((await call(user, { action: 'prepare', key: 'greenhouse:other:7' })).status, 400);
});

test('CV lines: a rewrite with a new number becomes a question, and its answer may be used', async (t) => {
  const user = await person(t);
  reply = () => ({ lines: [{ line: 'Closed deals with banks', weak: 'No size.', better: 'Closed 40 deals with banks' }] });
  const { body } = await call(user, { action: 'lines' });
  const [item] = body.planner['cv-lines'].items;
  assert.equal(item.better, '');
  assert.ok(item.ask);
  reply = () => ({ better: 'Closed 12 deals with banks' });
  assert.equal((await call(user, { action: 'answer', index: 0, answer: 'It was 12 deals' })).body.planner['cv-lines'].items[0].better, 'Closed 12 deals with banks');
  reply = () => ({ better: 'Closed 99 deals' });
  assert.ok((await getUserData(user.id)).planner['cv-lines'].items[0].better);
});

test('school facts come from an opened official page and are read once for everyone', async (t) => {
  const school = `Tuck ${Date.now()} MBA`;
  const data = { profile: { category: 'Graduate', degree: 'MBA' }, chosenSchools: [school] };
  const user = await person(t, data);
  let runs = 0;
  reply = () => { runs += 1; return [{ type: 'web_fetch_tool_result', tool_use_id: 'f', content: { type: 'web_fetch_result', url: 'https://www.tuck.dartmouth.edu/a', content: { type: 'document', title: school, source: { type: 'text', data: 'Round 1: January 5, 2027' } } } },
    { type: 'text', text: JSON.stringify({ deadlines: [{ label: 'Round 1', date: '2027-01-05', quote: 'Round 1: January 5, 2027' }], fee: [{ quote: '$900' }] }) }]; };
  const { body } = await call(user, { action: 'facts', school });
  assert.equal(body.planner[`facts:${school}`].deadlines[0].date, '2027-01-05');
  assert.equal(body.planner[`facts:${school}`].fee.length, 0);
  assert.ok((await call(await person(t, data), { action: 'facts', school })).body.planner);
  assert.equal(runs, 1);
  assert.equal((await call(user, { action: 'facts', school: 'Not chosen' })).status, 400);
});

test('someone with an earlier direction gets roles', async (t) => {
  const user = await person(t, { profile: { category: 'Personal Development', careerDirection: 'Product management', careerPlace: 'UK' } });
  reply = () => ({ roles: [{ title: 'Product Manager', quote: 'Closed deals with banks', why: 'x' }] });
  assert.equal((await call(user, { action: 'roles' })).status, 200);
});

test('a skill only the ad mentions is taken out of the note', async (t) => {
  const user = await person(t);
  reply = () => ({ title: 'Sales Director', note: 'I led a team of 8. I speak fluent Spanish.', lines: [], questions: [] });
  const { body } = await call(user, { action: 'prepare', ad: `Sales Director. ${AD} ${AD}`, askedAt: 7 });
  assert.equal(body.planner['job-app:pasted:7'].note, 'I led a team of 8.');
});

test('work from before a new session is not written into it, and "Not true" is kept', async (t) => {
  const user = await person(t, { sessionId: 'one' });
  const { keepPlanner } = await import('../../lib/keep-review.js');
  assert.equal(await keepPlanner(user.id, { 'career:roles': { at: 1 } }, 'two'), null);
  assert.equal((await getUserData(user.id)).planner?.['career:roles'], undefined);
  await keepPlanner(user.id, { 'cv-lines': { at: 1, items: [], no: ['A'] } }, 'one');
  assert.deepEqual((await keepPlanner(user.id, { 'cv-lines': { at: 2, items: [], no: ['B'] } }, 'one'))['cv-lines'].no, ['B', 'A']);
});

test('one person cannot use up the searches of everyone', async () => {
  const { useOne } = await import('../../lib/assist/limits.js');
  const user = { id: `tries-${Date.now()}`, plan: 'ai' };
  for (let i = 0; i < 10; i += 1) { const use = await useOne('jobs', user); assert.ok(use.ok); await use.release(); }
  assert.equal((await useOne('jobs', user)).reason, 'busy');
  const staff = { id: `staff-${Date.now()}`, role: 'admin' };
  for (let i = 0; i < 3; i += 1) assert.ok((await useOne('jobs', staff)).ok);
});

test('an unknown action and a signed-out caller are refused', async (t) => {
  const user = await person(t);
  assert.equal((await call(user, { action: 'constructor' })).status, 400);
  let status;
  await handler({ method: 'POST', headers: {}, query: {}, body: {} }, { setHeader() {}, status(code) { status = code; return this; }, json() { return this; } });
  assert.equal(status, 401);
});
