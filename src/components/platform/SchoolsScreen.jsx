import React, { useMemo, useState } from 'react';
import { normalizeProgramList } from '../../../lib/program-normalizer.js';
import { daysUntil, formatDue, schoolRows, withSchoolDate } from '../../../lib/platform-view.js';

function Reasons({ items, empty }) {
  if (!items.length) return <small>{empty}</small>;
  return <div>{items[0]}{items.length > 1 && <span className="pp-more">{` +${items.length - 1}`}</span>}</div>;
}

function Due({ row, onSave }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async (next) => {
    setSaving(true);
    setError('');
    try { await onSave(row.name, next); setEditing(false); }
    catch (problem) { setError(problem.message || 'The date was not saved.'); }
    finally { setSaving(false); }
  };
  if (editing) {
    return (
      <form className="pp-date" onSubmit={event => { event.preventDefault(); save(value); }}>
        <input type="date" aria-label={`Due date for ${row.name}`} value={value} onChange={event => setValue(event.target.value)} autoFocus />
        <button type="submit" className="pp-link" disabled={saving || !value}>Save</button>
        {row.due && <button type="button" className="pp-link" disabled={saving} onClick={() => save('')}>Remove date</button>}
        <button type="button" className="pp-link" onClick={() => setEditing(false)}>Cancel</button>
        {error && <p className="pp-late" role="alert">{error}</p>}
      </form>
    );
  }
  const open = () => { setValue(row.due || ''); setError(''); setEditing(true); };
  if (row.due) {
    const days = daysUntil(row.due);
    return (
      <>
        <button type="button" className="pp-link pp-strong" onClick={open} aria-label={`Change the date for ${row.name}`}>{formatDue(row.due)}</button>
        <small className={days < 0 ? 'pp-late' : ''}>{days < 0 ? 'Passed' : days === 0 ? 'Today' : `${days} day${days === 1 ? '' : 's'} left`}</small>
        <small>Your date</small>
      </>
    );
  }
  return (
    <>
      <button type="button" className="pp-link" onClick={open} aria-label={`Add date for ${row.name}`}>Add date</button>
      <small>Check the school’s site</small>
    </>
  );
}

