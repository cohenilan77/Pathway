import test from 'node:test';
import assert from 'node:assert/strict';
import { repairProgramsInRaw } from '../program-extract.js';
import { AdvisorAgent } from '../agents/sub/AdvisorAgent.js';
import { normalizeProgramList } from '../program-normalizer.js';
import { enforceProgramFormatInRaw } from '../program-format.js';

const list = Array.from({ length: 10 }, (_, i) => ({ name: `School ${i + 1} MBA`, fit: 60, tier: 'possible', location: 'USA', why: 'Strong {fit} with "goals"' }));
const json = JSON.stringify(list);
const count = (raw) => new AdvisorAgent().parseProgramsFromRaw(repairProgramsInRaw(raw)).length;

test('the school list survives the ways a model really formats it', () => {
  assert.equal(count(`<PROGRAMS>${json}</PROGRAMS>Ready.`), 10);
  assert.equal(count('Here you go:\n```json\n' + json + '\n```'), 10, 'fenced, no tag');
  assert.equal(count('```json\n' + JSON.stringify({ programs: list }) + '\n```'), 10, 'fenced object, no tag');
  assert.equal(count(`<PROGRAMS>${JSON.stringify({ programs: list })}</PROGRAMS>`), 10, 'object wrapper');
  assert.equal(count(`<PROGRAMS>${json.replace(/\]$/, ',]')}</PROGRAMS>`), 10, 'trailing comma');
  assert.equal(count(`<PROGRAMS>${json.replace('Strong {fit}', 'Strong\n{fit}')}</PROGRAMS>`), 10, 'line break in text');
  assert.equal(count(`<PROGRAMS>${json.slice(0, -40)}`), 9, 'cut off: complete schools are kept');
  assert.equal(count(`<PROGRAMS>{"programs":${json.slice(0, -40)}`), 9, 'cut off inside a wrapper');
});

test('text around the list is kept, and ordinary replies are untouched', () => {
  assert.match(repairProgramsInRaw(`Hello <PROGRAMS>${json}<TASKS>["a"]</TASKS>Bye`), /^Hello <PROGRAMS>.*<\/PROGRAMS><TASKS>\["a"\]<\/TASKS>Bye$/s);
  for (const text of ['No list here.', '```json\n{"name":"x"}\n```', '<PROGRAMS>sorry</PROGRAMS>']) assert.equal(repairProgramsInRaw(text), text);
});

test('one sentence split by the model is joined without a line break', () => {
  const text = (content) => new AdvisorAgent().extractText({ content });
  assert.equal(text([{ type: 'text', text: 'Wharton is ' }, { type: 'text', text: 'strong.' }]), 'Wharton is strong.');
  assert.equal(text([{ type: 'text', text: 'Let me check.' }, { type: 'server_tool_use' }, { type: 'text', text: 'Done.' }]), 'Let me check.\nDone.');
});

test('a list where no school matches the chosen format is shown instead of an empty one', () => {
  const profile = { category: 'Graduate', degree: 'MBA', programFormat: '2-year full-time' };
  const raw = `<PROGRAMS>${JSON.stringify(list.map(item => ({ ...item, durationYears: 1 })))}</PROGRAMS>`;
  const out = enforceProgramFormatInRaw(raw, profile, [{ role: 'user', text: '2-year MBA full-time' }]);
  assert.equal(count(out), 10);
});

test('loading a saved list again does not change any fit score', () => {
  const gap = { status: 'incomplete' };
  const calibration = { scores: { overall: 60 }, scoreDetails: { a: gap, b: gap, c: gap, d: gap } };
  const once = normalizeProgramList([...list, { name: 'Wharton MBA', programGroup: 'MBA', fit: 60, selectivityScore: 95, acceptanceRate: 12, avgGMAT: 730 }], calibration);
  assert.equal(once.find(item => item.name === 'School 1 MBA').profileFit, 60);
  let again = once;
  for (let i = 0; i < 3; i++) again = normalizeProgramList(JSON.parse(JSON.stringify(again)), calibration);
  assert.deepEqual(again.map(item => [item.name, item.fit, item.tier]), once.map(item => [item.name, item.fit, item.tier]));
});
