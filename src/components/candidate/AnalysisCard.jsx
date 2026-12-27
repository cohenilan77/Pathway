// "Where you stand today". The words come from lib/analysis-summary.js.
import React from 'react';

export default function AnalysisCard({ summary, onSchools }) {
  if (!summary) return null;
  return (
    <section className="pp-card" aria-label={summary.title}>
      <h2>{summary.title}</h2>
      <h3>Strong</h3>
      {summary.strong.length
        ? <ul>{summary.strong.map(item => <li key={item.key}><b>{item.label}</b>{item.detail && <span dir="auto">{item.detail}</span>}</li>)}</ul>
        : <p>{summary.nothingStrong}</p>}
      {summary.weak.length > 0 && (
        <>
          <h3>To work on</h3>
          <ul>{summary.weak.map(item => <li key={item.key}><b>{item.label}</b>{item.detail && <span>{item.detail}</span>}</li>)}</ul>
        </>
      )}
      {summary.first && <><h3>First move</h3><p dir="auto">{summary.first}</p></>}
      {summary.basis && <p className="pp-note">{summary.basis}</p>}
      <p className="pp-note">{summary.caveat}</p>
      {onSchools && <div className="pp-row"><button type="button" className="pp-btn pp-primary" onClick={onSchools}>Show schools</button></div>}
    </section>
  );
}
