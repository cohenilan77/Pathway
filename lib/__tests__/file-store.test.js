import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-store-'));
process.chdir(dir);
const { fileStore: s } = await import('../file-store.js');

test('lrange honours start and stop like Redis', async () => {
  for (const v of ['a', 'b', 'c', 'd']) await s.rpush('l', v);
  assert.deepEqual(await s.lrange('l', 0, -1), ['a', 'b', 'c', 'd']);
  assert.deepEqual(await s.lrange('l', 0, 1), ['a', 'b']);
  assert.deepEqual(await s.lrange('l', -2, -1), ['c', 'd']);
  assert.equal(await s.lindex('l', 0), 'a');
  assert.equal(await s.lindex('l', -1), 'd');
  assert.equal(await s.lindex('l', 9), null);
});

test('incr and expire', async () => {
  assert.equal(await s.incr('n'), 1);
  assert.equal(await s.incr('n'), 2);
  assert.equal(await s.expire('n', 60), 1);
  assert.equal(await s.expire('missing', 60), 0);
});

test('keys matches glob patterns across kv, sets and lists', async () => {
  await s.set('user:1', {});
  await s.set('user:2', {});
  await s.sadd('program:x', 'm');
  assert.deepEqual((await s.keys('user:*')).sort(), ['user:1', 'user:2']);
  assert.deepEqual(await s.keys('program:*'), ['program:x']);
});
