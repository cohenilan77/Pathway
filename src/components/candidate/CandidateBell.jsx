import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatReminderTime, removeReminder, splitReminders } from '../../../lib/reminders.js';
import Icon from './AdvisorIcon.jsx';
import './advisor.css';

function readIdsFrom(key) {
  try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set(); }
}

// Candidate bell: reminders first, then account updates. The admin bell stays separate.
export default function CandidateBell({ reminders, setReminders, coachReminders = [], onAcknowledge, onOpenReminder, alerts = [], storageKey, now }) {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState(() => readIdsFrom(storageKey));
  const boxRef = useRef(null);
  const buttonRef = useRef(null);
  const { due, upcoming } = splitReminders(reminders, now);
  const updates = useMemo(() => alerts.filter(Boolean).slice(0, 10), [alerts]);
  const unread = updates.filter(item => !readIds.has(item.id)).length;
  const urgent = due.length + coachReminders.length;
  const count = urgent || upcoming.length + unread;

  useEffect(() => { setReadIds(readIdsFrom(storageKey)); }, [storageKey]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = event => { if (!boxRef.current?.contains(event.target)) setOpen(false); };
    const onKey = event => { if (event.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggle = () => {
    // Opening the list is what marks account updates as seen.
    if (!open && unread) {
      const next = new Set([...readIds, ...updates.map(item => item.id)]);
      setReadIds(next);
      try { localStorage.setItem(storageKey, JSON.stringify([...next])); } catch { /* private browsing */ }
    }
    setOpen(value => !value);
  };

  return (
    <div className="pa-bellbox" ref={boxRef}>
      <button ref={buttonRef} type="button" className="pa-bell" onClick={toggle} aria-expanded={open} aria-controls="pa-bell-menu" title="Reminders"
        aria-label={`Reminders: ${urgent} due, ${upcoming.length} coming up${unread ? `, ${unread} new updates` : ''}`}>
        <Icon name="bell" />
        {count > 0 && <b className={urgent ? 'due' : ''}>{count > 9 ? '9+' : count}</b>}
      </button>
      {open && (
        <div id="pa-bell-menu" className="pa-menu" role="region" aria-label="Reminders">
          <h3>Reminders</h3>
          {!urgent && !upcoming.length && <p className="pa-mut">None yet. Set one from the chat or from your next steps.</p>}
          {due.map(item => (
            <div className="pa-r due" key={item.id}>
              <b>{item.title}</b><small>Due now</small>
              <button type="button" onClick={() => { setOpen(false); onOpenReminder(item.id); }}>Open in chat</button>
            </div>
          ))}
          {coachReminders.map(item => (
            <div className="pa-r due" key={item.id}>
              <b>{item.title}</b><small>{item.message || 'From your plan'}</small>
              <button type="button" onClick={() => onAcknowledge?.(item.id)}>Got it</button>
            </div>
          ))}
          {upcoming.map(item => (
            <div className="pa-r" key={item.id}>
              <b>{item.title}</b><small>{formatReminderTime(item.dueAt, now)}</small>
              <button type="button" aria-label={`Turn off: ${item.title}`} onClick={() => { setReminders(list => removeReminder(list, item.id)); buttonRef.current?.focus(); }}>Turn off</button>
            </div>
          ))}
          {updates.length > 0 && <h3 className="pa-menu-sub">Updates</h3>}
          {updates.map(item => <div className="pa-r" key={item.id}><b>{item.title}</b><small>{item.message}</small></div>)}
        </div>
      )}
    </div>
  );
}
