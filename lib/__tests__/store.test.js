import test from 'node:test';
import assert from 'node:assert/strict';

const saved = { ...process.env };

function setEnv(env) {
  for (const k of ['VERCEL', 'KV_REST_API_URL', 'KV_REST_API_TOKEN']) delete process.env[k];
  Object.assign(process.env, env);
}

// getStore() caches its client, so load a fresh module instance per case.
let n = 0;
const freshStore = () => import(`../store.js?case=${n++}`);

test.after(() => { process.env = saved; });

test('refuses to fall back to the file store on Vercel without Redis', async () => {
  setEnv({ VERCEL: '1' });
  const { getStore } = await freshStore();
  assert.throws(() => getStore(), /KV_REST_API_URL and KV_REST_API_TOKEN must be set/);
});

test('uses the file store locally when Redis is not configured', async () => {
  setEnv({});
  const { getStore } = await freshStore();
  const { fileStore } = await import('../file-store.js');
  assert.equal(getStore(), fileStore);
});
