// The chosen schools at the top: days left, and a ring that fills as the
// application gets closer to being sent.
import React from 'react';
import { formatDue } from '../../../lib/platform-view.js';
import { replyShown } from '../../../lib/school-reply.js';
import { OkIcon } from '../platform/icons.jsx';

const ROUND = 2 * Math.PI * 47;

export function face(item) {
  if (item.sent) return { mark: <OkIcon />, unit: 'Sent', label: replyShown(item.reply) || 'Sent' };
  if (item.days == null) return { mark: '?', unit: 'date', label: 'Add date' };
  if (item.days < 0) return { mark: '!', unit: 'past', label: 'Date passed' };
  return { mark: item.days, unit: item.days === 1 ? 'day' : 'days', label: item.days > 300 ? formatDue(item.date) : formatDue(item.date).replace(/ \d{4}$/, '') };
}

export default function SchoolBubbles({ items, names, open, onOpen }) {
  if (!items.length) return null;
  return (
    <nav className="pj-bubbles" aria-label="My schools" data-many={items.length > 3 || undefined}>
      {items.map((item, index) => {
        const { mark, unit, label } = face(item);
        return (
          <button type="button" key={item.school} data-colour={item.colour} data-size={Math.min(index, 2)} aria-expanded={open === item.school} title={item.school}
            onClick={() => onOpen(item.school)}>
            <span className="pj-bubble">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="47" />
                {item.share > 0 && <circle className="pj-bubble-done" cx="50" cy="50" r="47" strokeDasharray={`${item.share * ROUND} ${ROUND}`} />}
              </svg>
              <span><b>{mark}</b><small>{unit}</small></span>
            </span>
            <span className="pj-bubble-name"><b translate="no">{names[item.school] || item.school}</b><small>{label}</small></span>
          </button>
        );
      })}
    </nav>
  );
}
