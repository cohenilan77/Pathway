// Runs the helpers behind /api/assist one at a time and says in the chat what
// came of each. Results are kept in `planner`, so a reload loses nothing.
import { useCallback, useEffect, useRef, useState } from 'react';
import { JOBS, LINES, NO_JOBS, ROLES, STOPPED, STOPPED_JOBS, appKey, applications, cardId, cardIn, factsKey, startsWork } from '../../../lib/career-path.js';

const LIMIT_MS = 195_000;
const SAID = {
  roles: () => 'These three roles fit your background. Pick one and I will look for open jobs.',
  jobs: data => (data.checked ? 'I found nothing new I could check. Your earlier jobs are still here.' : !data.items.length ? 'I found no job I could check, but these pages are worth a look.' : data.items.length === 1 ? 'I found 1 open job. It was open when I checked just now.' : `I found ${data.items.length} open jobs. Each one was open when I checked just now.`),
  app: () => 'Your application is ready. Check every word, then send it yourself.',
};

// Where the result of a request is kept, and when it was made.
const madeAt = (planner, action, body = {}) => {
  if (action === 'roles') return planner?.[ROLES]?.at || 0;
  if (action === 'jobs') return (planner?.[JOBS]?.role === body.role && planner[JOBS].at) || 0;
  if (action === 'facts') return planner?.[factsKey(body.school)]?.at || 0;
  if (action === 'prepare') return (body.key ? planner?.[appKey(body.key)]?.at : applications(planner).find(app => app.key.startsWith('pasted:'))?.at) || 0;
  return planner?.[LINES]?.at || 0;
};

// What is running, kept in this tab so that a reload goes on waiting for it.
const PENDING = 'pathway_assist';
const pending = {
  read: () => { try { return JSON.parse(sessionStorage.getItem(PENDING)); } catch { return null; } },
  write: (value) => { try { if (value) sessionStorage.setItem(PENDING, JSON.stringify(value)); else sessionStorage.removeItem(PENDING); } catch { /* private window */ } },
};
const IN_CHAT = ['roles', 'jobs', 'prepare'];

