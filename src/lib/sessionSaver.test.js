import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionSaver } from './sessionSaver.js';

const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

function harness(statuses = [], options = {}) {
  const sent = [];
  const seen = [];
  const saver = createSessionSaver({
    delayMs: 1,
    retryMs: 10,
    onStatus: (status) => seen.push(status),
    fetchImpl: async (_url, init) => {
      sent.push({ token: init.headers.Authorization, data: JSON.parse(init.body).data });
      await tick(options.latency || 0);
      const status = statuses.length ? statuses.shift() : 200;
      if (status === 'offline') throw new Error('offline');
      return { ok: status === 200, status };
    },
    ...options,
  });
  return { saver, sent, seen };
}

test('groups quick changes and sends only the latest', async () => {
  const { saver, sent } = harness();
  saver.schedule('a', 1); saver.schedule('a', 2);
  assert.equal(await saver.flush(), 'saved');
  assert.deepEqual(sent.map((s) => s.data), [2]);
});

test('never has two saves in flight, so an older one cannot win', async () => {
  const { saver, sent } = harness([], { latency: 10 });
  saver.schedule('a', 1);
  const first = saver.flush();
  await tick(2);
  saver.schedule('a', 2);
  await tick(4);
  assert.deepEqual(sent.map((s) => s.data), [1]);
  await first;
  assert.deepEqual(sent.map((s) => s.data), [1, 2]);
});

test('reports a failure and retries until it is saved', async () => {
  const { saver, sent, seen } = harness(['offline', 500]);
  saver.schedule('a', 1);
  await tick(80);
  assert.deepEqual(seen, ['failed', 'failed', 'saved']);
  assert.deepEqual(sent.map((s) => s.data), [1, 1, 1]);
});

test('reports an ended login without retrying', async () => {
  const { saver, sent, seen } = harness([401]);
  saver.schedule('a', 1);
  await tick(40);
  assert.deepEqual(seen, ['signed-out']);
  assert.equal(sent.length, 1);
});

test('cancel drops waiting and failing saves but not later ones', async () => {
  const { saver, sent } = harness([500], { latency: 10 });
  saver.schedule('a', 1);
  saver.flush();
  await tick(2);
  saver.cancel();
  saver.schedule('b', 2);
  await tick(60);
  assert.deepEqual(sent, [{ token: 'Bearer a', data: 1 }, { token: 'Bearer b', data: 2 }]);
});
