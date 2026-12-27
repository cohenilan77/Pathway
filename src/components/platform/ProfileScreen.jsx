import React, { useMemo, useState } from 'react';
import { profileView } from '../../../lib/platform-view.js';

export default function ProfileScreen({ profile, scores, cvText, programs, sessionLoading, busy, onAdd, onAddCv, onSettings, intro }) {
  const { facts, gaps } = useMemo(() => profileView({ profile, scores, cvText, programs }), [profile, scores, cvText, programs]);
  const [allGaps, setAllGaps] = useState(false);
  // A column that says the same "not tracked" on every row is left out.
  const tracked = facts.some(row => row.usedIn);
  const shownGaps = allGaps ? gaps : gaps.slice(0, 3);
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const head = (
    <div className="pp-head">
      <div>
        <h1>What schools will see</h1>
        <p>{facts.length || gaps.length ? `${count(facts.length, 'fact')}, ${count(gaps.length, 'gap')}` : 'Built from your answers and your CV.'}</p>
      </div>
      <button type="button" className="pp-btn" onClick={onSettings}>Edit account details</button>
      <button type="button" className="pp-btn" onClick={onAddCv}>{cvText ? 'Replace CV' : 'Add CV'}</button>
    </div>
  );
  if (sessionLoading) return <>{head}<p className="pp-empty" role="status">Loading your profile…</p></>;
  if (!facts.length && !gaps.length) {
    return <>{head}{intro}<div className="pp-empty"><p>Nothing saved yet. Tell the advisor what you are applying for, or add your CV.</p></div></>;
  }
  return (
    <>
      {head}
      {intro}
      {busy && <p className="pp-note pp-pad" role="status">The advisor is reading your latest answer…</p>}
      <div className="pp-table-wrap">
        <table className="pp-table pp-profile">
          <thead><tr><th>Fact</th><th>Shows</th><th>Comes from</th>{tracked && <th>Used in</th>}{!tracked && <th><span className="pp-vh">Add</span></th>}</tr></thead>
          <tbody>
            {facts.map(row => (
              <tr key={row.key}>
                <td data-label="Fact"><b dir="auto">{row.value}</b><small>{row.label}</small></td>
                <td data-label="Shows">{row.dimension ? <>{row.dimension}<small>{row.score == null ? 'Not scored yet' : `${row.score} of 100`}</small></> : <small>Not scored</small>}</td>
                <td data-label="Comes from">{row.source || <small>Not recorded</small>}</td>
                {tracked ? <td data-label="Used in">{row.usedIn || <small>Not tracked yet</small>}</td> : <td />}
              </tr>
            ))}
            {shownGaps.map(row => (
              <tr key={row.key} className="pp-gap">
                <td data-label="Fact"><b>{row.label}</b><small>Missing</small></td>
                <td data-label="Shows">{row.dimension ? <>{row.dimension}<small>Not scored yet</small></> : <small>Not scored</small>}</td>
                <td data-label="Comes from"><small>Nothing saved</small></td>
                <td><button type="button" className="pp-btn pp-primary" onClick={() => onAdd(row)}>Add<span className="pp-vh">{` ${row.label.toLowerCase()}`}</span></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {gaps.length > 3 && (
        <div className="pp-foot">
          <button type="button" className="pp-link" aria-expanded={allGaps} onClick={() => setAllGaps(value => !value)}>{allGaps ? 'Show fewer gaps' : `Show all gaps (${gaps.length})`}</button>
        </div>
      )}
    </>
  );
}
