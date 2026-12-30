import { get } from '@vercel/blob';
import { Readable } from 'stream';
import { canAccessCandidate, getActor } from '../lib/admin.js';
import { getUserById, getUserData, getUserIdByToken } from '../lib/db.js';

function getToken(req) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer (.+)$/);
  return match ? match[1] : null;
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

// A header may only carry plain ASCII, so the real name goes percent-encoded in
// filename* (RFC 5987) beside an ASCII stand-in for old clients.
function contentDisposition(name) {
  const clean = String(typeof name === 'string' && name ? name : 'pathway-document')
    .replace(/\s+/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f/\\?%*:|"<>]/g, '-')
    .replace(/\p{Surrogate}/gu, '')
    .trim();
  // Cut by characters, so an emoji is never split in two.
  const full = Array.from(clean).slice(0, 120).join('') || 'pathway-document';
  const ascii = full.replace(/[^\x20-\x7e]/gu, '_');
  const encoded = encodeURIComponent(full).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

// The storage client puts a pathname into an address as it is, where "#" and "?"
// cut it short and "%" is read as an escape, so those are escaped first.
async function readOriginal(pathname) {
  const options = { access: 'private', useCache: false };
  const escaped = pathname.replace(/%/g, '%25').replace(/#/g, '%23').replace(/\?/g, '%3F');
  const result = await get(escaped, options);
  // A pathname storage handed back already encoded has to be asked for as it is.
  // An encoded dot or slash is never how storage names a file.
  if (result || escaped === pathname || /[#?]|%(2e|2f|5c)/i.test(pathname)) return result;
  return get(pathname, options);
}

async function resolveUserId(req) {
  const url = new URL(req.url, 'http://x');
  const requestedUserId = url.searchParams.get('userId');

  if (requestedUserId) {
    const actor = await getActor(req);
    const candidate = await getUserById(requestedUserId);
    if (!canAccessCandidate(actor, candidate)) return null;
    return requestedUserId;
  }

  const token = getToken(req);
  return getUserIdByToken(token);
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    json(res, 405, { error: 'Method not allowed' });
    return;
  }

  const userId = await resolveUserId(req);
  if (!userId) {
    json(res, req.adminCodeLocked ? 429 : 401, { error: 'Not authorized.' });
    return;
  }

  const data = await getUserData(userId);
  const file = data?.cvFile;
  if (!file?.pathname) {
    json(res, 404, { error: 'Original file not found.' });
    return;
  }

  const result = await readOriginal(file.pathname);
  if (!result || result.statusCode !== 200 || !result.stream) {
    json(res, 404, { error: 'Original file not found.' });
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', result.blob.contentType || file.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', contentDisposition(file.name));
  if (result.blob.size != null) res.setHeader('Content-Length', String(result.blob.size));

  Readable.fromWeb(result.stream).pipe(res);
}
