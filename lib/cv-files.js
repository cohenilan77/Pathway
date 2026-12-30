// A candidate's original upload lives in private storage under their own id, so
// a saved session can only ever point at a file that candidate uploaded.
export const uploadPath = (userId, safeName) => `candidate-uploads/${userId}/${Date.now()}-${safeName}`;

// Characters a stored name never gets: path separators, and those that would
// cut or change the address of the file ("#", "?", "%").
const UNSAFE = /[/\\?#%*:|"<>\u0000-\u001f]/g;

export function safeFileName(name, fallback = 'resume.pdf') {
  return String(name || fallback).replace(/\s+/g, ' ').replace(UNSAFE, '-').trim().slice(0, 120) || fallback;
}

function isOwnUpload(userId, pathname) {
  if (typeof pathname !== 'string') return false;
  const prefix = `candidate-uploads/${userId}/`;
  if (!pathname.startsWith(prefix)) return false;
  const name = pathname.slice(prefix.length);
  // The storage service may return the name percent-encoded, so judge both forms.
  let decoded = name;
  try { decoded = decodeURIComponent(name); } catch { /* a literal "%" */ }
  return [name, decoded].every((form) => !/[/\\\u0000-\u001f]/.test(form) && !['', '.', '..'].includes(form.trim()))
    && !/[?#]/.test(name);
}

// The file to keep with a saved session: cleared, the one already stored (which
// covers uploads from before this rule), or a new upload of this candidate's.
export function keptCvFile(userId, incoming, stored) {
  // A file that was read but not stored has no address, so it points nowhere.
  if (!incoming || (typeof incoming === 'object' && !incoming.pathname)) return incoming;
  if (stored?.pathname && incoming.pathname === stored.pathname) return stored;
  return isOwnUpload(userId, incoming.pathname) ? incoming : stored ?? null;
}
