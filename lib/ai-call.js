import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

// Every AI call and file read has a time limit and leaves one line when it
// starts and one when it ends. The lines carry no text, names or addresses.

const DEFAULT_CALL_MS = 120_000;
const store = new AsyncLocalStorage();
let sink = (line) => console.log(line);

export const setLogSink = (next) => { sink = next; };

export function requestIdOf(req) {
  const id = String(req?.headers?.['x-request-id'] || '');
  return /^[A-Za-z0-9-]{8,64}$/.test(id) ? id : randomUUID();
}

export const requestContext = () => store.getStore() || null;

// callMs limits each call; budgetMs limits all the calls of one request together.
export function inRequest({ route, id = randomUUID(), kind = 'other', callMs = DEFAULT_CALL_MS, budgetMs = 0 }, run) {
  return store.run({ route, id, kind, callMs, deadlineAt: budgetMs ? Date.now() + budgetMs : 0 }, run);
}

// A handler whose AI calls and file reads are logged under one request id.
export const traced = (route, handler, options = {}) => (req, res) => {
  const outer = requestContext();
  if (outer) return handler(req, res);
  const own = typeof options === 'function' ? options(req) : options;
  return inRequest({ ...own, route, id: requestIdOf(req) }, () => handler(req, res));
};

const write = (entry) => sink(`[ai-call] ${JSON.stringify(entry)}`);

const failureName = (error) => {
  if (/timeout|timed out/i.test(`${error?.constructor?.name} ${error?.message}`)) return 'timeout';
  return String(error?.status || error?.code || error?.constructor?.name || 'error');
};

export async function logged(kind, run) {
  const context = requestContext();
  const entry = { route: context?.route || 'server', kind, id: context?.id || randomUUID() };
  const startedAt = Date.now();
  write({ phase: 'start', ...entry });
  try {
    const result = await run();
    const cut = result?.stop_reason === 'max_tokens';
    // The last call of a request says whether its reply was cut short.
    if (context) context.cutOff = cut;
    write({ phase: 'end', ...entry, ms: Date.now() - startedAt, outcome: cut ? 'cut off' : 'ok' });
    return result;
  } catch (error) {
    write({ phase: 'end', ...entry, ms: Date.now() - startedAt, outcome: failureName(error) });
    throw error;
  }
}

// One attempt, with a limit. A retry is a choice the calling code makes.
export function limited(create) {
  return (params, options = {}) => {
    const context = requestContext();
    return logged(context?.kind || 'other', () => {
      const left = context?.deadlineAt ? context.deadlineAt - Date.now() : Infinity;
      if (left <= 0) return Promise.reject(new Error('The time limit of this request has passed: timeout.'));
      const timeout = Math.min(context?.callMs || DEFAULT_CALL_MS, left);
      return create(params, { maxRetries: 0, timeout, ...options });
    });
  };
}
