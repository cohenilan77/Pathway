// What is being waited for, shown where the answer will appear, and what to do
// when it did not work. Only true things are ticked.
import React, { useEffect, useState } from 'react';
import { refusedCard } from '../../lib/refusal.js';
import { OkIcon } from '../platform/icons.jsx';
import { isSchoolListRequest } from '../../../lib/candidate-facts.js';

const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function useElapsed(since, running) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!running) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since, running]);
  return since ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
}

const Row = ({ done, children }) => <li data-done={done || undefined}>{done ? <OkIcon /> : <i className="pj-ring" aria-hidden="true" />}<span>{children}</span></li>;

const Card = ({ title, elapsed, children, tone }) => (
  <section className="pj-work" data-tone={tone} data-latest aria-label={title}>
    <p className="pj-work-title"><b role="status">{title}</b>{elapsed >= 10 && <span aria-hidden="true">{clock(elapsed)}</span>}</p>
    {children}
  </section>
);

export default function WorkCard({ work, onRetry, onRestart, onQuestions, onChoose, onPaste, onRest, onStop, onSignIn, onContact }) {
  const [patient, setPatient] = useState(0);
  const running = work?.status === 'running' || work?.status === 'reading';
  const elapsed = useElapsed(work?.startedAt, running);
  if (!work) return null;
  const cv = work.kind === 'cv';
  const essay = work.kind === 'essay';
  const list = !cv && !essay && isSchoolListRequest(work.text || '');
  const slow = elapsed >= 75 && patient !== work.startedAt;

  if (running) {
    return (
      <Card title={cv ? 'Reading your CV' : essay ? 'Reading your draft' : list ? 'Building your school list' : 'Thinking'} elapsed={elapsed}>
        {cv ? (
          <ul>
            {work.fileName && <Row done={work.read}>{work.read ? `Text read from ${work.fileName}` : `Reading ${work.fileName}`}</Row>}
            {work.status === 'running' && <Row done={work.saved}>{work.saved ? 'Your CV is saved' : 'Saving your CV'}</Row>}
            {work.status === 'running' && <Row>Reading your background</Row>}
          </ul>
        ) : <ul><Row>{essay ? 'Writing notes on your draft' : list ? 'Matching schools to your profile' : 'Writing a reply'}</Row></ul>}
        {essay && <p className="pj-quiet-text">You can keep writing. Your text is not changed.</p>}
        {list && elapsed < 30 && <p className="pj-quiet-text">This can take a few minutes.</p>}
        {work.cutOff && <p>Only part of your CV was read. Check the result, or paste the rest.</p>}
        {cv && elapsed < 30 && <p className="pj-quiet-text">This can take a minute or more.</p>}
        {elapsed >= 30 && !slow && <p className="pj-quiet-text">{cv && work.saved ? 'Still working. Your CV is saved, so nothing is lost if you reload.' : 'Still working.'}</p>}
        {slow && (
          <>
            <p>Taking longer than usual.</p>
            <div className="pj-row">
              <button type="button" className="pj-btn" onClick={onRestart}>Try again</button>
              <button type="button" className="pj-link" onClick={() => setPatient(work.startedAt)}>Keep waiting</button>
            </div>
          </>
        )}
        {onStop && !slow && <button type="button" className="pj-link" onClick={onStop}>Stop</button>}
      </Card>
    );
  }
  if (work.status === 'cut') {
    return <Card title="This answer was cut short."><div className="pj-row"><button type="button" className="pj-btn" onClick={onRest}>Ask for the rest</button></div></Card>;
  }
  if (work.status === 'refused') {
    const kind = work.kind === 'message' && list ? 'list' : work.kind;
    const { title, text, action } = refusedCard({ ...work, kind });
    const offers = { sign_in: ['Sign in again', onSignIn], contact: ['Contact us', onContact], retry: ['Try again', () => onRetry()], choose: ['Choose your file again', onChoose] };
    const [label, run] = offers[action] || offers.retry;
    return (
      <Card title={title} tone="problem">
        {text && <p>{text}</p>}
        <div className="pj-row"><button type="button" className="pj-btn pj-primary" onClick={run}>{label}</button></div>
      </Card>
    );
  }
  // The read itself failed: the same file may well be read the next time.
  if (work.status === 'unread' && work.file) {
    return (
      <Card title={work.problem} tone="problem">
        <div className="pj-row">
          <button type="button" className="pj-btn pj-primary" onClick={() => onRetry(work.file)}>{work.stopped ? 'Send again' : 'Try again'}</button>
          <button type="button" className="pj-link" onClick={onPaste}>Paste the text</button>
          <button type="button" className="pj-link" onClick={onChoose}>Choose another file</button>
        </div>
      </Card>
    );
  }
  if (work.status === 'unread') {
    return (
      <Card title={work.problem} tone="problem">
        <div className="pj-row">
          <button type="button" className="pj-btn pj-primary" onClick={onChoose}>Choose another file</button>
          <button type="button" className="pj-link" onClick={onQuestions}>Answer a few questions instead</button>
        </div>
      </Card>
    );
  }
  if (essay) {
    return (
      <Card title={work.status === 'stopped' ? 'Stopped. Your draft is unchanged.' : 'The feedback did not come through. Your draft is unchanged.'} tone="problem">
        {work.problem && <p>{work.problem}</p>}
        <div className="pj-row"><button type="button" className="pj-btn pj-primary" onClick={() => onRetry()}>Try again</button></div>
      </Card>
    );
  }
  const title = work.status === 'stopped' ? 'Stopped. Your message is kept.'
    : cv ? `I couldn’t finish reading your CV.${work.saved ? ' It is saved.' : ''}` : list ? 'I couldn’t build your school list. Your profile is saved.' : work.problem || 'Your message did not get a reply. It is kept.';
  return (
    <Card title={title} tone="problem">
      {list && work.problem && <p>{work.problem}</p>}
      <div className="pj-row">
        <button type="button" className="pj-btn pj-primary" onClick={onRetry}>{work.status === 'failed' || cv ? 'Try again' : 'Send again'}</button>
        {cv && <button type="button" className="pj-link" onClick={onChoose}>Choose another file</button>}
        {cv && <button type="button" className="pj-link" onClick={onQuestions}>Answer a few questions instead</button>}
      </div>
    </Card>
  );
}
