import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// file-store.js resolves its DB path from process.cwd() at import time, so move
// into a throwaway directory first to keep the developer's .data/devdb.json intact.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pathway-file-store-'));
process.chdir(tmp);
const { fileStore } = await import('../file-store.js');

test('lrange honours Redis start/stop, including negative indexes', async () => {
  for (const v of ['a', 'b', 'c', 'd', 'e']) await fileStore.rpush('list:range', v);
  assert.deepEqual(await fileStore.lrange('list:range', 0, -1), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(await fileStore.lrange('list:range', 0, 1), ['a', 'b']);
  assert.deepEqual(await fileStore.lrange('list:range', 1, 3), ['b', 'c', 'd']);
  assert.deepEqual(await fileStore.lrange('list:range', -2, -1), ['d', 'e']);
  assert.deepEqual(await fileStore.lrange('list:range', 0, 99), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(await fileStore.lrange('list:range', 3, 1), []);
  assert.deepEqual(await fileStore.lrange('list:missing', 0, -1), []);
});

test('lrange without bounds still returns the whole list', async () => {
  await fileStore.rpush('list:nobounds', 'x');
  await fileStore.rpush('list:nobounds', 'y');
  assert.deepEqual(await fileStore.lrange('list:nobounds'), ['x', 'y']);
});

test('lindex returns the element at an index, null when out of range', async () => {
  await fileStore.lpush('list:index', 'old');
  await fileStore.lpush('list:index', 'new');
  assert.equal(await fileStore.lindex('list:index', 0), 'new');
  assert.equal(await fileStore.lindex('list:index', -1), 'old');
  assert.equal(await fileStore.lindex('list:index', 5), null);
  assert.equal(await fileStore.lindex('list:missing', 0), null);
});

test('ltrim keeps the Redis-style inclusive range', async () => {
  for (const v of [1, 2, 3, 4]) await fileStore.rpush('list:trim', v);
  await fileStore.ltrim('list:trim', 0, -2);
  assert.deepEqual(await fileStore.lrange('list:trim', 0, -1), [1, 2, 3]);
  await fileStore.ltrim('list:trim', -2, -1);
  assert.deepEqual(await fileStore.lrange('list:trim', 0, -1), [2, 3]);
});

test('keys matches globs across values, sets and lists, skipping expired keys', async () => {
  await fileStore.set('program:mba-1', { id: 'mba-1' });
  await fileStore.set('program:mba-2', { id: 'mba-2' });
  await fileStore.set('user:1', { id: '1' });
  await fileStore.set('user:1:prefs', {});
  await fileStore.sadd('programs:index', 'mba-1');
  await fileStore.set('program:stale', {}, { ex: 1 });
  const db = JSON.parse(fs.readFileSync(path.join(tmp, '.data', 'devdb.json'), 'utf8'));
  db.expires['program:stale'] = Date.now() - 1000;
  fs.writeFileSync(path.join(tmp, '.data', 'devdb.json'), JSON.stringify(db));

  assert.deepEqual((await fileStore.keys('program:*')).sort(), ['program:mba-1', 'program:mba-2']);
  assert.deepEqual((await fileStore.keys('user:?')).sort(), ['user:1']);
  assert.deepEqual((await fileStore.keys('program?:index')).sort(), ['programs:index']);
  assert.ok((await fileStore.keys('*')).includes('list:range'));
  assert.deepEqual(await fileStore.keys('nothing:*'), []);
});

test('keys treats regex metacharacters in patterns literally', async () => {
  await fileStore.set('a.b', 1);
  await fileStore.set('axb', 1);
  assert.deepEqual(await fileStore.keys('a.b'), ['a.b']);
});
