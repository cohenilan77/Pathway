import crypto from 'crypto';
import { getStore } from '../lib/store.js';
import { publicMessage } from '../lib/user-error.js';
import { findOrCreateOAuthUser, createSessionToken, recordLogin } from '../lib/db.js';
import { MICROSOFT_OFF_MESSAGE, MICROSOFT_SIGN_IN_ENABLED } from '../lib/sign-in-flags.js';

const PROVIDERS = {
  google: {
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    clientIdEnv: ['GOOGLE_CLIENT_ID', 'GOOGLE_ID', 'AUTH_GOOGLE_ID'],
    clientSecretEnv: ['GOOGLE_CLIENT_SECRET', 'GOOGLE_SECRET', 'AUTH_GOOGLE_SECRET'],
    mapUser: (info) => ({ email: info.email, name: info.name }),
    // Only addresses the provider has verified are used.
    isVerified: (info) => String(info.email_verified) === 'true',
  },
  microsoft: {
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    userInfoUrl: 'https://graph.microsoft.com/v1.0/me',
    clientIdEnv: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_ID', 'AUTH_MICROSOFT_ID'],
    clientSecretEnv: ['MICROSOFT_CLIENT_SECRET', 'MICROSOFT_SECRET', 'AUTH_MICROSOFT_SECRET'],
    mapUser: (info) => ({ email: info.mail || info.userPrincipalName, name: info.displayName }),
  },
};

function parseCookies(req) {
  const header = req.headers.cookie || '';
  return header.split(';').reduce((acc, pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return acc;
    acc[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
    return acc;
  }, {});
}

function getRequestUrl(req) {
  return new URL(req.url, `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`);
}

function getOrigin(req) {
  const explicitOrigin =
    process.env.OAUTH_REDIRECT_ORIGIN ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL;
  if (explicitOrigin) {
    const normalized = explicitOrigin.replace(/^https?:\/\//, '').replace(/\/$/, '');
    return normalized.startsWith('http') ? normalized : `https://${normalized}`;
  }
  const proto = req.headers['x-forwarded-proto'] || (req.headers.host?.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${req.headers.host}`;
}

function readEnv(names) {
  for (const name of names) {
    const value = process.env[name];
    if (value) return { value, name };
  }
  return { value: '', name: names[0] };
}

// The browser gets a short-lived code that works together with a cookie set on
// the same browser, and trades it for its session.
const EXCHANGE_COOKIE = 'pw_oauth_exchange';
const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const digest = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

async function exchangeCode(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const code = String(req.body?.code || '');
  const nonce = parseCookies(req)[EXCHANGE_COOKIE];
  const pending = nonce && /^[a-f0-9]{64}$/.test(code)
    ? await getStore().getdel(`oauth-code:${digest(code)}`)
    : null;
  if (!pending || pending.nonce !== digest(nonce)) {
    res.status(401).json({ error: 'Sign-in session expired. Please try again.' });
    return;
  }
  res.setHeader('Set-Cookie', cookie(EXCHANGE_COOKIE, '', 0));
  res.status(200).json({ token: await createSessionToken(pending.userId) });
}

export default async function handler(req, res) {
  if (req.method === 'POST') return exchangeCode(req, res);
  const origin = getOrigin(req);
  const fail = (message) => {
    res.writeHead(302, { Location: `${origin}/?oauth_error=${encodeURIComponent(message)}` });
    res.end();
  };

  try {
    const url = getRequestUrl(req);
    const code = req.query?.code || url.searchParams.get('code');
    const state = req.query?.state || url.searchParams.get('state');
    const error = req.query?.error || url.searchParams.get('error');
    if (error) return fail(String(error));

    const [provider, stateValue] = String(state || '').split(':');
    const config = PROVIDERS[provider];
    if (!config) return fail('Unknown OAuth provider.');
    if (provider === 'microsoft' && !MICROSOFT_SIGN_IN_ENABLED) return fail(MICROSOFT_OFF_MESSAGE);

    const cookies = parseCookies(req);
    if (!stateValue || cookies.pw_oauth_state !== stateValue) {
      return fail('Sign-in session expired — please try again.');
    }

    const { value: clientId, name: clientIdEnv } = readEnv(config.clientIdEnv);
    const { value: clientSecret, name: clientSecretEnv } = readEnv(config.clientSecretEnv);
    if (!clientId || !clientSecret) {
      return fail(`${provider} sign-in is missing ${!clientId ? clientIdEnv : clientSecretEnv}.`);
    }

    const redirectUri = `${origin}/api/oauth-callback`;
    const tokenRes = await fetch(config.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code || ''),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return fail('Could not complete sign-in with this provider.');
    }

    const userInfoRes = await fetch(config.userInfoUrl, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const info = await userInfoRes.json();
    const { email, name } = config.mapUser(info);
    if (!email) return fail('Could not retrieve your email address from this provider.');
    if (config.isVerified && !config.isVerified(info)) {
      return fail('Your email address is not verified with this provider. Verify it there, or sign in with your email and password.');
    }

    const user = await findOrCreateOAuthUser({ email, name, provider });
    if (user.suspended) return fail('This account has been suspended. Please contact support.');
    await recordLogin(user.id);

    const oneTimeCode = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(32).toString('hex');
    await getStore().set(`oauth-code:${digest(oneTimeCode)}`, { userId: user.id, nonce: digest(nonce) }, { ex: 120 });

    res.setHeader('Set-Cookie', [cookie('pw_oauth_state', '', 0), cookie(EXCHANGE_COOKIE, nonce, 120)]);
    res.writeHead(302, { Location: `${origin}/?oauth_code=${oneTimeCode}` });
    res.end();
  } catch (err) {
    fail(publicMessage(err, 'Sign-in failed.'));
  }
}
