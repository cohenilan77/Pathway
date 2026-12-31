// One school beside the chat: what is done, what is next, and its date.
import React, { useEffect, useRef, useState } from 'react';
import { dateChange, dateReminder, reminderForDate } from '../../../lib/planner.js';
import { removeReminder } from '../../../lib/reminders.js';
import { degreeInfo } from '../../../lib/degrees.js';
import { peopleChange, sentChange } from '../../../lib/school-progress.js';
import { formatDue } from '../../../lib/platform-view.js';
import { Due } from '../platform/SchoolsScreen.jsx';
import { OkIcon } from '../platform/icons.jsx';
import SchoolReply from './SchoolReply.jsx';
import SchoolFacts from './SchoolFacts.jsx';
import { replyChange } from '../../../lib/school-reply.js';
import { intoView } from '../../lib/intoView.js';

const day = value => String(formatDue(value) || '').replace(/ \d{4}$/, '');

export default function SchoolPanel({ profile, item, name, fileName, locked, planner, savePlanner, reminders, setReminders, showToast, onCv, onTest, onStory, onEssay, onPlan, onClose, onChange, assist, onQuestion }) {
  const closeRef = useRef(null);
  useEffect(() => { closeRef.current?.focus({ preventScroll: true }); }, [item.school]);
  const { school } = item;
  const [asking, setAsking] = useState('');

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

  const unwritten = item.parts.find(part => part.id === 'essay')?.note === 'Not started';

  // The main document and who vouches go by their names for this degree.
  const degree = degreeInfo(profile);
  const rows = {
    cv: { title: 'CV', note: part => (part.done ? <span translate="no">{fileName || 'cv'}</span> : 'Add it once, for every school'), run: onCv },
    test: { title: 'Tests', note: part => (part.done ? part.note : 'SAT, ACT or English, if this school asks'), run: onTest },
    story: { title: 'Your story', note: part => (part.done ? 'Shared by all your schools' : locked ? 'Opens with the AI plan' : 'Why you, and why now'), run: locked ? onPlan : onStory, lock: locked },
    essay: { title: degree.doc || 'Essays', note: part => (locked ? 'Opens with the AI plan' : part.note), run: onEssay, lock: locked },
    people: { title: degree.people || 'Recommenders', note: part => (part.done ? 'Everyone said yes' : 'Tap when everyone has said yes'), run: () => tick(peopleChange(school, !item.parts.find(part => part.id === 'people').done)), tick: true },
    sent: { title: 'Send it', note: part => (part.done ? (day(part.date) ? `Sent on ${day(part.date)}` : 'Sent') : 'Tap when your application is in'), run: () => (!item.sent && unwritten ? setAsking(school) : send()), tick: true },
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
        {assist && <SchoolFacts key={school} school={school} assist={assist} planner={planner} date={item.date} sent={item.sent} locked={locked} onPlans={onPlan}
          onUseDate={value => saveDate(school, value, item.date).catch(problem => showToast(problem.message || 'Not saved. Try again.'))} onUseQuestion={question => onQuestion(school, question)} />}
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
        {item.sent && <SchoolReply reply={item.reply} onSave={id => tick(replyChange(planner, school, id))} />}
        {asking === school && !item.sent && (
          <div className="pj-row" ref={intoView} role="alert">
            <p>{degree.doc === 'Essays' ? 'Your essay is not written yet. Mark it as sent anyway?' : 'Your main document is not written here yet. Mark it as sent anyway?'}</p>
            <button type="button" className="pj-btn" onClick={() => { setAsking(''); send(); }}>Mark as sent</button>
            <button type="button" className="pj-link" onClick={() => setAsking('')}>Cancel</button>
          </div>
        )}
        <button type="button" className="pj-link" onClick={onChange}>Change my schools</button>
      </div>
    </aside>
  );
}
