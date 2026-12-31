// The line that holds a CV back: as written, what is weak, and a stronger one
// or the one question that would make it stronger.
import React, { useState } from 'react';
import { LINES } from '../../../lib/career-path.js';
import { AssistWait } from './AssistWait.jsx';
import { Copy } from './CareerCards.jsx';

export default function CvLines({ assist, planner, savePlanner, onPlans }) {
  const [answers, setAnswers] = useState({});
  const saved = planner?.[LINES];
  const items = (saved?.items || []).map((item, index) => ({ ...item, index })).filter(item => !(saved.no || []).includes(item.line));
  const mine = ['lines', 'answer'].includes(assist.work?.action) ? assist.work : null;
  const busy = assist.work?.status === 'running';
  const no = line => savePlanner({ [LINES]: { ...saved, no: [...(saved.no || []), line] } }).catch(() => {});
  return (
    <div className="pj-lines">
      {items.map(item => (
        <div className="pj-cvfix" key={item.line}>
          <h3>Your line</h3>
          <q dir="auto" translate="no">{item.line}</q>
          <p dir="auto"><b>What is weak</b> <span>{item.weak}</span></p>
          {item.better ? (
            <>
              <h3>Stronger version</h3>
              <p className="pj-better" dir="auto" translate="no">{item.better}</p>
              <div className="pj-row"><Copy text={item.better} label="Copy new line" /><button type="button" className="pj-link" onClick={() => no(item.line)}>Not true</button></div>
            </>
          ) : (
            <form onSubmit={(event) => { event.preventDefault(); if ((answers[item.index] || '').trim()) assist.run('answer', { index: item.index, answer: answers[item.index].trim() }); }}>
              <label className="pj-paste"><b dir="auto">{item.ask}</b><textarea rows={2} dir="auto" maxLength={1000} value={answers[item.index] || ''} onChange={event => setAnswers(prev => ({ ...prev, [item.index]: event.target.value }))} /></label>
              <div className="pj-row"><button type="submit" className="pj-btn pj-primary" disabled={busy || !(answers[item.index] || '').trim()}>Answer</button><button type="button" className="pj-link" onClick={() => no(item.line)}>Not true</button></div>
            </form>
          )}
        </div>
      ))}
      {mine ? <AssistWait work={mine} onRetry={assist.retry} onStop={assist.stop} onClose={assist.clear} onPlans={onPlans} />
        : <button type="button" className={items.length ? 'pj-link' : 'pj-btn'} disabled={busy} onClick={() => assist.run('lines')}>{items.length ? 'Fix another line' : 'Fix my weakest CV line'}</button>}
    </div>
  );
}
