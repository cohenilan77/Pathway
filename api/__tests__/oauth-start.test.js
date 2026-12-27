import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import handler from '../oauth-start.js';

const KEYS = ['GOOGLE_CLIENT_ID', 'GOOGLE_ID', 'AUTH_GOOGLE_ID', 'VERCEL_ENV'];

async function start(env) {
  const saved = Object.fromEntries(KEYS.map(key => [key, process.env[key]]));
  KEYS.forEach(key => delete process.env[key]);
  Object.assign(process.env, env);
  const out = {};
  try {
    await handler(
      { url: '/api/oauth-start?provider=google', query: { provider: 'google' }, headers: { host: 'example.test' } },
      { setHeader() {}, writeHead(status, headers) { Object.assign(out, { status, location: headers.Location }); }, end() {} },
    );
  } finally {
    KEYS.forEach(key => { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; });
  }
  return out;
}

test('without Google settings the person returns to sign-in with a clear message', async () => {
  const { status, location } = await start({ VERCEL_ENV: 'preview' });
  assert.equal(status, 302);
  assert.match(location, /^\/\?oauth_error=/);
  const message = new URL(location, 'https://example.test').searchParams.get('oauth_error');
  assert.match(message, /Google sign-in is not available on this test version/);
  assert.doesNotMatch(message, /CLIENT_ID/);
});

test('with Google settings sign-in still goes to Google', async () => {
  const { status, location } = await start({ GOOGLE_CLIENT_ID: 'test-id' });
  assert.equal(status, 302);
  assert.match(location, /^https:\/\/accounts\.google\.com\//);
});

test('the sign-in page shows the reason a provider sign-in failed', () => {
  const app = readFileSync(new URL('../../src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /setAuthError\(oauthError\); setScreen\('login'\)/);
});
