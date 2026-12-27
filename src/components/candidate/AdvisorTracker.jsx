import React, { useEffect, useRef, useState } from 'react';
import { findReminder, formatReminderTime, reminderChoices } from '../../../lib/reminders.js';
import Icon from './AdvisorIcon.jsx';
import { monthSpan } from '../../../lib/insight-tracker.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan'];

function deadlineText(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : `By ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

function Step({ step, reminders, now, student, onToggle, onRemind, onAsk }) {
  const [choosing, setChoosing] = useState(false);
  const reminder = findReminder(reminders, step.kind, step.ref || step.id);
  const detail = step.done ? 'Done' : reminder ? formatReminderTime(reminder.dueAt, now) : (step.deadline && deadlineText(step.deadline)) || step.detail;
  return (
    <li className={`pa-st ${step.done ? 'ok' : ''}`}>
      {step.kind === 'task'
        ? <button type="button" className="pa-check" aria-pressed={step.done} aria-label={`${step.done ? 'Mark as not done' : 'Mark as done'}: ${step.title}`} onClick={() => onToggle(step)}><i className="pa-dot" /></button>
        : <span className="pa-check"><i className="pa-dot" /></span>}
      <div>
        {step.kind === 'story' ? <button type="button" className="pa-link" onClick={() => onAsk(step.prompt)}>{step.title}</button> : <b>{step.title}</b>}
        {detail && <small>{reminder && !step.done && <Icon name="bell" />}{detail}</small>}
        {choosing && !step.done && (
          <div className="pa-when">
            {reminderChoices(now, { student }).map(choice => (
              <button type="button" key={choice.label} onClick={() => { onRemind(step, choice.dueAt); setChoosing(false); }}>{choice.label}</button>
            ))}
          </div>
        )}
      </div>
      {!step.done && !reminder && (
        <button type="button" className="pa-bellbtn" aria-expanded={choosing} aria-label={`Remind me: ${step.title}`} title="Remind me" onClick={() => setChoosing(value => !value)}><Icon name="bell" /></button>
      )}
    </li>
  );
}

export default function AdvisorTracker({ tracker, name, reminders, now, onAsk, onToggle, onRemind, stepsTitle = 'Next steps' }) {
  const { headline, detail, figures, parts, done, steps, timeline } = tracker;
  const student = tracker.track === 'undergrad';
  // Briefly marks what the last answer changed, so progress is visible.
  const previous = useRef(null);
  const [changed, setChanged] = useState([]);
  const signature = parts.map(part => `${part.key}=${part.value || ''}`).join('|');
  useEffect(() => {
    const values = Object.fromEntries(parts.map(part => [part.key, part.value]));
    const before = previous.current;
    previous.current = values;
    if (!before) return undefined;
    const keys = Object.keys(values).filter(key => values[key] && values[key] !== before[key]);
    if (!keys.length) return undefined;
    setChanged(keys);
    const timer = setTimeout(() => setChanged([]), 1600);
    return () => clearTimeout(timer);
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pa-data">
      <section className="pa-main" aria-label="Main insight">
        <p>Main insight</p><h2>{headline}</h2><p>{detail}</p>
      </section>
      {figures.length > 0 && (
        <section className="pa-figs" aria-label="Key figures">
          {figures.map(item => (
            <div key={item.label} className={item.value == null ? 'no' : ''}>
              <b>{item.value ?? '–'}</b><span>{item.label}</span><small>{item.note}</small>
            </div>
          ))}
        </section>
      )}
      {parts.length > 0 && (
        <div className="pa-two">
          <section>
            <div className="pa-hd"><h3>Your story, checked</h3><span>{done} of {parts.length} parts</span></div>
            {parts.map(part => (
              <button type="button" key={part.key} className={`pa-ev ${part.missing ? (part.next ? 'now' : '') : 'ok'} ${changed.includes(part.key) ? 'fl' : ''}`}
                aria-label={part.missing ? `${part.label}: missing. Add in chat` : `${part.label}: ${part.value}. Change in chat`} onClick={() => onAsk(part.prompt)}>
                <i className="pa-dot" /><span>{part.label}</span>
                {part.missing ? <em>{part.next ? 'Missing, add it' : 'Not yet'}</em> : <b dir="auto">{part.value}</b>}
              </button>
            ))}
          </section>
          <section>
            <div className="pa-hd"><h3>{stepsTitle}</h3>{steps.openCount > 4 && <span>4 of {steps.openCount}</span>}</div>
            {steps.items.length
              ? <ul className="pa-steps">{steps.items.map(step => <Step key={step.id} step={step} reminders={reminders} now={now} student={student} onToggle={onToggle} onRemind={onRemind} onAsk={onAsk} />)}</ul>
              : <p className="pa-mut pa-pad">Your steps appear here as you talk{name ? `, ${name}` : ''}.</p>}
          </section>
        </div>
      )}
      {timeline && (
        <section className="pa-path">
          <div className="pa-hd"><h3>Path to applying</h3>{timeline.year && <span>{timeline.year}</span>}</div>
          {timeline.rows.length > 0 && (
            <div className="pa-plan">
              <div className="pa-g mo" aria-hidden="true"><span /><div>{MONTHS.map((month, index) => (index % 2 ? null : <span key={index} style={{ left: `${(index / 13) * 100}%` }}>{month}</span>))}</div></div>
              {timeline.rows.map(row => (
                <div className="pa-g" key={row.label}>
                  <span>{row.label}<span className="pa-vh">{`: ${monthSpan(row, MONTHS)}`}</span></span>
                  <div>
                    {timeline.today != null && <u style={{ left: `${timeline.today * 100}%` }} />}
                    <i className={row.length ? 'may' : 'pt'} style={{ left: `${(row.start / 13) * 100}%`, ...(row.length ? { width: `${(row.length / 13) * 100}%` } : {}) }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="pa-mut pa-note">{timeline.note}{timeline.rows.length > 0 && ` Dashed bars are suggestions.${timeline.today != null ? ' The thin line is today.' : ''}`}</p>
        </section>
      )}
    </div>
  );
}
