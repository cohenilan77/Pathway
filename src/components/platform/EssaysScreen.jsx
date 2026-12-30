// Essays: the drafts, one page, and the review's notes marked in it. Nothing
// changes the text without a click.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { essayNotes, markPieces } from '../../../lib/essay-notes.js';
import { insightNotes } from '../../../lib/saved-shapes.js';
import { shortNames, visibleSchools } from '../../../lib/platform-view.js';
import { EssayReview } from '../candidate/Documents.jsx';
import ScreenHint from './ScreenHint.jsx';
import { BUBBLES } from '../../lib/platformShell.js';

const count = text => String(text || '').trim().split(/\s+/).filter(Boolean).length;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Grows with its text, so the page scrolls and the marks stay under the words.
function useGrow(ref, value) {
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return undefined;
    const fit = () => { field.style.height = '0px'; field.style.height = `${field.scrollHeight}px`; };
    fit();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(([entry]) => {
      if (entry.contentRect.width !== field.dataset.width * 1) { field.dataset.width = entry.contentRect.width; fit(); }
    });
    watch?.observe(field);
    return () => watch?.disconnect();
  }, [ref, value]);
}

// The sheet folds with a button of its own; elsewhere the browser's does it.
function Fold({ sheet, title, children }) {
  const [open, setOpen] = useState(false);
  if (!sheet) return <details className="pp-more-block"><summary>{title}</summary>{children}</details>;
  return (
    <div className="pj-fold">
      <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}>{title}<span aria-hidden="true">{open ? '−' : '+'}</span></button>
      {open && <div className="pj-fold-body">{children}</div>}
    </div>
  );
}

