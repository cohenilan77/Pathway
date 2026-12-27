// Plan: hours a day against the candidate's own limit, one row per chosen
// school, tasks as bars and typed deadlines as lines. A bar moves by dragging
// or with the arrow keys. On a phone it is a list of days.
import React, { useCallback, useRef, useState } from 'react';
import { DAYS, dayKey, dayName, hoursText, hoursWords, lanes } from '../../../lib/plan.js';
import { dateChange, dateReminder, reminderForDate } from '../../../lib/planner.js';
import { addReminder, findReminder, formatReminderTime, removeReminder, reminderChoices } from '../../../lib/reminders.js';
import { Due } from './SchoolsScreen.jsx';

const DAY_NUMBERS = Array.from({ length: DAYS }, (_, day) => day);
// A name that does not fit in its bar is written beside it, never cut. These are
// its width in pixels and the space it takes, so that nothing covers it.
const textWidth = title => title.length * 7.6 + 18;
const LINE = 18;
export function fitLabel(task, start, dayWidth) {
  const need = textWidth(task.title);
  const bar = task.days * dayWidth - 2;
  if (need <= bar) return { from: start, to: start + task.days, height: 32 };
  const right = (DAYS - start - task.days) * dayWidth - 8;
  const left = start * dayWidth - 8;
  const side = right >= Math.min(need, 200) || right >= left ? 'right' : 'left';
  const width = Math.max(60, Math.min(need, 320, side === 'right' ? right : left));
  const days = Math.ceil((width + 8) / dayWidth);
  return {
    side, width,
    from: side === 'left' ? Math.max(0, start - days) : start,
    to: side === 'left' ? start + task.days : Math.min(DAYS, start + task.days + days),
    height: Math.max(32, Math.ceil(need / width) * LINE + 4),
  };
}
const place = (start, days) => ({ left: `${(start / DAYS) * 100}%`, width: `${(days / DAYS) * 100}%` });

function Limit({ limit, onLimit }) {
  const [value, setValue] = useState('');
  const [editing, setEditing] = useState(false);
  if (limit != null && !editing) {
    return <button type="button" className="pp-link" onClick={() => { setValue(String(limit)); setEditing(true); }}>{`Change the ${hoursWords(limit)} a day`}</button>;
  }
  return (
    <form className={limit == null ? 'pp-ask-limit' : 'pp-tools'} onSubmit={event => { event.preventDefault(); if (Number(value) >= 0.5) { onLimit(Math.min(16, Number(value))); setEditing(false); } }}>
      <label htmlFor="pp-limit">How many hours a day can you give this?</label>
      <input id="pp-limit" type="number" min="0.5" max="16" step="0.5" value={value} onChange={event => setValue(event.target.value)} />
      <button type="submit" className="pp-btn pp-primary" disabled={!(Number(value) >= 0.5)}>Save</button>
    </form>
  );
}

function Detail({ task, row, now, reminders, setReminders, onMove, onTask, onDone, onOpenEssay, onProfile, onClose }) {
  const ref = task.step?.ref;
  const reminder = ref ? findReminder(reminders, 'task', ref) : null;
  const field = (label, name, value, min, max, step) => (
    <label>{label}
      <input type="number" min={min} max={max} step={step} defaultValue={value} key={`${task.id}-${name}-${value}`}
        onBlur={event => { const next = Number(event.target.value); if (next >= min && next <= max && next !== value) onTask(task, { [name]: next }); }}
        onKeyDown={event => { if (event.key === 'Enter') event.target.blur(); }} />
    </label>
  );
  return (
    <section className="pp-task" aria-label={`Task: ${task.title}`}>
      <div className="pp-tools">
        <b dir="auto">{task.title}{task.school ? `, ${row?.label}` : ''}</b>
        <button type="button" className="pp-link" onClick={onClose}>Close</button>
      </div>
      <p className="pp-note">
        {task.estimate ? `About ${hoursText(task.hours)} h a day for ${task.days} day${task.days === 1 ? '' : 's'}. This is an estimate, change it if yours differs.` : `A reminder you set, ${formatReminderTime(task.reminder.dueAt, now)}.`}
      </p>
      {task.estimate && <div className="pp-tools pp-fields">{field('Hours a day', 'hours', task.hours, 0.25, 16, 0.25)}{field('Days', 'days', task.days, 1, DAYS, 1)}</div>}
      {task.details?.map(text => <p key={text} dir="auto">{text}</p>)}
      <div className="pp-tools">
        <button type="button" className="pp-btn" disabled={task.start <= 0} onClick={() => onMove(task, task.start - 1)}>A day earlier</button>
        <button type="button" className="pp-btn" disabled={task.start >= DAYS - task.days} onClick={() => onMove(task, task.start + 1)}>A day later</button>
        <button type="button" className="pp-btn" onClick={() => { onDone(task); onClose(); }}>Mark done</button>
        {task.school && <button type="button" className="pp-btn" onClick={() => onOpenEssay(task.school)}>Open essay</button>}
        {task.gap && <button type="button" className="pp-btn" onClick={() => onProfile(task.gap)}>Add it now</button>}
      </div>
      {task.step && (reminder
        ? <p className="pp-note">{`Reminder ${formatReminderTime(reminder.dueAt, now)}. `}<button type="button" className="pp-link" onClick={() => setReminders(items => removeReminder(items, reminder.id))}>Remove reminder</button></p>
        : <div className="pp-tools"><span>Remind me</span>{reminderChoices(now).map(choice => <button type="button" className="pp-btn" key={choice.label} onClick={() => setReminders(items => addReminder(items, { title: task.title, kind: 'task', ref, dueAt: choice.dueAt }))}>{choice.label}</button>)}</div>)}
    </section>
  );
}

