// The advisor's line about what is on screen. Shown only, never saved.
import React from 'react';

export default function ScreenHint({ hint, onAction }) {
  return (
    <section className="pp-hint" aria-label={`Advisor on ${hint.label}`}>
      <p className="pp-on">{hint.label}</p>
      <p dir="auto">{hint.text}</p>
      {hint.detail && <p className="pp-note" dir="auto">{hint.detail}</p>}
      {hint.quote && !hint.insert && <blockquote className="pp-diff" dir="auto">{hint.quote}</blockquote>}
      {(hint.remove || hint.insert) && (
        <div className="pp-diff" dir="auto">
          {hint.remove && <del>{hint.remove}</del>}
          {hint.insert && <ins>{hint.insert}</ins>}
        </div>
      )}
      {hint.caution && <p className="pp-note">{hint.caution}</p>}
      {hint.actions?.length > 0 && (
        <div className="pp-acts">
          {hint.actions.map(action => <button type="button" key={action.label} disabled={action.disabled} onClick={() => onAction(action)}>{action.label}</button>)}
        </div>
      )}
    </section>
  );
}
