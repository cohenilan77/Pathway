// One place that notices a "signed out" answer, whichever screen asked. It only
// reports it: nothing is retried and nothing on screen is cleared.
const listeners = new Set();

export const onLoginEnded = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };

// The login a request to our own server carried, or null.
function loginOf(input, init) {
  if (!String(input?.url || input).startsWith('/api/')) return null;
  const headers = init?.headers || {};
  return String(headers.Authorization || headers.authorization || '').match(/^Bearer (.+)$/)?.[1] || null;
}

export function watchLogin(target = globalThis) {
  if (!target.fetch || target.fetch.watchesLogin) return;
  const original = target.fetch.bind(target);
  const watched = async (input, init) => {
    const res = await original(input, init);
    const token = res.status === 401 ? loginOf(input, init) : null;
    if (token) listeners.forEach(listener => listener(token));
    return res;
  };
  watched.watchesLogin = true;
  target.fetch = watched;
}
