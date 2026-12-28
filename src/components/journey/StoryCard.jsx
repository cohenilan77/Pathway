// The application story: what it is, where it leads, what proves it and what
// may be questioned. The rest opens on request.
import React from 'react';
import { renderFormattedText } from '../../lib/formatText.jsx';

const Items = ({ items, answer }) => (
  <ul>{items.map(item => <li key={item.title}><b dir="auto">{item.title}</b>{item.detail && <span dir="auto">{answer && <em>Your answer: </em>}{item.detail}</span>}</li>)}</ul>
);

export default function StoryCard({ view, busy, onConfirm, onChange }) {
  const more = view.why.length || view.schools.length || view.lead.length || view.quiet.length || view.others.length || view.moreProof.length || view.moreRisks.length || view.full;
  return (
    <section className="pj-story" aria-label="Your application story">
      <header>
        <p>Your story<i data-done={view.confirmed || undefined}>{view.confirmed ? 'Confirmed' : 'Draft'}</i></p>
        {view.title && <h2 dir="auto">{view.title}</h2>}
        {view.pitch && <span dir="auto">{view.pitch}</span>}
      </header>
      {view.path.length > 1 && (
        <ol className="pj-story-path" style={{ '--steps': view.path.length }} aria-label="Where it leads">
          {view.path.map(item => <li key={item.label}><b>{item.label}</b><span dir="auto">{item.text}</span></li>)}
        </ol>
      )}
      {(view.proof.length > 0 || view.risks.length > 0) && (
        <div className="pj-cols">
          {view.proof.length > 0 && <div className="pj-strong"><h3>What proves it</h3><Items items={view.proof} /></div>}
          {view.risks.length > 0 && <div className="pj-gaps"><h3>What they may question</h3><Items items={view.risks} answer /></div>}
        </div>
      )}
      {!!more && (
        <details>
          <summary>{view.schools.length ? 'Why this degree, each school and more' : 'Why this degree and more'}</summary>
          {view.why.map(item => <div key={item.title}><h3>{item.title}</h3><p dir="auto">{item.detail}</p></div>)}
          {view.schools.length > 0 && <div><h3>For each school</h3><Items items={view.schools} /></div>}
          {view.lead.length > 0 && <div><h3>Lead with</h3><p>{view.lead.join(' · ')}</p></div>}
          {view.quiet.length > 0 && <div><h3>Keep in the background</h3><p>{view.quiet.join(' · ')}</p></div>}
          {view.moreProof.length > 0 && <div><h3>More proof</h3><Items items={view.moreProof} /></div>}
          {view.moreRisks.length > 0 && <div><h3>Other questions</h3><Items items={view.moreRisks} answer /></div>}
          {view.others.length > 0 && <div><h3>Directions not chosen</h3><Items items={view.others} /></div>}
          {view.full && <details><summary>The full draft</summary><div className="pj-story-full" dir="auto">{renderFormattedText(view.full)}</div></details>}
        </details>
      )}
      {onConfirm && !view.confirmed && (
        <div className="pj-row pj-act">
          <button type="button" className="pj-btn pj-primary" disabled={busy} onClick={onConfirm}>Yes, this is my story</button>
          <button type="button" className="pj-link" disabled={busy} onClick={onChange}>Change something</button>
        </div>
      )}
    </section>
  );
}
