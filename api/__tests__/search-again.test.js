import test from 'node:test';
import assert from 'node:assert/strict';
import { honourExclusions } from '../../lib/exclusions.js';

const us = ['Harvard MBA', 'Wharton MBA', 'Booth MBA', 'Kellogg MBA', 'Sloan MBA'].map(name => ({ name, location: 'Boston, USA' }));
const reply = () => ({ raw: `<PROGRAMS>${JSON.stringify(us)}</PROGRAMS>Your list is ready.`, message: 'Your list is ready.', statePatch: { programs: us } });

test('a list wholly in a ruled-out country offers one more search as a button', () => {
  const first = honourExclusions(reply(), { excluded: ['USA'], message: 'Recommend my portfolio' });
  assert.match(first.message, /→ Search again$/);
  assert.doesNotMatch(first.message, /Ask me to search again/);
});

test('after that search it says what to change and offers no third one', () => {
  const first = honourExclusions(reply(), { excluded: ['USA'], message: 'Recommend my portfolio' });
  const second = honourExclusions(reply(), { excluded: ['USA'], message: 'Recommend my portfolio', history: [{ role: 'ai', text: first.message }] });
  assert.match(second.message, /searched again/i);
  assert.match(second.message, /country you want|schools of your own/i);
  assert.match(second.message, /→ I have schools in mind$/);
  assert.doesNotMatch(second.message, /→ Search again/);
});

test('the next step follows the search: once more, then schools of your own', async () => {
  const { nextStep } = await import('../../lib/next-step.js');
  const first = honourExclusions(reply(), { excluded: ['USA'], message: 'Recommend my portfolio' });
  const saved = { profile: { category: 'Graduate', degree: 'MBA', excludedCountries: ['USA'] }, scores: { overall: 70 }, chat: [{ role: 'ai', text: first.message }] };
  assert.equal(nextStep(saved).actionLabel, 'Search again');
  const second = honourExclusions(reply(), { excluded: ['USA'], message: 'Recommend my portfolio', history: saved.chat });
  const after = nextStep({ ...saved, chat: [...saved.chat, { role: 'ai', text: second.message }] });
  assert.equal(after.message, 'I have schools in mind');
  assert.equal(nextStep({ ...saved, profile: { ...saved.profile, excludedCountries: [] } }).actionLabel, 'Show schools');
});

test('a third search of the same kind is answered without the model', async (t) => {
  const { createManagedUser, createSessionToken, deleteUser, setUserData } = await import('../../lib/db.js');
  process.env.ANTHROPIC_API_KEY = 'test-placeholder';
  process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:9';
  const { default: advisorHandler } = await import('../advisor.js');
  const user = await createManagedUser({ name: 'Search Person', email: `search-${Date.now()}@example.test`, password: 'password123', allowUnassigned: true });
  t.after(() => deleteUser(user.id));
  const profile = { category: 'Graduate', degree: 'MBA', excludedCountries: ['USA'] };
  const first = honourExclusions(reply(), { excluded: ['USA'], message: 'Recommend my portfolio' });
  const second = honourExclusions(reply(), { excluded: ['USA'], message: 'Recommend my portfolio', history: [{ role: 'ai', text: first.message }] });
  const chat = [{ role: 'ai', text: first.message }, { role: 'ai', text: second.message }];
  await setUserData(user.id, { profile, chat, scores: { overall: 70 } });
  let body;
  const res = { setHeader() {}, status() { return this; }, json(value) { body = value; return this; } };
  await advisorHandler({ method: 'POST', headers: { authorization: `Bearer ${await createSessionToken(user.id)}` }, query: {},
    body: { message: 'Recommend my portfolio', messages: [...chat, { role: 'user', text: 'Recommend my portfolio' }], profile, candidateState: { profile } } }, res);
  assert.equal(body.agent, 'AccessGate');
  assert.match(body.message, /schools of your own/i);
});
