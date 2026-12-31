// The career path's own cards: three roles, jobs that are open today, and an
// application to check and send. Nothing here sends anything for the person.
import React, { useState } from 'react';
import { linkedInSearch } from '../../../lib/career-path.js';
import { formatDue } from '../../../lib/platform-view.js';

const DAY = 86400000;
const safe = url => (/^https:\/\//.test(url || '') ? url : undefined);
export const Out = ({ href, children, primary, className }) => (safe(href)
  ? <a className={className || `pj-btn${primary ? ' pj-primary' : ''}`} href={safe(href)} target="_blank" rel="noopener noreferrer">{children}</a> : null);

export function Copy({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); } catch { return; }
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  };
  return <button type="button" className="pj-link" onClick={copy}>{done ? 'Copied' : label}</button>;
}

function Roles({ data, busy, onFind, onNone, onStudy }) {
  return (
    <section className="pj-career" aria-label="Three roles for you">
      <h2>Three roles for you</h2>
      <ul>
        {data.items.map(role => (
          <li key={role.title}>
            <h3 translate="no" dir="auto">{role.title}</h3>
            <p dir="auto">{role.why}</p>
            <q dir="auto" translate="no">{role.quote}</q>
            {role.gap && <p className="pj-gap"><b>Main gap</b> <span dir="auto">{role.gap}</span></p>}
            <div className="pj-row">
              <button type="button" className="pj-btn pj-primary" disabled={busy} onClick={() => onFind(role.title)}>Find open jobs</button>
              <Out className="pj-link" href={linkedInSearch(role.title, data.place)}>Search on LinkedIn</Out>
            </div>
          </li>
        ))}
      </ul>
      <div className="pj-row"><button type="button" className="pj-link" disabled={busy} onClick={onNone}>None of these</button><button type="button" className="pj-link" disabled={busy} onClick={onStudy}>I want to study instead</button></div>
    </section>
  );
}