export default function SchoolsScreen({ programs, chosenSchools, setChosenSchools, confirmTargetSchools, essays, profile, scores, insights, saveProfileFields, busy, failedTurn, retryLastTurn, sessionLoading, onAskAdvisor, onOpenEssay }) {
  const normalized = useMemo(() => normalizeProgramList(programs, { scores, scoreDetails: insights?.scoreDetails }) || [], [programs, scores, insights]);
  const rows = useMemo(() => schoolRows({ programs: normalized, chosen: chosenSchools, essays, dates: profile?.schoolDates }), [normalized, chosenSchools, essays, profile?.schoolDates]);
  const [picks, setPicks] = useState([]);
  const [open, setOpen] = useState(null);
  const confirmed = !!chosenSchools?.length;

  const toggle = (name) => {
    if (confirmed) {
      setChosenSchools(chosenSchools.includes(name) ? chosenSchools.filter(item => item !== name) : [...chosenSchools, name]);
      return;
    }
    setPicks(items => (items.includes(name) ? items.filter(item => item !== name) : [...items, name]));
  };
  const saveDate = (name, value) => saveProfileFields({ schoolDates: withSchoolDate(profile?.schoolDates, name, value) });

  const head = (
    <div className="pp-head">
      <div>
        <h1>Schools</h1>
        <p>Best fit first. Fit compares your profile, it is not your chance of admission.</p>
      </div>
      {!confirmed && rows.length > 0 && (
        <button type="button" className="pp-btn pp-primary" disabled={!picks.length || busy} onClick={() => { confirmTargetSchools(picks); setPicks([]); }}>
          {picks.length ? `Add ${picks.length} school${picks.length === 1 ? '' : 's'} to your plan` : 'Choose schools below'}
        </button>
      )}
    </div>
  );

  if (sessionLoading) return <>{head}<p className="pp-empty" role="status">Loading your schools…</p></>;
  if (!rows.length) {
    return (
      <>
        {head}
        <div className="pp-empty">
          {busy ? <p role="status">The advisor is working on your answer…</p> : (
            <>
              <p>No schools yet. Your list appears here once the advisor has your CV or a few answers.</p>
              <div className="pp-row">
                {failedTurn && <button type="button" className="pp-btn" onClick={retryLastTurn}>Try the last message again</button>}
                <button type="button" className="pp-btn pp-primary" onClick={onAskAdvisor}>Ask the advisor</button>
              </div>
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      {head}
      <div className="pp-table-wrap">
        <table className="pp-table pp-schools">
          <thead><tr><th>School</th><th>Fit</th><th>Helps you</th><th>Holds you back</th><th>Due</th><th>Essays</th><th><span className="pp-vh">Plan</span></th></tr></thead>
          <tbody>
            {rows.map(row => {
              const picked = confirmed ? row.chosen : picks.includes(row.name);
              const expanded = open === row.name;
              const hasDetail = row.helps.length > 1 || row.holds.length > 1 || row.explanation || row.admitRate != null;
              return (
                <React.Fragment key={row.name}>
                  <tr className={picked ? 'pp-in' : ''}>
                    <td data-label="School">
                      {hasDetail
                        ? <button type="button" className="pp-name" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : row.name)}>{row.name}<span aria-hidden="true">{expanded ? '\u00a0−' : '\u00a0+'}</span></button>
                        : <b>{row.name}</b>}
                      {row.tierLabel && (row.fit != null || row.locked) && <small>{row.tierLabel}</small>}
                    </td>
                    <td data-label="Fit">
                      {row.fit == null ? <small>Not estimated</small> : <div className="pp-fit"><span>{row.fit}</span><i style={{ '--v': `${Math.min(100, Math.max(0, row.fit))}%` }} /></div>}
                      {row.unverified && <small>Official figures not checked</small>}
                    </td>
                    <td data-label="Helps you"><Reasons items={row.helps} empty="Nothing recorded yet" /></td>
                    <td data-label="Holds you back"><Reasons items={row.holds} empty="Nothing recorded yet" /></td>
                    <td data-label="Due"><Due row={row} onSave={saveDate} /></td>
                    <td data-label="Essays">
                      {row.draftWords
                        ? <button type="button" className="pp-link" onClick={() => onOpenEssay(row.name)}>{`${row.draftWords} word${row.draftWords === 1 ? '' : 's'}`}<span className="pp-vh">{`, draft for ${row.name}`}</span></button>
                        : row.chosen
                          ? <button type="button" className="pp-link" onClick={() => onOpenEssay(row.name)}>Write<span className="pp-vh">{` for ${row.name}`}</span></button>
                          : <small>None</small>}
                    </td>
                    <td className="pp-end">
                      {row.locked && !row.chosen
                        ? <small>Not eligible yet</small>
                        : <button type="button" className={`pp-btn${picked ? '' : ' pp-primary'}`} aria-pressed={picked} aria-label={`${picked ? 'Remove' : 'Add to plan'}: ${row.name}`} onClick={() => toggle(row.name)}>{picked ? 'Remove' : 'Add to plan'}</button>}
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="pp-detail">
                      <td colSpan={7}>
                        {row.explanation && <p>{row.explanation}</p>}
                        {row.admitRate != null && <p>{`Admit rate about ${row.admitRate}%${row.admitRateSource ? `, source: ${row.admitRateSource}` : ''}${row.selectivity ? `. ${row.selectivity}` : ''}`}</p>}
                        {row.helps.length > 0 && <p><b>Helps you: </b>{row.helps.join('; ')}</p>}
                        {row.holds.length > 0 && <p><b>Holds you back: </b>{row.holds.join('; ')}</p>}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