export function useAssist({ token, sessionId, language, planner, savePlanner, refreshSession, chat, setChat, loading, career, profile }) {
  const [work, setWork] = useState(null); // { action, status: running|failed|refused|plan|nothing, startedAt, text, body }
  const running = useRef(null);
  const latest = useRef({});
  const leaving = useRef(false);
  useEffect(() => {
    const go = () => { leaving.current = true; };
    const back = () => { leaving.current = false; };
    window.addEventListener('beforeunload', go);
    window.addEventListener('pagehide', go);
    window.addEventListener('pageshow', back);
    return () => { window.removeEventListener('beforeunload', go); window.removeEventListener('pagehide', go); window.removeEventListener('pageshow', back); };
  }, []);
  latest.current = { planner, savePlanner, refreshSession };

  const run = useCallback(async (action, body = {}, since) => {
    if (running.current || !token) return null;
    const askedAt = since || Date.now();
    const call = new AbortController();
    running.current = call;
    setWork({ action, body, startedAt: askedAt, status: 'running' });
    pending.write({ action, body, askedAt, sessionId });
    const timer = setTimeout(() => call.abort(), LIMIT_MS);
    const end = (next) => { if (running.current === call) { running.current = null; pending.write(null); setWork(next); } };
    const at = () => madeAt(latest.current.planner, action, body);
    const before = since ? 0 : at();
    const arrived = () => (since ? at() >= since : at() > before);
    try {
      if (since && arrived()) { end(null); return latest.current.planner; }
      const post = () => fetch('/api/assist', {
        method: 'POST', signal: call.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...body, action, language, askedAt }),
      });
      // The server works from what is saved, so what was just said is saved first.
      await new Promise(resolve => setTimeout(resolve, 60));
      await latest.current.savePlanner({}).catch(() => {});
      let res = await post();
      let data = await res.json().catch(() => ({}));
      // Something is still running, from before a reload, a stop or in another
      // window. Its result is this one's only when it answers the same request.
      while (res.status === 409 && data.refused === 'working') {
        await new Promise(resolve => setTimeout(resolve, 4000));
        if (call.signal.aborted) throw new Error('stopped');
        await latest.current.refreshSession?.();
        await new Promise(resolve => setTimeout(resolve, 50));
        if (arrived()) { end(null); return latest.current.planner; }
        res = await post();
        data = await res.json().catch(() => ({}));
      }
      if (running.current !== call) return null;
      if (data.nothing) { end({ action, body, status: 'nothing', text: data.nothing }); return null; }
      if (!res.ok || !data.planner) { end({ action, body, status: data.refused === 'plan' ? 'plan' : data.refused ? 'refused' : 'failed', text: data.error || '' }); return null; }
      // It is already saved. A failure here is sent again by the page's own saving.
      latest.current.savePlanner(data.planner).catch(() => {});
      end(null);
      return data.planner;
    } catch {
      // The page is being closed or reloaded: the note stays, to go on from.
      if (leaving.current) return null;
      end({ action, body, status: 'failed', text: '' });
      return null;
    } finally {
      clearTimeout(timer);
    }
  }, [token, sessionId, language]);

  const halt = useCallback(() => {
    const call = running.current;
    running.current = null;
    pending.write(null);
    call?.abort();
    setWork(null);
  }, []);
  // Said in the chat, so that a reload does not start it again.
  const stop = () => {
    const action = work?.action;
    halt();
    if (IN_CHAT.includes(action)) setChat(prev => [...prev, { role: 'ai', channel: 'web', text: action === 'jobs' ? STOPPED_JOBS : STOPPED }]);
  };
  const clear = () => { if (!running.current) setWork(null); };

  // Another account or a new session has nothing to wait for. A reload keeps
  // the note of what was running, so only the call itself is dropped here.
  const session = useRef(sessionId);
  useEffect(() => {
    if (session.current !== sessionId && !loading && running.current) halt();
    session.current = sessionId;
  }, [sessionId, loading, halt]);
  useEffect(() => () => { const call = running.current; running.current = null; call?.abort(); }, [token]);

  // Goes on waiting for what was running before a reload.
  const resumed = useRef(false);
  useEffect(() => {
    if (loading || !token || resumed.current) return;
    resumed.current = true;
    const left = pending.read();
    if (!left) return;
    if (left.sessionId !== sessionId || Date.now() - left.askedAt > LIMIT_MS + 15_000) { pending.write(null); return; }
    run(left.action, left.body, left.askedAt);
  }, [loading, token, sessionId, run]);

  const roles = planner?.[ROLES];
  const jobs = planner?.[JOBS];
  const [app] = applications(planner);
  const inChat = (kind, data) => (chat || []).some(message => String(message.sourceMessageId || '').startsWith(cardId(kind, data.at)));
  const asked = test => (chat || []).some(message => test(String(message.text || '')));
  const fresh = data => Date.now() - data.at < 2 * 86400000;
  // Results asked for in this chat and not said yet. After a new session the
  // earlier ones stay in the Dashboard and are not said again.
  const due = {
    roles: !!roles && !inChat('roles', roles) && fresh(roles) && roles.place === profile?.careerPlace && (!profile?.careerWant || roles.want === profile.careerWant) && asked(text => startsWork(text)?.action === 'roles'),
    jobs: !!jobs && !inChat('jobs', jobs) && fresh(jobs) && asked(text => startsWork(text)?.role === jobs.role),
    app: !!app && !inChat('app', app) && asked(text => text.startsWith('Prepare my application')),
  };

  // Each result is announced once, with its card under the message.
  const say = useCallback((kind, data) => {
    const id = cardId(kind, data.at);
    setChat(prev => (prev.some(message => String(message.sourceMessageId || '').startsWith(id)) ? prev : [...prev, { role: 'ai', channel: 'web', text: SAID[kind](data), sourceMessageId: id }]));
  }, [setChat]);
  useEffect(() => {
    if (loading || !career) return;
    [due.roles && ['roles', roles], due.jobs && ['jobs', jobs], due.app && ['app', app]].filter(Boolean).sort((a, b) => a[1].at - b[1].at).forEach(([kind, data]) => say(kind, data));
  }, [loading, career, due.roles, due.jobs, due.app, roles?.at, jobs?.at, app?.at, say]);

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
    if (!starts || running.current || due.roles || due.jobs) return;
    const mark = `${chat.length}:${last.text}`;
    if (tried.current === mark) return;
    tried.current = mark;
    run(starts.action, starts.role ? { role: starts.role } : {});
  }, [starts?.action, starts?.role, chat?.length, work?.status, due.roles, due.jobs, run]);

  // A notice about something that stopped goes when the conversation moves on.
  const length = chat?.length;
  useEffect(() => { setWork(prev => (prev && prev.status !== 'running' && IN_CHAT.includes(prev.action) && prev.status !== 'nothing' ? null : prev)); }, [length]);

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

  return { work, run, stop, show, cardOf, clear, retry: () => work && run(work.action, work.body) };
}