export default function PlanScreen({ plan, now, sessionLoading, planner, savePlanner, reminders, setReminders, onMove, onTask, onDone, onLimit, onUndo, canUndo, problem, onOpenEssay, onProfile, onSchools, onAsk, step, onStep, intro, essaysLocked }) {
  const [open, setOpen] = useState(null);
  const [drag, setDrag] = useState(null);
  const gesture = useRef(null);
  const dragged = useRef(false);
  const [dayWidth, setDayWidth] = useState(30);
  const watch = useRef(null);
  const track = useCallback((node) => {
    watch.current?.disconnect();
    if (!node || typeof ResizeObserver === 'undefined') return;
    watch.current = new ResizeObserver(([entry]) => { if (entry.contentRect.width) setDayWidth(entry.contentRect.width / DAYS); });
    watch.current.observe(node);
  }, []);

  if (sessionLoading || !plan) return <><div className="pp-head"><div><h1>Plan</h1></div></div><p className="pp-empty" role="status">Loading your plan…</p></>;

  const active = plan.tasks.filter(task => !task.done);
  const done = plan.tasks.filter(task => task.done);
  const chosen = plan.rows.filter(row => row.key);
  const selected = active.find(task => task.id === open) || null;
  const saveDate = async (name, value, previous) => {
    setReminders(items => reminderForDate(items, name, value || null, previous));
    await savePlanner(dateChange(name, value));
  };
  const due = row => <Due row={{ name: row.key, due: row.date }} name={row.label} reminder={dateReminder(reminders, row.key)} onSave={saveDate} onRemoveReminder={id => setReminders(items => removeReminder(items, id))} />;
  const startOf = task => (drag?.id === task.id ? drag.start : task.start);
  const clamp = (task, start) => Math.max(0, Math.min(DAYS - task.days, start));

  const down = (event, task) => {
    if (event.button !== 0) return;
    gesture.current = { id: task.id, x: event.clientX, width: event.currentTarget.parentElement.getBoundingClientRect().width / DAYS };
    dragged.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event, task) => {
    const from = gesture.current;
    if (from?.id !== task.id) return;
    if (Math.abs(event.clientX - from.x) > 4) dragged.current = true;
    if (dragged.current) setDrag({ id: task.id, start: clamp(task, task.start + Math.round((event.clientX - from.x) / from.width)) });
  };
  const up = (task) => {
    gesture.current = null;
    if (drag?.id === task.id && drag.start !== task.start) onMove(task, drag.start);
    setDrag(null);
  };
  const keys = (event, task) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    onMove(task, clamp(task, task.start + step));
  };

  const over = plan.over.length;
  const head = (
    <div className="pp-head">
      <div>
        <h1>Next three weeks</h1>
        {plan.limit != null && <p className={over ? 'pp-late' : ''} role="status">{over ? `${over} day${over === 1 ? ' needs' : 's need'} more than your ${hoursWords(plan.limit)}` : `Every day fits in your ${hoursWords(plan.limit)}`}</p>}
      </div>
      {canUndo && <button type="button" className="pp-btn" onClick={onUndo}>Undo</button>}
    </div>
  );

  if (!chosen.length && !plan.tasks.length) {
    return (
      <>
        {intro}
        {head}
        <div className="pp-empty">
          {/* Before there are schools, the plan names the same first step as the rest of the product. */}
          <p>{step && step.id !== 'choose' ? `Nothing to plan yet. First: ${step.title.charAt(0).toLowerCase()}${step.title.slice(1)}.` : 'Nothing to plan yet. Choose your schools and your tasks appear here.'}</p>
          <div className="pp-row">
            {step && step.id !== 'choose'
              ? <button type="button" className="pp-btn pp-primary" onClick={onStep}>{step.actionLabel}</button>
              : <button type="button" className="pp-btn pp-primary" onClick={onSchools}>Go to Schools</button>}
            <button type="button" className="pp-btn" onClick={onAsk}>Ask the advisor</button>
          </div>
        </div>
      </>
    );
  }

  const top = Math.max(plan.limit || 0, ...plan.loads, 1);
  const byDay = DAY_NUMBERS.map(day => ({ day, tasks: active.filter(task => day >= task.start && day < task.start + task.days), due: chosen.filter(row => row.due === day) }))
    .filter(item => item.tasks.length || item.due.length);

  return (
    <>
      {intro}
      {head}
      {problem && <p className="pp-late pp-pad" role="alert">{problem}</p>}
      <div className="pp-plan-tools">
        <Limit limit={plan.limit} onLimit={onLimit} />
        <p className="pp-note">Hours are estimates. Deadlines are only the dates you add.</p>
      </div>

      <div className="pp-gantt">
        <div className="pp-gantt-in">
          <div className="pp-g pp-g-days">
            <span />
            <div ref={track}>{DAY_NUMBERS.map(day => (
              <span key={day} className={day === 0 ? 'pp-today' : ''} title={dayName(day, now, { weekday: 'long', day: 'numeric', month: 'long' })}>
                <span className="pp-vh">{dayName(day, now, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                <span aria-hidden="true">
                  <small>{dayName(day, now, { weekday: 'short' }).slice(0, 2)}</small>
                  {dayName(day, now, { day: 'numeric' })}
                  <small>{day === 0 ? 'Today' : dayKey(day, now).endsWith('-01') ? dayName(day, now, { month: 'short' }) : '\u00a0'}</small>
                </span>
              </span>
            ))}</div>
          </div>
          <div className="pp-g">
            <span>Your time<small>Hours a day</small></span>
            <div className="pp-load" role="img" aria-label={plan.loads.map((hours, day) => `${dayName(day, now)}: ${hoursWords(hours)}`).join(', ')}>
              {plan.loads.map((hours, day) => (
                <i key={day} className={plan.over.includes(day) ? 'pp-over' : ''} style={{ height: `${(hours / top) * 76}px` }}>{plan.over.includes(day) && <em>{hoursText(hours)}</em>}</i>
              ))}
              {plan.limit != null && <b style={{ bottom: `${(plan.limit / top) * 76}px` }}><span>{`${hoursText(plan.limit)} h limit`}</span></b>}
            </div>
          </div>
          {plan.rows.map(row => {
            const own = active.filter(task => task.row === row.key);
            const fits = Object.fromEntries(own.map(task => [task.id, fitLabel(task, task.start, dayWidth)]));
            const { placed, count } = lanes(own.map(task => ({ ...task, start: fits[task.id].from, days: fits[task.id].to - fits[task.id].from })));
            const lane = Object.fromEntries(placed.map(task => [task.id, task.lane]));
            const heights = Array.from({ length: count }, (_, i) => Math.max(32, ...placed.filter(task => task.lane === i).map(task => fits[task.id].height)));
            const tops = heights.map((_, i) => heights.slice(0, i).reduce((sum, h) => sum + h + 6, 3));
            const dated = row.due != null && row.due >= 0 && row.due < DAYS;
            return (
              <div className="pp-g pp-g-row" key={row.key || 'all'}>
                <span><span dir="auto">{row.label}</span>{row.key && due(row)}</span>
                <div style={{ height: `${heights.reduce((sum, h) => sum + h + 6, 0) + (dated ? 20 : 0)}px` }}>
                  {own.map(task => (
                    <button type="button" key={task.id}
                      className={`pp-bar${fits[task.id].side ? ' pp-short' : ''}${fits[task.id].side === 'left' ? ' pp-left' : ''}${startOf(task) === 0 ? ' pp-now' : ''}${row.due != null && startOf(task) + task.days > Math.max(0, row.due) ? ' pp-lateness' : ''}${drag?.id === task.id ? ' pp-drag' : ''}`}
                      style={{ ...place(startOf(task), task.days), top: `${tops[lane[task.id]]}px`, height: `${heights[lane[task.id]]}px` }}
                      aria-label={`${task.title}, ${row.label}, starts ${dayName(task.start, now)}, ${task.days} days, ${hoursWords(task.hours)} a day. Arrow keys move it`}
                      aria-pressed={open === task.id}
                      onPointerDown={event => down(event, task)} onPointerMove={event => move(event, task)} onPointerUp={() => up(task)} onPointerCancel={() => { gesture.current = null; setDrag(null); }}
                      onKeyDown={event => keys(event, task)}
                      onClick={() => { if (dragged.current) { dragged.current = false; return; } setOpen(task.id); }}
                     ><span dir="auto" style={fits[task.id].side ? { width: `${fits[task.id].width}px` } : undefined}>{task.title}</span></button>
                  ))}
                  {row.key && essaysLocked && <p className="pp-row-locked">Essays open with the AI plan</p>}
                  {row.due != null && row.due >= 0 && row.due < DAYS && <div className="pp-deadline" style={{ left: `${(row.due / DAYS) * 100}%` }}><span>{`Due ${dayName(row.due, now)}`}</span></div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pp-days">
        {chosen.map(row => <div className="pp-day-school" key={row.key}><span dir="auto">{row.label}{essaysLocked && <small>Essays open with the AI plan</small>}</span>{due(row)}</div>)}
        {byDay.map(({ day, tasks, due: ending }) => (
          <section key={day}>
            <h2 className={plan.over.includes(day) ? 'pp-late' : ''}>{`${day === 0 ? 'Today, ' : ''}${dayName(day, now, { weekday: 'short', day: 'numeric', month: 'short' })}`}<span>{`${hoursText(plan.loads[day])} h`}</span></h2>
            {ending.map(row => <p className="pp-due-line" key={row.key}>{`${row.label} is due`}</p>)}
            {tasks.map(task => {
              const row = plan.rows.find(item => item.key === task.row);
              return (
                <div className="pp-day-task" key={task.id}>
                  <button type="button" className="pp-day-name" onClick={() => setOpen(task.id)}>{task.title}<small>{`${row.label}, about ${hoursText(task.hours)} h`}</small></button>
                  <button type="button" className="pp-btn" aria-label={`Move ${task.title} a day earlier`} disabled={task.start <= 0} onClick={() => onMove(task, task.start - 1)}>Earlier</button>
                  <button type="button" className="pp-btn" aria-label={`Move ${task.title} a day later`} disabled={task.start >= DAYS - task.days} onClick={() => onMove(task, task.start + 1)}>Later</button>
                </div>
              );
            })}
          </section>
        ))}
      </div>

      {selected && (
        <Detail task={selected} row={plan.rows.find(row => row.key === selected.row)} now={now} reminders={reminders} setReminders={setReminders}
          onMove={onMove} onTask={onTask} onDone={onDone} onOpenEssay={onOpenEssay} onProfile={onProfile} onClose={() => setOpen(null)} />
      )}

      {(done.length > 0 || plan.timeline) && (
        <div className="pp-foot">
          {done.length > 0 && (
            <details className="pp-more-block">
              <summary>{`Done (${done.length})`}</summary>
              {done.map(task => <p key={task.id} dir="auto">{task.title} <button type="button" className="pp-link" onClick={() => onDone(task)}>Not done</button></p>)}
            </details>
          )}
          {plan.timeline && (
            <details className="pp-more-block">
              <summary>Typical timing for this degree</summary>
              {plan.timeline.rows.map(item => (
                <p key={item.label}>{`${item.label}: ${new Date(plan.timeline.year, item.start).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}${item.length > 1 ? ` to ${new Date(plan.timeline.year, item.start + item.length - 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : ''}`}</p>
              ))}
              <p>{plan.timeline.note}</p>
            </details>
          )}
        </div>
      )}
    </>
  );
}