const words = text => ` ${String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

function Jobs({ data, hidden, busy, onPrepare, onNo, onPaste, onFind }) {
  const items = data.items.filter(job => !hidden(job.key));
  const links = data.links || [];
  const near = items.length > 0 && !items.some(job => words(job.title).includes(words(data.role)));
  return (
    <section className="pj-career" aria-label="Open jobs">
      {data.items.length > 0 && <>
        <h2>{`Open jobs, checked ${formatDue(new Date(data.checked || data.at).toISOString().slice(0, 10))}`}</h2>
        {near && <p>{`No exact match for ${data.role}. These are close titles.`}</p>}
        {!items.length && <p>You said no to all of these. Try another role, or paste a job ad you like.</p>}
        <ul>
          {items.map(job => (
            <li key={job.key}>
              <h3 translate="no" dir="auto">{job.title}</h3>
              <p className="pj-where" translate="no" dir="auto">{[job.company, job.place].filter(Boolean).join(' · ')}</p>
              {(job.posted || job.closes || job.site) && (
                <p className="pj-quiet-text">
                  {job.posted && <span>{`Posted ${formatDue(job.posted)}`}</span>}
                  {job.closes && <span>{`Closes ${formatDue(job.closes)}`}</span>}
                  {job.site && <span translate="no" dir="ltr">{job.site}</span>}
                </p>
              )}
              <p dir="auto">{job.why}</p>
              <q dir="auto" translate="no">{job.quote}</q>
              {job.missing && <p className="pj-gap"><b>Not in your CV</b> <span dir="auto" translate="no">{job.missing}</span></p>}
              <div className="pj-row">
                <button type="button" className="pj-btn pj-primary" disabled={busy} onClick={() => onPrepare(job)}>Prepare application</button>
                <Out className="pj-link" href={job.url}>Open job</Out>
                <button type="button" className="pj-link" onClick={() => onNo(job.key)}>Not for me</button>
              </div>
            </li>
          ))}
        </ul>
      </>}
      {links.length > 0 && <>
        <h2>Also on LinkedIn and job sites</h2>
        <p>I have not checked these pages. Open one, pick a job, then paste its ad here.</p>
        <ul className="pj-also">
          {links.map(link => <li key={link.url}><Out className="pj-link" href={link.url}><span translate="no" dir="auto">{link.title}</span></Out><small translate="no" dir="ltr">{link.site}</small></li>)}
        </ul>
      </>}
      {data.partial && <p className="pj-quiet-text">Part of the search did not work, so some jobs may be missing.</p>}
      <div className="pj-row">
        {data.partial && <button type="button" className="pj-link" disabled={busy} onClick={() => onFind(data.role)}>Try again</button>}
        <button type="button" className={data.items.length ? 'pj-link' : 'pj-btn pj-primary'} onClick={onPaste}>Paste a job ad</button>
        <Out className="pj-link" href={linkedInSearch(data.role, data.place)}>Search on LinkedIn</Out>
      </div>
    </section>
  );
}

function Application({ data, onApplied, onRemind }) {
  const title = [data.title, data.company].filter(Boolean).join(', ');
  return (
    <section className="pj-career" aria-label="Your application">
      <h2>Your application</h2>
      {title && <p className="pj-where" translate="no" dir="auto">{title}</p>}
      <ul>
        {data.lines.length > 0 && (
          <li>
            <h3>CV lines to change</h3>
            {data.lines.map(line => (
              <div className="pj-swap" key={line.before}>
                <q dir="auto" translate="no">{line.before}</q>
                <p dir="auto" translate="no">{line.after}</p>
                <Copy text={line.after} />
              </div>
            ))}
          </li>
        )}
        {data.note && <li><h3>Short note</h3><p className="pj-letter" dir="auto" translate="no">{data.note}</p><Copy text={data.note} /></li>}
        {data.questions.length > 0 && <li><h3>Likely questions</h3>{data.questions.map(item => <p key={item.q} dir="auto"><b>{item.q}</b> <span>{item.tip}</span></p>)}</li>}
        {data.missing.length > 0 && <li><h3>They ask for this, and it is not in your CV</h3>{data.missing.map(item => <p key={item} dir="auto" translate="no">{item}</p>)}</li>}
      </ul>
      {!data.applied ? (
        <div className="pj-row"><Out primary href={data.url}>Open job page</Out><button type="button" className={data.url ? 'pj-link' : 'pj-btn pj-primary'} onClick={onApplied}>I applied</button></div>
      ) : data.remind === undefined ? (
        <div className="pj-row"><p><b>Remind you to follow up in 7 days?</b></p><button type="button" className="pj-btn pj-primary" onClick={() => onRemind(true)}>Yes</button><button type="button" className="pj-link" onClick={() => onRemind(false)}>No</button></div>
      ) : <p className="pj-quiet-text">{data.remind ? `You applied on ${formatDue(new Date(data.applied).toISOString().slice(0, 10))}. A reminder is in your bell.` : `You applied on ${formatDue(new Date(data.applied).toISOString().slice(0, 10))}.`}</p>}
    </section>
  );
}
export const followUpAt = now => now + 7 * DAY;

export function PasteAd({ busy, onSend, onClose }) {
  const [ad, setAd] = useState('');
  return (
    <section className="pj-career" aria-label="Paste a job ad">
      <h2>Paste a job ad</h2>
      <label className="pj-paste"><span>The whole text, with what they ask for.</span><textarea rows={6} dir="auto" value={ad} maxLength={12000} onChange={event => setAd(event.target.value)} autoFocus /></label>
      <div className="pj-row"><button type="button" className="pj-btn pj-primary" disabled={busy || ad.trim().length < 200} onClick={() => onSend(ad.trim())}>Prepare application</button><button type="button" className="pj-link" onClick={onClose}>Cancel</button></div>
    </section>
  );
}

export default function CareerCard({ card, assist, on }) {
  const busy = assist.work?.status === 'running';
  if (card.kind === 'roles') return <Roles data={card.data} busy={busy} onFind={on.find} onNone={on.none} onStudy={on.study} />;
  if (card.kind === 'jobs') return <Jobs data={card.data} busy={busy} hidden={on.hidden} onPrepare={on.prepare} onNo={on.no} onPaste={on.paste} onFind={on.find} />;
  return <Application data={card.data} onApplied={() => on.applied(card.data)} onRemind={yes => on.remind(card.data, yes)} />;
}
