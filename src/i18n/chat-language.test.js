import test from 'node:test';
import assert from 'node:assert/strict';
import { chatWords, forgetSaid, spokenLanguage } from './chat-language.js';

const pause = ms => new Promise((done) => { setTimeout(done, ms); });
const inside = said => ({ closest: () => ({ hasAttribute: () => said !== null, getAttribute: () => said }) });
const answer = texts => ({ ok: true, status: 200, json: async () => ({ texts }) });
const words = (send, extra = {}) => chatWords({ language: 'Spanish', userId: 'u1', token: 't', send, wait: 1, again: 5, ...extra });

test('the language of a message is told from its own words', () => {
  for (const [text, language] of [
    ['What role do you want right after the MBA?', 'English'], ['¿Qué puesto quieres después del MBA?', 'Spanish'],
    ['Quel poste voulez-vous juste après votre MBA ?', 'French'], ['Que cargo você quer logo depois do seu MBA?', 'Portuguese'],
    ['איזה תפקיד תרצו אחרי ה-MBA?', 'Hebrew'], ['ما الوظيفة التي تريدها بعد MBA؟', 'Arabic'], ['读完 MBA 后你想做什么?', 'Chinese'],
    ['Consulting', ''], ['MBA', ''], ['', ''],
  ]) assert.equal(spokenLanguage(text), language, text);
});

test('an earlier message is asked for once and then shown', async () => {
  forgetSaid();
  const asked = [];
  let drawn = 0;
  const chat = words(async (url, { body }) => { asked.push(JSON.parse(body)); return answer(['Tu nota es buena.']); });
  chat.onArrival(() => { drawn += 1; });
  assert.equal(chat.say(' Your score is good. ', inside('English')), null);
  assert.equal(chat.say('Your score is good.', inside('English')), null);
  await pause(20);
  assert.deepEqual(asked.map(item => [item.language, item.texts]), [['Spanish', ['Your score is good.']]]);
  assert.equal(drawn, 1);
  assert.equal(chat.say(' Your score is good. ', inside('English')), ' Tu nota es buena. ');
  chat.close();
});

test('what is already in the language, typed by the student or outside the chat is not sent', async () => {
  forgetSaid();
  let calls = 0;
  const send = async () => { calls += 1; return answer([]); };
  const chat = words(send);
  chat.say('¿Qué puesto quieres después del MBA?', inside('Spanish'));
  chat.say('Consulting', inside('Spanish'));
  chat.say('Where do you want to study?', inside(null));
  chat.say('Where do you want to study?', { closest: () => null });
  chat.say('3.6 / 4.0', inside('English'));
  const english = words(send, { language: 'English' });
  english.say('Consulting', inside(''));
  await pause(20);
  assert.equal(calls, 0);
  chat.close(); english.close();
});

test('a failed request keeps the original, tries again and then stops', async () => {
  forgetSaid();
  let calls = 0;
  const chat = words(async () => { calls += 1; if (calls === 1) throw new Error('offline'); return answer([null]); });
  chat.say('Your score is good.', inside('English'));
  await pause(60);
  assert.equal(calls, 3);
  assert.equal(chat.say('Your score is good.', inside('English')), null);
  chat.close();
});

test('nothing more is asked for once the server says no, and a late answer never survives a new session', async () => {
  forgetSaid();
  let calls = 0;
  const refused = words(async () => { calls += 1; return { ok: false, status: 429 }; });
  refused.say('Your score is good.', inside('English'));
  await pause(20);
  refused.say('What do you want to do next?', inside('English'));
  await pause(20);
  assert.equal(calls, 1);

  let finish;
  const late = words(() => new Promise((done) => { finish = done; }));
  late.say('Your score is good.', inside('English'));
  await pause(10);
  forgetSaid();
  finish(answer(['Tu nota es buena.']));
  await pause(10);
  assert.equal(late.say('Your score is good.', inside('English')), null);
  late.close();
});
