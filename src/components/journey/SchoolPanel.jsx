// One school beside the chat: what is done, what is next, and its date.
import React, { useEffect, useRef } from 'react';
import { dateChange, dateReminder, reminderForDate } from '../../../lib/planner.js';
import { removeReminder } from '../../../lib/reminders.js';
import { peopleChange, sentChange } from '../../../lib/school-progress.js';
import { formatDue } from '../../../lib/platform-view.js';
import { Due } from '../platform/SchoolsScreen.jsx';
import { OkIcon } from '../platform/icons.jsx';

const day = value => String(formatDue(value) || '').replace(/ \d{4}$/, '');

export default function SchoolPanel({ item, name, fileName, locked, planner, savePlanner, reminders, setReminders, showToast, onCv, onTest, onStory, onEssay, onPlan, onClose, onChange }) {
  const closeRef = useRef(null);
  useEffect(() => { closeRef.current?.focus({ preventScroll: true }); }, [item.school]);
  const { school } = item;

  const saveDate = async (_, value, previous) => {
    if (!item.sent) setReminders(items => reminderForDate(items, school, value || null, previous));
    await savePlanner(dateChange(school, value));
  };
  const tick = async (change) => {
    try { await savePlanner(change); } catch (problem) { showToast(problem.message || 'Not saved. Try again.'); }
  };
  // Once it is in, there is nothing left to remind about. The tick stays when a
  // save has to be sent again, so the reminder goes with the tick.
  const send = () => {
    if (item.date) setReminders(items => (item.sent ? reminderForDate(items, school, item.date, null) : reminderForDate(items, school, null, item.date)));
    return tick(sentChange(school, !item.sent));
  };

  const rows = {
    cv: { title: 'CV', note: part => (part.done ? <span translate="no">{fileName || 'cv'}</span> : 'Add it once, for every school'), run: onCv },
    test: { title: 'Tests', note: part => (part.done ? 'All done' : 'SAT, ACT or English, if this school asks'), run: onTest },
    story: { title: 'Your story', note: part => (part.done ? 'Shared by all your schools' : locked ? 'Opens with the AI plan' : 'Why you, and why now'), run: locked ? onPlan : onStory, lock: locked },
    essay: { title: 'Essay', note: part => (locked ? 'Opens with the AI plan' : part.note), run: onEssay, lock: locked },
    people: { title: 'Recommenders', note: part => (part.done ? 'Everyone said yes' : 'Tap when everyone has said yes'), run: () => tick(peopleChange(school, !item.parts.find(part => part.id === 'people').done)), tick: true },
    sent: { title: 'Send it', note: part => (part.done ? (day(part.date) ? `Sent on ${day(part.date)}` : 'Sent') : 'Tap when your application is in'), run: send, tick: true },
  };

  return (
    <aside className="pj-dock pj-school-panel" data-colour={item.colour} aria-label="School">
      <header className="pj-dock-head">
        <h2 translate="no" dir="auto">{name}</h2>
        <button ref={closeRef} type="button" className="pj-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      </header>
      <div className="pj-dock-body">
        <div className="pj-row-card pj-row-date" data-next={(!item.date && !item.sent) || undefined}>
          <span><b>Due date</b><small>{item.date ? 'Check it on the school’s site' : 'It is on the school’s site'}</small></span>
          <div className="pj-date"><Due key={school} row={{ name: school, due: item.date }} name={name} reminder={dateReminder(reminders, school)} onSave={saveDate} onRemoveReminder={id => setReminders(items => removeReminder(items, id))} /></div>
        </div>
        {item.parts.map((part) => {
          const row = rows[part.id];
          return (
            <button type="button" key={part.id} className="pj-row-card" data-done={part.done || undefined} data-next={(item.date && item.next === part.id) || undefined}
              aria-pressed={row.tick ? part.done : undefined} onClick={row.run}>
              <i aria-hidden="true">{part.done && <OkIcon />}</i>
              <span><b>{row.title}</b><small>{row.note(part)}</small></span>
              {!row.tick && <svg className="pj-go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>}
            </button>
          );
        })}
        <button type="button" className="pj-link" onClick={onChange}>Change my schools</button>
      </div>
    </aside>
  );
}
