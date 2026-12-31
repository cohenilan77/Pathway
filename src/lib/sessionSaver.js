// Saves the candidate's session: waits for a pause in changes, sends one save
// at a time so an older save can never land after a newer one, and reports and
// retries failures instead of hiding them.
//
// Only what changed since the last save the server accepted is sent, so a tab
// with an older copy cannot write it over newer work.
//
// onSaved receives the server's answer and the changes it accepted.
// onStatus receives 'saved' | 'failed' | 'signed-out' | 'too-large'.
// onStale is called when this tab belongs to a session that has been replaced,
// with the typed messages the server never accepted.
import { diffSession, mergeSession, same } from '../../lib/session-merge.js';
import { asTyped, draftKeys, split, valueAt } from '../../lib/draft-versions.js';
import { dropConfirmed, keepTyped } from './unsavedDrafts.js';

// Browsers allow a request to outlive the page only up to 64 KB.
const KEEPALIVE_LIMIT = 60_000;

// Fields a newer server copy may refresh on screen.
const SHARED_FIELDS = ['chat', 'profile', 'scores', 'strengths', 'weaknesses', 'tasks', 'programs', 'chosenSchools', 'essays', 'documents', 'interviews', 'insights', 'essayReviews', 'reminders', 'planner', 'narrative', 'narrativeText', 'narrativeTextUpdatedAt', 'narrativeCoaching', 'strategy'];

