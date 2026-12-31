// What a helper is doing, or why it stopped and what to do about it.
import React, { useEffect, useState } from 'react';

const DOING = {
  roles: ['Choosing three roles', 'Reading your background', 'Matching it to real job titles'],
  jobs: ['Looking for open jobs', 'Searching job boards, the web and LinkedIn', 'Opening job pages to check they are still open'],
  prepare: ['Preparing your application', 'Reading the job ad', 'Writing only from your CV'],
  lines: ['Reading your CV', 'Finding the line that holds you back'],
  answer: ['Writing your new line'],
  facts: ['Checking the school’s own pages', 'Dates, essay questions, tests and fee'],
};
const FAILED = { jobs: 'The job search did not finish.', prepare: 'I could not prepare it.', roles: 'I could not suggest roles just now.', lines: 'I could not read it just now.', answer: 'I could not write it just now.', facts: 'I could not check now.' };

export function AssistWait({ work, onRetry, onStop, onPlans, onClose, children }) {
  const [now, setNow] = useState(Date.now());
  const running = work?.status === 'running';
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);
  if (!work) return null;
  if (running) {
    const [title, ...rows] = DOING[work.action];
    const seconds = Math.max(0, Math.floor((now - work.startedAt) / 1000));
    return (
      <section className="pj-work" data-latest aria-label={title}>
        <p className="pj-work-title"><b role="status">{title}</b>{seconds >= 10 && <span aria-hidden="true">{`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}</span>}</p>
        {rows.length > 0 && <ul>{rows.map(row => <li key={row}><i className="pj-ring" aria-hidden="true" /><span>{row}</span></li>)}</ul>}
        <p className="pj-quiet-text">{work.action === 'jobs' ? 'This can take up to 3 minutes.' : work.action === 'facts' ? 'This can take a minute or two.' : 'This can take up to a minute.'}</p>
        <button type="button" className="pj-link" onClick={onStop}>Stop</button>
      </section>
    );
  }
  const plan = work.status === 'plan';
  return (
    <section className="pj-work" data-latest data-tone={plan ? undefined : 'problem'} aria-label="What happened">
      <p className="pj-work-title"><b role="status">{work.text || FAILED[work.action]}</b></p>
      {plan && <p>The AI plan includes more of these.</p>}
      <div className="pj-row">
        {plan ? <button type="button" className="pj-btn pj-primary" onClick={onPlans}>See plans</button>
          : work.status !== 'refused' && <button type="button" className="pj-btn pj-primary" onClick={onRetry}>Try again</button>}
        {children}
        {onClose && <button type="button" className="pj-link" onClick={onClose}>Close</button>}
      </div>
    </section>
  );
}
