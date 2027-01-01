// Dates that cannot wait: the nearest one in a line, the others behind it.
import React, { useMemo } from 'react';
import { deadlineAlerts } from '../../../lib/deadlines.js';
import { useNow } from '../../lib/useNow.js';

const left = days => (days == null ? 'Check today' : days === 0 ? 'Today' : `${days} ${days === 1 ? 'day' : 'days'} left`);

export default function DeadlineCard({ profile, planner, chosenSchools, programs, names = {}, open = false }) {
  const day = Math.floor(useNow() / 600_000);
  const alerts = useMemo(() => deadlineAlerts({ profile, planner, chosenSchools, programs }), [profile, planner, chosenSchools, programs, day]);
  if (!alerts.length) return null;
  const [first, ...rest] = alerts;
  const line = item => <><b>{left(item.days)}</b><span>{item.school && <i translate="no" dir="auto">{names[item.school] || item.school}</i>}{item.school && ' '}<span>{item.title}</span></span></>;
  const more = item => (item.note || item.source) && <p>{item.note && <span>{item.note}</span>} {item.source && <a href={item.source} target="_blank" rel="noopener noreferrer"><span>Check on</span> <span translate="no">{item.site}</span></a>}</p>;
  return (
    <details className="pj-dates" open={open} aria-label="Dates that cannot wait">
      <summary>{line(first)}{rest.length > 0 && <em>{`+${rest.length}`}</em>}</summary>
      {more(first)}
      {rest.map(item => <div key={item.id}><p className="pj-dates-row">{line(item)}</p>{more(item)}</div>)}
    </details>
  );
}