export function createSessionSaver({
  fetchImpl = (...args) => fetch(...args),
  onStatus = () => {},
  onSaved = () => {},
  onStale = () => {},
  delayMs = 600,
  retryMs = 15_000,
  timeoutMs = 30_000,
  store = { read: () => null, write: () => {} },
  // Remembers a "New session" the server has not confirmed, past a reload.
  unfinished = () => {},
} = {}) {
  // Tells the server which of two copies of a draft came from this tab.
  const tab = Math.random().toString(36).slice(2, 10);
  let versions = {};
  let resolved = [];
  let last = null;
  let lastStatus = 'saved';
  const report = (status) => { lastStatus = status; onStatus(status); };
  let pending = null;
  let replacement = null; // A "New session" that the server has not accepted yet.
  let timer = null;
  let running = null;
  let current = null;
  // What the server holds, as far as this tab knows.
  let base = {};
  let stateVersion = 0;
  let chatVersion = 0;
  // Per school, the server's wording of this tab's essay where it differs.
  let serverEssay = {};

  const clearTimer = () => { clearTimeout(timer); timer = null; };

  // What the person typed that the server never accepted.
  function unsentMessages(chat) {
    const key = (message) => `${message?.role}|${message?.text}`;
    const held = new Map();
    for (const message of base.chat || []) held.set(key(message), (held.get(key(message)) || 0) + 1);
    return (chat || []).filter((message) => {
      const left = held.get(key(message)) || 0;
      held.set(key(message), left - 1);
      return left <= 0 && message?.role === 'user';
    }).map((message) => message.text).join('\n');
  }

  async function post(job, { onlyIfSmall = false } = {}) {
    const { token, data, reset } = job;
    const { staffEdits, ...fields } = data;
    const changes = reset ? fields : diffSession(base, fields);
    const answering = resolved;
    if (!Object.keys(changes).length && !answering.length) return 'saved';
    const items = store.read()?.items || {};
    const drafts = Object.fromEntries(draftKeys(changes).map((key) => [key, {
      base: items[key]?.base ?? versions[key] ?? 0,
      at: items[key]?.at || Date.now(),
      by: items[key]?.by || tab,
    }]));
    try {
      const body = JSON.stringify({
        partial: true, data: changes, sessionId: fields.sessionId, staffEdits, stateVersion, chatVersion, drafts,
        ...(answering.length ? { resolved: answering } : {}),
        ...(reset ? { reset: true, clear: true, replaces: job.replaces, again: !!job.tried } : {}),
      });
      if (reset) job.tried = true;
      const small = new TextEncoder().encode(body).length < KEEPALIVE_LIMIT;
      if (onlyIfSmall && !small) return 'failed';
      const res = await fetchImpl('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body,
        ...(small ? { keepalive: true } : {}),
        // A save that never answers is a failed one, and is sent again.
        ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
      });
      if (res.ok) {
        const answer = await res.json?.().catch(() => null);
        if (reset) unfinished(null);
        if (answer?.stale) { const unsent = unsentMessages(fields.chat); store.write(null); onStale({ unsent }); return 'stale'; }
        resolved = resolved.filter((entry) => !answering.includes(entry));
        Object.assign(versions, answer?.draftVersions);
        store.write(dropConfirmed(store.read(), changes));
        if (reset) base = { ...fields };
        else for (const field of Object.keys(changes)) base[field] = fields[field];
        for (const school of Object.keys(changes.essays || {})) {
          if (answer?.translated?.[school] !== undefined) serverEssay[school] = answer.translated[school];
          else delete serverEssay[school];
        }
        if (!answer?.latest) {
          if (answer?.stateVersion !== undefined) stateVersion = answer.stateVersion;
          // Only a tab that just sent the chat knows it matches the server's.
          if (answer?.chatVersion !== undefined && (reset || 'chat' in changes)) chatVersion = answer.chatVersion;
        }
        onSaved(answer, token, changes);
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
    while (replacement || pending) {
      const job = replacement || pending;
      current = job;
      if (job === pending) pending = null;
      status = await post(job);
      if (status === 'stale') { pending = null; replacement = null; return status; }
      if (status === 'saved') {
        if (replacement === job) replacement = null;
        continue;
      }
      if (pending && !job.reset) continue; // A newer version is waiting; try that instead.
      if (job.cancelled) {
        if (replacement || pending) continue; // "New session" replaced it; send that.
        return status;
      }
      if (!job.reset) pending = job;
      if (status === 'failed') {
        clearTimer();
        timer = setTimeout(run, retryMs);
      }
      break;
    }
    report(status);
    return status;
  }

  function run() {
    clearTimer();
    if (!running) running = drain().finally(() => { running = null; current = null; });
    return running;
  }

  function cancel() {
    if (current) current.cancelled = true;
    pending = null;
    replacement = null;
    clearTimer();
  }

  return {
    // The session as just loaded from the server.
    setBase(data = {}, restored = null) {
      cancel();
      base = { ...data };
      versions = { ...(data.draftVersions || {}) };
      resolved = [];
      lastStatus = restored ? 'saving' : 'saved';
      stateVersion = Number(data.stateVersion || 0);
      serverEssay = {};
      chatVersion = Number(data.chatVersion || 0);
    },
    stateVersion: () => stateVersion,
    schedule(token, data) {
      pending = { token, data };
      last = pending;
      const { staffEdits, ...fields } = data;
      store.write(keepTyped(store.read(), { base, fields, tab, versions }));
      // Not "saved" until the server says so; a failure stays named until then.
      if (lastStatus !== 'failed' && Object.keys(diffSession(base, fields)).length) report('saving');
      clearTimer();
      timer = setTimeout(run, delayMs);
    },
    // Replace the saved session ("New session"). Retried until it is accepted.
    reset(token, data) {
      cancel();
      if (data.essays === undefined) store.write(null);
      report('saving');
      replacement = { token, data, reset: true, replaces: base.sessionId };
      unfinished({ sessionId: data.sessionId, replaces: base.sessionId });
      return run();
    },
    // Save now. Resolves to the final status; 'saved' when nothing was waiting.
    flush() {
      return pending || replacement || running ? run() : Promise.resolve('saved');
    },
    // The page is being hidden or closed: do not wait for the save in flight.
    flushOnExit() {
      if (!pending && !replacement) return;
      if (!running) run();
      else if (pending && !replacement) post(pending, { onlyIfSmall: true });
    },
    // Works out what a newer server copy changes on screen. Anything edited in
    // this tab and not yet saved is left alone.
    absorb(server, local = {}, sent = {}) {
      // A translation of this tab's own words reads as those words.
      const latest = asTyped({ ...server, translationOriginals: Object.fromEntries(Object.entries(server?.translationOriginals || {})
        .filter(([key, { from }]) => (key.startsWith('essays.')
          ? base.essays?.[key.slice(7, key.lastIndexOf('.'))]?.[key.slice(key.lastIndexOf('.') + 1)]
          : base[key]) === from)) });
      const mine = diffSession(base, local);
      const unsent = new Set(draftKeys(mine));
      for (const [key, version] of Object.entries(latest.draftVersions || {})) if (!unsent.has(key)) versions[key] = version;
      // Another tab's copy stayed in place of the one just sent.
      const replaced = (key) => !!latest.draftBy?.[key] && latest.draftBy[key] !== tab;
      const accepted = { ...sent };
      for (const key of draftKeys(sent)) {
        if (!replaced(key) || valueAt(sent, key) === undefined) continue;
        const [field, sub] = split(key);
        if (sub === undefined) delete accepted[field];
        else {
          const { [sub]: _gone, ...rest } = accepted[field];
          accepted[field] = rest;
        }
      }
      const updates = {};
      let chatHeld = false;
      // The essay in the editor, against what this tab last knew of it.
      const school = local.essaySchool;
      const own = base.essays?.[school]?.text || '';
      // Compare like with like: the server's copy against what it last held.
      const known = serverEssay[school] ?? own;
      const theirs = school ? latest?.essays?.[school] : null;
      const typed = local.essayText || '';
      const echo = theirs && accepted.essays?.[school];
      if (echo) serverEssay[school] = theirs.text || '';
      else if (theirs && (theirs.text || '') !== known && (theirs.text || '') !== typed) {
        delete serverEssay[school];
        if (!typed || typed === own) updates.editor = { text: theirs.text || '', question: theirs.question || '' };
        else updates.otherDraft = { school, text: theirs.text || '' };
      }
      for (const field of SHARED_FIELDS) {
        if (latest?.[field] === undefined) continue;
        if (field === 'chat') {
          if ('chat' in mine && !same(local.chat, latest.chat)) { chatHeld = true; continue; }
          if (!same(local.chat, latest.chat)) updates.chat = latest.chat;
          base.chat = latest.chat;
          continue;
        }
        // Keep what was just sent: the server may hold a translation of it.
        let held = { [field]: latest[field] };
        if (field in accepted) held = mergeSession(held, { [field]: accepted[field] });
        base[field] = held[field];
        const shown = field in mine ? mergeSession(held, { [field]: mine[field] }) : held;
        if (!same(local[field], shown[field])) updates[field] = shown[field];
      }
      stateVersion = Number(latest?.stateVersion || 0);
      if (!chatHeld) chatVersion = Number(latest?.chatVersion || 0);
      return updates;
    },
    // The student chose between two copies of a draft.
    resolve(key, id) {
      resolved = [...resolved, { key, id }];
      // Anything waiting carries the choice; otherwise it goes on its own.
      if (!pending && last) pending = { token: last.token, data: { sessionId: last.data.sessionId, staffEdits: last.data.staffEdits } };
      report('saving');
      return run();
    },
    // Signing out: nothing of theirs stays on this device.
    forget() {
      cancel();
      store.write(null);
    },
    // Drop anything not yet sent.
    cancel,
  };
}
