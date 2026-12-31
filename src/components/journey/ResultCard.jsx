// The main insight and "Where you stand today", once, in the thread.
import React from 'react';
import { mainInsight, ownStrengths } from './resultFacts.js';

export default function ResultCard({ summary, cvText, notice, lines, onSchools, onHave, onWrong }) {
  const strong = ownStrengths(summary, cvText);
  const insight = mainInsight(notice, strong, summary.weak);
  return (
    <div className="pj-result">
      {insight && (
        <section className="pj-insight" aria-label="Main insight">
          <p>Main insight</p>
          <h2 dir="auto">{insight.headline}</h2>
          {insight.detail && <span dir="auto">{insight.detail}</span>}
        </section>
      )}
      <section className="pj-stand" aria-label={summary.title}>
        <header><h2>{summary.title}</h2><span>{String(cvText || '').trim() ? 'From your CV' : 'From your answers'}</span></header>
        <div className="pj-cols">
          {strong.length > 0 && (
            <div className="pj-strong">
              <h3>Strong</h3>
              <ul>{strong.map(item => <li key={item.key}><b>{item.label}</b><q dir="auto">{item.quote}</q></li>)}</ul>
            </div>
          )}
          {summary.weak.length > 0 && (
            <div className="pj-gaps">
              <h3>To work on</h3>
              <ul>{summary.weak.map(item => <li key={item.key}><b>{item.label}</b>{item.detail && <span>{item.detail}</span>}</li>)}</ul>
            </div>
          )}
        </div>
        {lines}
        <p className="pj-caveat">{summary.caveat}</p>
        {onSchools && !/school/i.test(`${insight?.headline} ${insight?.detail}`) && <p className="pj-why">Schools come first: which gap matters most depends on where you apply.</p>}
        <div className="pj-row pj-act">
          {onSchools && <button type="button" className="pj-btn pj-primary" onClick={onSchools}>Show schools</button>}
          {onHave && <button type="button" className="pj-link" onClick={onHave}>I have schools in mind</button>}
          <button type="button" className="pj-link" onClick={onWrong}>Something is wrong here</button>
        </div>
      </section>
    </div>
  );
}