export default function EssaysScreen(props) {
  const {
    essayText, setEssayText, essaySchool, setEssaySchool, essayQuestion, setEssayQuestion, essays, selectEssaySchool,
    chosenSchools, programs, profile, documents, saveEssayToDocuments, rewriteEssay, analyzeEssay, rewriteNote, undoRewrite,
    applySuggestion, dismissRewriteNote, essayReview, reviewError, insights, busy, sessionLoading, noteIndex, onSelectNote, noteCard, onNoteAction, onDocuments,
    // As a sheet over the chat: the draft beside its note cards, one button per
    // essay, and the wait shown as a card.
    sheet, work, cards, dock,
  } = props;
  const textRef = useRef(null);
  const promptRef = useRef(null);
  const [reading, setReading] = useState(false);
  const [schoolName, setSchoolName] = useState('');
  const statement = !!props.docName && props.docName !== 'essay';
  useGrow(textRef, essayText);
  useGrow(promptRef, essayQuestion);

  const { chosen } = useMemo(() => visibleSchools({ programs, chosen: chosenSchools, profile }), [programs, chosenSchools, profile]);
  const names = useMemo(() => [...new Set([...chosen, ...Object.keys(essays || {}).filter(name => name && essays[name]?.text?.trim()), ...(essaySchool ? [essaySchool] : [])])], [chosen, essays, essaySchool]);
  const short = useMemo(() => shortNames(names), [names]);
  const items = !essaySchool && (essayText.trim() || !names.length) ? [...names, ''] : names;

  // Open the first school's page rather than an empty one without a name.
  useEffect(() => {
    if (!sessionLoading && !essaySchool && !essayText.trim() && names[0]) selectEssaySchool(names[0]);
  }, [sessionLoading, names[0]]);

  const problem = reviewError && reviewError.school === (essaySchool || '') ? reviewError.message : '';
  const review = essayReview && (essayReview.school || '') === (essaySchool || '') ? essayReview : null;
  const notes = useMemo(() => essayNotes(review, essayText), [review, essayText]);
  const pieces = useMemo(() => markPieces(essayText, notes), [essayText, notes]);
  const openNotes = notes.filter(note => !note.done).length;
  const noteRow = note => (
    <button type="button" key={note.index} aria-pressed={note.index === noteIndex} onClick={() => onSelectNote(note.index)}>
      <span dir="auto">{note.issue || note.suggestion}</span>
      <small>{note.done ? (note.done.kind === 'accepted' ? 'Accepted' : note.done.kind === 'answered' ? 'Answered' : 'Left as it is') : note.at != null ? '' : 'General note'}</small>
    </button>
  );
  const draft = !!essayText.trim();
  const versions = (documents || []).filter(doc => doc.type === 'essay' && (doc.linkedSchool || '') === (essaySchool || '') && doc.status !== 'Archived')
    .sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0));
  const words = count(essayText);
  const saved = insightNotes(insights);
  const label = name => (name ? short[name] || name : 'Draft without a school');
  const status = (name) => {
    const text = name === essaySchool ? essayText : essays?.[name]?.text;
    if (name === essaySchool && openNotes) return `${plural(openNotes, 'note')} to look at`;
    return count(text) ? plural(count(text), 'word') : 'Not started';
  };

  const feedback = async () => {
    setReading(true);
    onSelectNote(null);
    await analyzeEssay();
    setReading(false);
  };
  const openAt = () => {
    const field = textRef.current;
    if (!field || field.selectionStart !== field.selectionEnd) return;
    const note = notes.find(item => item.at != null && field.selectionStart > item.at && field.selectionStart < item.at + item.length);
    if (note) onSelectNote(note.index);
  };

  const tools = (
    <div className="pp-tools">
      <span>{plural(words, 'word')}</span>
      {/* While feedback is out, or did not come, its card carries the button. */}
      {!work && <button type="button" className={`pp-btn${sheet && openNotes ? '' : ' pp-primary'}`} disabled={busy || !draft} onClick={feedback}>{review ? (sheet ? 'Get new feedback' : 'Read it again') : 'Get feedback'}</button>}
      {!sheet && <button type="button" className="pp-btn" disabled={busy || !draft} onClick={() => rewriteEssay()}>Rewrite</button>}
      <button type="button" className="pp-btn" disabled={!draft} onClick={saveEssayToDocuments}>{sheet && BUBBLES ? 'Save to Files' : 'Save to Documents'}</button>
    </div>
  );

  if (sessionLoading) {
    return <><div className="pp-head"><div><h1>Essays</h1></div></div><p className="pp-empty" role="status">Loading your essays…</p></>;
  }
  const Column = sheet ? 'div' : React.Fragment;
  const column = name => (sheet ? { className: name } : {});

  return (
    <div className="pp-essays">
      {!sheet && <nav className="pp-essay-list" aria-label="Your essays">
        {items.map(name => (
          <button type="button" key={name || 'none'} aria-current={name === (essaySchool || '') ? 'page' : undefined} onClick={() => { if (name !== essaySchool) selectEssaySchool(name); onSelectNote(null); }}>
            {label(name)}<small>{status(name)}</small>
          </button>
        ))}
      </nav>}
      <div className="pp-page">
        <h1 className="pp-vh">Essays</h1>
        <Column {...column('pj-essay-draft')}>
        {/* Beside the chat the bubbles choose the school, so only other drafts need a button. */}
        {sheet && items.length > 0 && items[0] !== '' && !(dock && items.every(name => chosen.includes(name))) && (
          <div className="pj-picks" role="group" aria-label="Choose an essay">
            {items.map(name => (
              <button type="button" key={name || 'none'} aria-pressed={name === (essaySchool || '')} onClick={() => { if (name !== essaySchool) { selectEssaySchool(name); onSelectNote(null); } }}>
                {label(name)}<small>{status(name)}</small>
              </button>
            ))}
          </div>
        )}
        {!sheet && items.length > 1 && items[0] !== '' && (
          <select className="pp-essay-pick" aria-label="Choose an essay" value={essaySchool || ''} onChange={event => { selectEssaySchool(event.target.value); onSelectNote(null); }}>
            {items.map(name => <option key={name || 'none'} value={name}>{`${label(name)}, ${status(name)}`}</option>)}
          </select>
        )}
        {!essaySchool && (
          <form className="pp-school-name" onSubmit={event => { event.preventDefault(); if (schoolName.trim()) setEssaySchool(schoolName.trim()); }}>
            <input value={schoolName} onChange={event => setSchoolName(event.target.value)} placeholder="Which school is this for?" aria-label="School" />
            <button type="submit" className="pp-btn" disabled={!schoolName.trim()}>Set school</button>
          </form>
        )}
        {sheet && <label className="pj-label" htmlFor="pj-question">{statement ? 'Question' : 'Essay question'}</label>}
        <textarea ref={promptRef} id={sheet ? 'pj-question' : undefined} className="pp-prompt" rows={1} dir="auto" value={essayQuestion} onChange={event => setEssayQuestion(event.target.value)} placeholder={statement ? `Paste the school\u2019s question for your ${props.docName}` : 'Paste the essay question from the school'} aria-label={statement ? 'Question' : 'Essay question'} />
        {!sheet && tools}
        {!sheet && reading && <p className="pp-note" role="status">Reading your draft… Your text is not changed.</p>}
        {!reading && busy && <p className="pp-note" role="status">The advisor is working…</p>}
        {problem && (
          <div className="pp-notice pp-inline" role="alert">
            <p>{problem} Your draft is unchanged.</p>
            <button type="button" className="pp-btn" disabled={busy} onClick={feedback}>Try again</button>
          </div>
        )}
        {rewriteNote && rewriteNote.school === essaySchool && (
          <div className="pp-rewrite" role="status">
            <div className="pp-tools">
              <b>{rewriteNote.suggestion ? 'Suggested text. Your draft is unchanged.' : 'Rewrite added.'}</b>
              {rewriteNote.suggestion
                ? <><button type="button" className="pp-btn" onClick={applySuggestion}>Use it</button><button type="button" className="pp-btn" onClick={dismissRewriteNote}>Dismiss</button></>
                : <button type="button" className="pp-btn" onClick={undoRewrite}>Undo</button>}
            </div>
            {rewriteNote.suggestion && <p dir="auto">{rewriteNote.suggestion}</p>}
          </div>
        )}
        <div className="pp-editor">
          <div className="pp-marks" aria-hidden="true" dir="auto">
            {pieces.map((piece, i) => (piece.index == null ? <span key={i}>{piece.text}</span> : <mark key={i} className={piece.index === noteIndex ? 'pp-picked' : notes.find(note => note.index === piece.index)?.done ? 'pj-added' : ''}>{piece.text}</mark>))}
          </div>
          <textarea ref={textRef} id="pp-essay" rows={1} dir="auto" value={essayText} onChange={event => setEssayText(event.target.value)} onClick={openAt} placeholder="Write or paste your draft here." aria-label={`Essay draft${essaySchool ? ` for ${label(essaySchool)}` : ''}`} />
        </div>

        {sheet && tools}
        </Column>
        <Column {...column('pj-essay-side')}>
        {work}
        {sheet && cards}
        {!sheet && notes.length > 0 && (
          <section className="pp-notes" aria-label="Notes on this draft">
            {/* The heading counts only what is listed under it. */}
            <h2>{openNotes ? `${plural(openNotes, 'note')} to look at` : 'Every note looked at'}</h2>
            {notes.filter(note => !note.done).map(noteRow)}
            {openNotes < notes.length && (
              <>
                <h3>{`Done (${notes.length - openNotes})`}</h3>
                {notes.filter(note => note.done).map(noteRow)}
              </>
            )}
          </section>
        )}
        {(review || saved.length > 0) && (
          <Fold sheet={sheet} title="Full feedback">
            {review && <EssayReview review={{ ...review, specificFeedback: [] }} />}
            {saved.map((text, i) => <p key={i} dir="auto">{text}</p>)}
          </Fold>
        )}
        {versions.length > 0 && (
          <Fold sheet={sheet} title={`Saved versions (${versions.length})`}>
            {versions.map(doc => (
              <details key={doc.id}>
                <summary>{doc.name}</summary>
                <p className="pp-version" dir="auto">{doc.text}</p>
              </details>
            ))}
            {!sheet && <button type="button" className="pp-link" onClick={onDocuments}>All documents</button>}
          </Fold>
        )}
        </Column>
      </div>
      {noteCard && (
        <div className="pp-sheet" role="dialog" aria-label="Note">
          <ScreenHint hint={noteCard} onAction={onNoteAction} />
          <button type="button" className="pp-btn" onClick={() => onSelectNote(null)}>Close</button>
        </div>
      )}
    </div>
  );
}
