import React, { useMemo, useState } from 'react';
import { normalizeProgramList } from '../../../lib/program-normalizer.js';
import { daysUntil, formatDue, schoolRows, sharedReasons, shortNames, visibleSchools } from '../../../lib/platform-view.js';
import { dateChange, dateReminder, followChoice, reminderForDate, schoolDates } from '../../../lib/planner.js';
import { removeReminder } from '../../../lib/reminders.js';

function Reasons({ items, common }) {
  if (!items.length) return <small>{common ? 'Same as most' : 'Nothing recorded'}</small>;
  return <div className="pp-reason"><span>{items[0]}</span>{items.length > 1 && <span className="pp-more">{`+${items.length - 1}`}</span>}</div>;
}

export function Due({ row, name, reminder, onSave, onRemoveReminder }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async (next) => {
    setSaving(true);
    setError('');
    try { await onSave(row.name, next, row.due); setEditing(false); }
    catch (problem) { setError(problem.message || 'The date was not saved.'); }
    finally { setSaving(false); }
  };
  if (editing) {
    return (
      <form className="pp-date" onSubmit={event => { event.preventDefault(); save(value); }}>
        <input type="date" aria-label={`Due date for ${name}`} value={value} onChange={event => setValue(event.target.value)} autoFocus />
        <button type="submit" className="pp-link" disabled={saving || !value}>Save</button>
        {row.due && <button type="button" className="pp-link" disabled={saving} onClick={() => save('')}>Remove date</button>}
        <button type="button" className="pp-link" data-close onClick={() => setEditing(false)}>Close</button>
        {reminder
          ? <small>{`Reminder ${new Date(reminder.dueAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}. `}<button type="button" className="pp-link" onClick={() => onRemoveReminder(reminder.id)}>Remove reminder</button></small>
          : <small>{row.due ? 'No reminder for this date.' : 'A reminder is set 7 days before.'}</small>}
        {error && <p className="pp-late" role="alert">{error}</p>}
      </form>
    );
  }
  const open = () => { setValue(row.due || ''); setError(''); setEditing(true); };
  if (!row.due) return <button type="button" className="pp-link" onClick={open} aria-label={`Add date for ${name}`} data-adddate={row.name}>Add date</button>;
  const days = daysUntil(row.due);
  return (
    <div className="pp-due">
      <button type="button" className="pp-link pp-strong" onClick={open} aria-label={`Change the date for ${name}, ${formatDue(row.due)}`}>{formatDue(row.due).replace(/ \d{4}$/, '')}</button>
      <small className={days < 0 ? 'pp-late' : ''}>{days < 0 ? 'Passed' : days === 0 ? 'Today' : `${days} day${days === 1 ? '' : 's'}`}</small>
      {error && <p className="pp-late" role="alert">{error}</p>}
    </div>
  );
}

