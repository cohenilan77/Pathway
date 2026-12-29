// The review's notes as cards beside the draft. One is open at a time: what is
// weak, why a reader would care, other wording, and what to do about it.
import React from 'react';
import { noteHint } from '../../../lib/platform-hints.js';

export default function NoteCards({ notes, openIndex, onOpen, actionsFor, onAction }) {
  if (!notes.length) return null;
  const waiting = notes.filter(note => !note.done);
  const done = notes.filter(note => note.done);
  const card = (note) => {
    const open = note.index === openIndex;
    const hint = noteHint(note);
    const wording = note.replacement && !note.done ? note.replacement : '';
    // Without a reason from the review there is no "why" to show.
    const advice = [note.issue ? note.suggestion : '', note.ask].filter(Boolean).join(' ');
    return (
      <article key={note.index} className="pj-note" data-open={open || undefined} data-done={note.done ? true : undefined}>
        <button type="button" className="pj-note-head" aria-expanded={open} onClick={() => onOpen(open ? -1 : note.index)}>
          <span className="pj-note-n" aria-hidden="true">{note.index + 1}</span>
          <span dir="auto">{note.issue || note.suggestion}</span>
          {note.done && <small>{note.done.kind === 'accepted' ? 'Accepted' : note.done.kind === 'answered' ? 'Answered' : 'Kept as it was'}</small>}
        </button>
        {open && (
          <div className="pj-note-body">
            {note.line && !note.done && <blockquote className={note.at != null ? 'pj-quote-found' : undefined} dir="auto">{note.line}</blockquote>}
            {note.why && <><h4>Why it matters to a reader</h4><p dir="auto">{note.why}</p></>}
            {wording && <><h4>Suggested wording</h4><p className="pj-note-wording" dir="auto">{wording}</p></>}
            {advice && !note.done && <><h4>What to do</h4><p dir="auto">{advice}</p></>}
            {note.done?.kind === 'accepted' && <p>Changed in your draft.</p>}
            {note.done?.kind === 'answered' && <p>Added to your draft, in your words.</p>}
            {!note.line && <p className="pj-note-quiet">This is about the essay as a whole.</p>}
            {hint.caution && <p className="pj-note-quiet">{hint.caution}</p>}
            <div className="pj-row">
              {actionsFor(note, hint).map((action, index) => (
                <button type="button" key={action.label} className={`pp-btn${index === 0 && !note.done ? ' pp-primary' : ''}`} onClick={() => onAction(action, note)}>{action.label}</button>
              ))}
            </div>
          </div>
        )}
      </article>
    );
  };
  return (
    <section className="pj-notes" aria-label="Notes on this draft">
      <h3>{waiting.length ? `${waiting.length} note${waiting.length === 1 ? '' : 's'} to look at` : 'Every note looked at'}</h3>
      {waiting.map(card)}
      {done.length > 0 && <><h3>{`Done (${done.length})`}</h3>{done.map(card)}</>}
    </section>
  );
}
