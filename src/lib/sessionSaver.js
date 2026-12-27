// Saves the candidate's session: waits for a pause in changes, sends one save
// at a time so an older save can never land after a newer one, and reports and
// retries failures instead of hiding them.
//
// onSaved receives the server's answer after each successful save.
// onStatus receives 'saved' | 'failed' | 'signed-out' | 'too-large'.
export function createSessionSaver({
  fetchImpl = (...args) => fetch(...args),
  onStatus = () => {},
  onSaved = () => {},
  delayMs = 600,
  retryMs = 15_000,
} = {}) {
  let pending = null;
  let timer = null;
  let running = null;
  let current = null;

  const clearTimer = () => { clearTimeout(timer); timer = null; };

  async function post({ token, data }) {
    try {
      const res = await fetchImpl('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ data }),
      });
      if (res.ok) {
        onSaved(await res.json?.().catch(() => null), token);
        return 'saved';
      }
      if (res.status === 401 || res.status === 403) return 'signed-out';
      if (res.status === 413) return 'too-large';
      return 'failed';
    } catch {
      return 'failed';
    }
  }

  async function drain() {
    let status = 'saved';
    while (pending) {
      const job = pending;
      current = job;
      pending = null;
      status = await post(job);
      if (status === 'saved') continue;
      if (pending) continue; // A newer version is waiting; try that instead.
      if (job.cancelled) return status;
      pending = job;
      if (status === 'failed') {
        clearTimer();
        timer = setTimeout(run, retryMs);
      }
      break;
    }
    onStatus(status);
    return status;
  }

  function run() {
    clearTimer();
    if (!running) running = drain().finally(() => { running = null; current = null; });
    return running;
  }

  return {
    schedule(token, data) {
      pending = { token, data };
      clearTimer();
      timer = setTimeout(run, delayMs);
    },
    // Save now. Resolves to the final status; 'saved' when nothing was waiting.
    flush() {
      return pending || running ? run() : Promise.resolve('saved');
    },
    // Drop anything not yet sent.
    cancel() {
      if (current) current.cancelled = true;
      pending = null;
      clearTimer();
    },
  };
}