export default function SchoolsScreen({ programs, chosenSchools, setChosenSchools, confirmTargetSchools, essays, profile, planner, savePlanner, reminders, setReminders, scores, insights, busy, failedTurn, retryLastTurn, sessionLoading, buildingList, onAskAdvisor, onOpenEssay, onRebuild }) {
  const normalized = useMemo(() => normalizeProgramList(programs, { scores, scoreDetails: insights?.scoreDetails }) || [], [programs, scores, insights]);
  const visible = useMemo(() => visibleSchools({ programs: normalized, chosen: chosenSchools, profile }), [normalized, chosenSchools, profile]);
  const rows = useMemo(() => schoolRows({ programs: visible.programs, chosen: visible.chosen, essays, dates: schoolDates(planner) }), [visible, essays, planner]);
  const short = useMemo(() => shortNames(rows.map(row => row.name)), [rows]);
  const [picks, setPicks] = useState([]);
  const [open, setOpen] = useState(null);
  const confirmed = !!chosenSchools?.length;
  const common = useMemo(() => sharedReasons(rows), [rows]);
  // One filled button: the best school still to choose, until something is picked.
  const best = !confirmed && !picks.length && !profile?.listOutdated ? rows.find(row => !row.locked)?.name : null;

  const follow = next => setReminders(items => followChoice(items, planner, chosenSchools, next));
  const toggle = (name) => {
    if (confirmed) {
      const next = chosenSchools.includes(name) ? chosenSchools.filter(item => item !== name) : [...chosenSchools, name];
      follow(next);
      setChosenSchools(next);
      return;
    }
    setPicks(items => (items.includes(name) ? items.filter(item => item !== name) : [...items, name]));
  };
  const saveDate = async (name, value, previous) => {
    setReminders(items => reminderForDate(items, name, value || null, previous));
    await savePlanner(dateChange(name, value));
  };

  const head = (
    <div className="pp-head">
      <div>
        <h1>Schools</h1>
        <p>Best fit first. Fit compares your profile, it is not your chance of admission.</p>
      </div>
      {!confirmed && rows.length > 0 && (picks.length
        ? (
          <button type="button" className="pp-btn pp-primary" disabled={busy} onClick={() => { follow(picks); confirmTargetSchools(picks); setPicks([]); }}>
            {`Add ${picks.length} school${picks.length === 1 ? '' : 's'} to your plan`}
          </button>
        )
        : <p className="pp-note">Choose schools below</p>)}
    </div>
  );

  if (sessionLoading) return <>{head}<p className="pp-empty" role="status">Loading your schools…</p></>;

  const outdated = profile?.listOutdated && normalized.length > 0 && (
    <div className="pp-notice" role="status">
      <p>This list was made before you changed your countries.</p>
      <button type="button" className="pp-btn pp-primary" disabled={busy} onClick={onRebuild}>Build a new list</button>
    </div>
  );

  const kept = rows.filter(row => row.chosen && visible.kept[row.name]);
  const keptNotice = kept.length > 0 && (
    <div className="pp-notice" role="status">
      <div>
        <p>You chose these, so they stay in your plan until you remove them.</p>
        <ul className="pp-kept">
          {kept.map(row => (
            <li key={row.name}>
              <span>{`${short[row.name]}: ${visible.kept[row.name] === 'ruled-out' ? 'in a country you ruled out' : 'not on your current list'}.`}</span>
              <button type="button" className="pp-link" onClick={() => toggle(row.name)}>{`Remove ${short[row.name]}`}</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  const building = buildingList && <p className="pp-empty" role="status">Building your school list. This can take a minute or two.</p>;
  if (!rows.length) {
    if (building) return <>{head}{building}</>;
    return (
      <>
        {head}
        {outdated}
        <div className="pp-empty">
          {busy ? <p role="status">The advisor is working on your answer…</p> : (
            <>
              <p>{visible.hidden ? 'Every school on your list is in a country you ruled out.' : 'No schools yet. Your list appears here once the advisor has your CV or a few answers.'}</p>
              <div className="pp-row">
                {failedTurn && <button type="button" className="pp-btn" onClick={retryLastTurn}>Try the last message again</button>}
                {!outdated && <button type="button" className="pp-btn pp-primary" onClick={onAskAdvisor}>Ask the advisor</button>}
              </div>
            </>
          )}
        </div>
      </>
    );
  }

  const unverified = rows.filter(row => row.unverified);
  return (
    <>
      {head}
      {outdated}
      {building}
      {keptNotice}
      {(common.helps.length > 0 || common.holds.length > 0) && (
        <div className="pp-common">
          {[['Helps you', common.helps], ['Holds you back', common.holds]].filter(([, items]) => items.length).map(([title, items]) => (
            <p key={title}><b>{`${title}: `}</b>{items.map(item => (item.count === rows.length ? `${item.text} (every school)` : `${item.text} (${item.count} of ${rows.length} schools)`)).join('; ')}</p>
          ))}
        </div>
      )}
      <div className="pp-table-wrap">
        <table className="pp-table pp-schools">
          <thead><tr><th>School</th><th>Fit</th><th>Helps you</th><th>Holds you back</th><th>Due</th><th>Essays</th><th><span className="pp-vh">Plan</span></th></tr></thead>
          <tbody>
            {rows.map((row, at) => {
              const picked = confirmed ? row.chosen : picks.includes(row.name);
              const expanded = open === row.name;
              const name = short[row.name];
              return (
                <React.Fragment key={row.name}>
                  <tr className={picked ? 'pp-in' : ''}>
                    <td data-label="School">
                      <button type="button" className="pp-name" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : row.name)}>{name}<span>{expanded ? 'Hide details' : 'Details'}</span></button>
                    </td>
                    <td data-label="Fit">
                      {row.fit == null ? <small>Not estimated</small> : <div className="pp-fit"><span>{row.fit}</span><i style={{ '--v': `${Math.min(100, Math.max(0, row.fit))}%` }} /></div>}
                    </td>
                    <td data-label="Helps you"><Reasons items={common.rows[at].helps} common={row.helps.length > 0} /></td>
                    <td data-label="Holds you back"><Reasons items={common.rows[at].holds} common={row.holds.length > 0} /></td>
                    <td data-label="Due"><Due row={row} name={name} reminder={dateReminder(reminders, row.name)} onSave={saveDate} onRemoveReminder={id => setReminders(items => removeReminder(items, id))} /></td>
                    <td data-label="Essays">
                      {row.draftWords
                        ? <button type="button" className="pp-link" onClick={() => onOpenEssay(row.name)}>{`${row.draftWords} word${row.draftWords === 1 ? '' : 's'}`}<span className="pp-vh">{`, draft for ${name}`}</span></button>
                        : row.chosen
                          ? <button type="button" className="pp-link" onClick={() => onOpenEssay(row.name)}>Write<span className="pp-vh">{` for ${name}`}</span></button>
                          : <small>No essay yet</small>}
                    </td>
                    <td className="pp-end">
                      {row.locked && !row.chosen
                        ? <small>Not eligible yet</small>
                        : <button type="button" className={`pp-btn${row.name === best ? ' pp-primary' : ''}`} aria-pressed={picked} aria-label={`${picked ? 'Remove' : 'Add to plan'}: ${name}`} onClick={() => toggle(row.name)}>{picked ? 'Remove' : 'Add to plan'}</button>}
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="pp-detail">
                      <td colSpan={7}>
                        {row.tierLabel && (row.fit != null || row.locked) && <p><b>{row.tierLabel}</b></p>}
                        {row.unverified && <p>Official figures for this school are not checked.</p>}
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
      <div className="pp-foot">
        {unverified.length > 0 && <p>{unverified.length === rows.length ? 'Official figures are not checked for any school here.' : `Official figures are not checked for ${unverified.map(row => short[row.name]).join(', ')}.`}</p>}
        <p>Dates are the ones you add. Check each school’s site.</p>
      </div>
    </>
  );
}
