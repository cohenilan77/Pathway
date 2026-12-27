import test from 'node:test';
import assert from 'node:assert/strict';
import { looksEnglish, toEnglish } from '../translate.js';

const spanish = 'Trabajé durante cinco años como ingeniero de software en una empresa de Madrid y dirigí un equipo de ocho personas.';
const client = (create) => ({ anthropic: { messages: { create } } });
const reply = (text, stop_reason) => async () => ({ content: [{ text }], stop_reason, usage: {} });

test('recognises English without mistaking other languages for it', () => {
  assert.equal(looksEnglish('I worked for five years at a bank and led the team that built the new lending product from scratch.'), true);
  assert.equal(looksEnglish(spanish), false);
  assert.equal(looksEnglish('עבדתי במשך חמש שנים כמהנדס תוכנה והובלתי צוות של שמונה אנשים'), false);
  assert.equal(looksEnglish('Ich habe fünf Jahre als Ingenieur in Berlin gearbeitet und ein Team von acht Personen geleitet.'), false);
});

test('uses a complete translation', async () => {
  assert.equal(await toEnglish(spanish, 'u', 'c', client(reply('I worked for five years.', 'end_turn'))), 'I worked for five years.');
});

test('keeps the original when the translation is cut off or fails', async () => {
  assert.equal(await toEnglish(spanish, 'u', 'c', client(reply('I worked for', 'max_tokens'))), spanish);
  assert.equal(await toEnglish(spanish, 'u', 'c', client(async () => { throw new Error('overloaded'); })), spanish);
});
