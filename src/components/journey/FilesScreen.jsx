// Everything saved: the CV, essays and letters. A file takes its colour once it
// is chosen, and chosen files can be sent to the advisor together.
import React, { useState } from 'react';
import { downloadAsDocx, downloadAsPdf } from '../../lib/documentExport.js';
import { OkIcon } from '../platform/icons.jsx';

const KINDS = {
  resume: ['CV', 'CV', 'pink'], essay: ['Essay', 'Essays', 'sky'], ref_letter: ['Letter', 'Letters', 'lime'],
  transcript: ['Transcript', 'Transcripts', 'lilac'], certificate: ['Certificate', 'Certificates', 'peach'], portfolio: ['Portfolio', 'Portfolio', 'peach'],
};
const kindOf = type => KINDS[type] || ['Other', 'Other', 'lilac'];
const day = at => (at ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
const MANY = 6;

export default function FilesScreen({ documents = [], setCandTab, send, archiveDocument, busy }) {
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const [leaving, setLeaving] = useState(null);
  const [chosen, setChosen] = useState(() => new Set());
  const files = documents.filter(doc => doc.status !== 'Archived').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const kinds = Object.keys(KINDS).filter(key => files.some(doc => doc.type === key));
  if (files.some(doc => !KINDS[doc.type])) kinds.push('other');
  // A kind whose last file was archived gives way to all of them.
  const shownKind = kinds.includes(kind) ? kind : 'all';
  const inKind = (doc, key) => key === 'all' || (key === 'other' ? !KINDS[doc.type] : doc.type === key);
  const words = files.length >= MANY ? query.trim().toLowerCase() : '';
  const shown = files.filter(doc => inKind(doc, shownKind))
    .filter(doc => !words || [doc.name, doc.type, doc.source, doc.linkedSchool].filter(Boolean).join(' ').toLowerCase().includes(words));
  const picked = files.filter(doc => chosen.has(doc.id));
  const unseen = picked.filter(doc => !shown.includes(doc)).length;
  const pick = id => setChosen((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const ask = () => {
    const body = picked.map(doc => `# ${doc.name}\nSource: ${doc.source}\nType: ${doc.type}\n\n${doc.text || '[Original file attached without extracted text]'}`).join('\n\n---\n\n');
    setCandTab('advisor');
    send(`Please review these selected documents and tell me what to improve:\n\n${body}`);
  };

  if (!files.length) {
    return (
      <div className="pj-page">
        <section className="pj-empty" data-colour="sky">
          <h2>Your files will be here</h2>
          <p>Your CV, essays and letters are saved here as you work.</p>
          <button type="button" className="pj-btn pj-primary" onClick={() => setCandTab('advisor')}>Go to your advisor</button>
        </section>
      </div>
    );
  }
  return (
    <div className="pj-page">
      {(kinds.length > 1 || files.length >= MANY) && (
        <div className="pj-page-tools">
          {kinds.length > 1 && (
            <div className="pj-tabs" role="group" aria-label="Kind of file">
              {['all', ...kinds].map(key => (
                <button type="button" key={key} aria-pressed={shownKind === key} onClick={() => setKind(key)}>
                  <span>{key === 'all' ? 'All files' : kindOf(key)[1]}</span><small>{files.filter(doc => inKind(doc, key)).length}</small>
                </button>
              ))}
            </div>
          )}
          {files.length >= MANY && <input className="pj-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search files" aria-label="Search files" />}
        </div>
      )}
      {!shown.length && <p className="pj-page-note" role="status">No files match your search.</p>}
      <ul className="pj-files">
        {shown.map((doc) => {
          const on = chosen.has(doc.id);
          const [name, , colour] = kindOf(doc.type);
          return (
            <li key={doc.id} data-colour={colour} data-on={on || undefined}>
              <button type="button" className="pj-file" aria-pressed={on} onClick={() => pick(doc.id)}>
                <i aria-hidden="true">{on ? <OkIcon /> : <svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7zM14 3v4h4" /></svg>}</i>
                <span>
                  <b translate="no" dir="auto">{doc.name}</b>
                  <small><span>{name}</span>{doc.source && <span>{doc.source}</span>}{doc.linkedSchool && !String(doc.name || '').includes(doc.linkedSchool) && <span translate="no">{doc.linkedSchool}</span>}{doc.updatedAt && <span>{day(doc.updatedAt)}</span>}{doc.version > 1 && <span>{`Version ${doc.version}`}</span>}</small>
                  {doc.status === 'Needs review' && <em>Needs review</em>}
                </span>
              </button>
              <div className="pj-file-acts">
                {doc.text && <button type="button" aria-label={`Download as PDF: ${doc.name}`} onClick={() => downloadAsPdf(doc.text, doc.name)}>PDF</button>}
                {doc.text && <button type="button" aria-label={`Download as Word: ${doc.name}`} onClick={() => downloadAsDocx(doc.text, doc.name)}>Word</button>}
                <button type="button" aria-label={`Archive: ${doc.name}`} aria-expanded={leaving === doc.id} onClick={() => setLeaving(doc.id)}>Archive</button>
              </div>
              {leaving === doc.id && (
                <div className="pj-file-sure" role="alertdialog" aria-label="Archive this file?">
                  <p>Archive this file? You can't bring it back here.</p>
                  <div className="pj-row">
                    <button type="button" className="pj-btn pj-primary" onClick={() => { setLeaving(null); if (on) pick(doc.id); archiveDocument(doc.id); }}>Archive</button>
                    <button type="button" className="pj-link" autoFocus onClick={() => setLeaving(null)}>Cancel</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {picked.length > 0 ? (
        <div className="pj-picked" role="status">
          <b>{unseen ? `${picked.length} chosen, ${unseen} not shown here` : `${picked.length} chosen`}</b>
          <button type="button" className="pj-link" onClick={() => setChosen(new Set())}>Clear</button>
          <button type="button" className="pj-btn" disabled={busy} onClick={ask}>Ask what to improve</button>
        </div>
      ) : <p className="pj-page-note">Tap a file to ask your advisor about it.</p>}
    </div>
  );
}
