// What the school answered, on its own card. Tapping the marked one clears it.
import React from 'react';
import { REPLIES } from '../../../lib/school-reply.js';

export default function SchoolReply({ reply, onSave }) {
  return (
    <div className="pj-row-card pj-reply">
      <span>
        <b>Their reply</b>
        {!reply && <small>Tap it when they answer</small>}
        <span className="pj-reply-picks" role="group" aria-label="Their reply">
          {REPLIES.map(item => <button type="button" key={item.id} aria-pressed={reply === item.id} onClick={() => onSave(reply === item.id ? null : item.id)}>{item.label}</button>)}
        </span>
      </span>
    </div>
  );
}
