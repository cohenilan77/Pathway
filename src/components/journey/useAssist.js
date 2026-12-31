// Runs the helpers behind /api/assist one at a time and says in the chat what
// came of each. Results are kept in `planner`, so a reload loses nothing.
import { useCallback, useEffect, useRef, useState } from 'react';
import { JOBS, NO_JOBS, ROLES, applications, cardId, cardIn, startsWork } from '../../../lib/career-path.js';

const LIMIT_MS = 195_000;
const SAID = {
  roles: () => 'These three roles fit your background. Pick one and I will look for open jobs.',
  jobs: data => (data.items.length === 1 ? 'I found 1 open job. It was open when I checked just now.' : `I found ${data.items.length} open jobs. Each one was open when I checked just now.`),
  app: () => 'Your application is ready. Check every word, then send it yourself.',
};

export function useAssist({ token, language, planner, savePlanner, refreshSession, chat, setChat, loading, career }) {
  const [work, setWork] = useState(null); // { action, status: running|failed|refused, startedAt, text, body }
  const running = useRef(null);
  const latest = useRef({});
  latest.current = { planner, savePlanner, refreshSession };

  const run = useCallback(async (action, body = {}) => {
    if (running.current || !token) return null;
    const askedAt = Date.now();
    const call = new AbortController();
    running.current = call;
    setWork({ action, body, startedAt: askedAt, status: 'running' });
    const timer = setTimeout(() => call.abort(), LIMIT_MS);
    const end = (next) => { if (running.current === call) { running.current = null; setWork(next); } };
    const newest = () => Math.max(0, ...Object.values(latest.current.planner || {}).map(value => Number(value?.at) || 0));
    const before = newest();
    try {
      const post = () => fetch('/api/assist', {
        method: 'POST', signal: call.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...body, action, language, askedAt }),
      });
      // The server works from what is saved, so what was just said is saved first.
      await new Promise(resolve => setTimeout(resolve, 60));
      await latest.current.savePlanner({}).catch(() => {});
      let res = await post();
      // Started before a reload or in another window: wait for that one.
      while (res.status === 409) {
        await new Promise(resolve => setTimeout(resolve, 4000));
        if (call.signal.aborted) throw new Error('stopped');
        await latest.current.refreshSession?.();
        await new Promise(resolve => setTimeout(resolve, 50));
        if (newest() > before) { end(null); return latest.current.planner; }
        res = await post();
      }
      const data = await res.json().catch(() => ({}));
      if (running.current !== call) return null;
      if (data.nothing) { end({ action, body, status: 'nothing', text: data.nothing }); return null; }
      if (!res.ok || !data.planner) { end({ action, body, status: data.refused === 'plan' ? 'plan' : data.refused ? 'refused' : 'failed', text: data.error || '' }); return null; }
      // It is already saved. A failure here is sent again by the page's own saving.
      latest.current.savePlanner(data.planner).catch(() => {});
      end(null);
      return data.planner;
    } catch {
      end({ action, body, status: 'failed', text: '' });
      return null;
    } finally {
      clearTimeout(timer);
    }
  }, [token, language]);

  const stop = useCallback(() => {
    const call = running.current;
    running.current = null;
    call?.abort();
    setWork(null);
  }, []);
  useEffect(() => () => { const call = running.current; running.current = null; call?.abort(); }, [token]);

  // Each result is announced once, with its card under the message.
  const say = useCallback((kind, data) => {
    const id = cardId(kind, data.at);
    setChat(prev => (prev.some(message => String(message.sourceMessageId || '').startsWith(id)) ? prev : [...prev, { role: 'ai', channel: 'web', text: SAID[kind](data), sourceMessageId: id }]));
  }, [setChat]);
  const roles = planner?.[ROLES];
  const jobs = planner?.[JOBS];
  const [app] = applications(planner);
  useEffect(() => {
    if (loading || !career) return;
    const ready = [roles && ['roles', roles], jobs && ['jobs', jobs], app && ['app', app]].filter(Boolean).sort((a, b) => a[1].at - b[1].at);
    ready.forEach(([kind, data]) => say(kind, data));
  }, [loading, career, roles?.at, jobs?.at, app?.at, say]);

  // An earlier card is brought down to the end, never scrolled up to.
  const show = useCallback((kind, at) => {
    const id = cardId(kind, at);
    setChat(prev => (String(prev.at(-1)?.sourceMessageId || '').startsWith(id) ? prev
      : [...prev, { role: 'ai', channel: 'web', text: 'Here it is again.', sourceMessageId: `${id}-again-${Date.now()}` }]));
  }, [setChat]);

  // The message that says work is starting starts it, also after a reload.
  const last = chat?.at(-1);
  const starts = !loading && career && last?.role === 'ai' ? startsWork(last.text) : null;
  const tried = useRef('');
  useEffect(() => {
    if (!starts || running.current) return;
    const mark = `${chat.length}:${last.text}`;
    if (tried.current === mark) return;
    tried.current = mark;
    run(starts.action, starts.role ? { role: starts.role } : {});
  }, [starts?.action, starts?.role, chat?.length, run]);

  // A search that found nothing is said in the chat, with what can be done next.
  useEffect(() => {
    if (work?.status !== 'nothing' || work.action !== 'jobs') return;
    setWork(null);
    setChat(prev => [...prev, { role: 'ai', channel: 'web', text: NO_JOBS }]);
  }, [work, setChat]);

  // Only the newest message with a card carries it in full.
  const shownAt = new Map();
  if (career) (chat || []).forEach((message, index) => { const found = cardIn(message, planner); if (found?.data) shownAt.set(found.kind, index); });
  const cardOf = message => { const found = cardIn(message, planner); return found?.data && chat[shownAt.get(found.kind)] === message ? found : null; };

  return { work, run, stop, show, cardOf, clear: () => setWork(null), retry: () => work && run(work.action, work.body) };
}
