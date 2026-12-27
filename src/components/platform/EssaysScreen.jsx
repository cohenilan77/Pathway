// Essays: the drafts, one page, and the review's notes marked in it. Nothing
// changes the text without a click.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { essayNotes, markPieces } from '../../../lib/essay-notes.js';
import { insightNotes } from '../../../lib/saved-shapes.js';
import { shortNames, visibleSchools } from '../../../lib/platform-view.js';
import { EssayReview } from '../candidate/Documents.jsx';
import ScreenHint from './ScreenHint.jsx';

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

export default function EssaysScreen(props) {
  const {
    essayText, setEssayText, essaySchool, setEssaySchool, essayQuestion, setEssayQuestion, essays, selectEssaySchool,
    chosenSchools, programs, profile, documents, saveEssayToDocuments, rewriteEssay, analyzeEssay, rewriteNote, undoRewrite,
    applySuggestion, dismissRewriteNote, essayReview, reviewError, insights, busy, sessionLoading, noteIndex, onSelectNote, noteCard, onNoteAction, onDocuments,
    // As a sheet over the chat: the draft beside its notes, one picker, and the wait shown as a card.
    sheet, work, opened,
  } = props;
  const textRef = useRef(null);
  const promptRef = useRef(null);
  const [reading, setReading] = useState(false);
  const [schoolName, setSchoolName] = useState('');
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
      <small>{note.done ? (note.done.kind === 'accepted' ? 'Accepted' : 'Left as it is') : note.at != null ? '' : 'General note'}</small>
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
    const note = notes.find(item => item.at != null && field.selectionStart > item.at && field.selectionStart < item.at + item.line.length);
    if (note) onSelectNote(note.index);
  };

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
        {items.length > (sheet ? 0 : 1) && items[0] !== '' && (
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
        <textarea ref={promptRef} className="pp-prompt" rows={1} dir="auto" value={essayQuestion} onChange={event => setEssayQuestion(event.target.value)} placeholder="Paste the essay question from the school" aria-label="Essay question" />
        <div className="pp-tools">
          <span>{plural(words, 'word')}</span>
          {/* While feedback is out, or did not come, its card carries the button. */}
          {!work && <button type="button" className="pp-btn pp-primary" disabled={busy || !draft} onClick={feedback}>{review ? 'Read it again' : 'Get feedback'}</button>}
          {!sheet && <button type="button" className="pp-btn" disabled={busy || !draft} onClick={() => rewriteEssay()}>Rewrite</button>}
          <button type="button" className="pp-btn" disabled={!draft} onClick={saveEssayToDocuments}>Save to Documents</button>
        </div>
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
            {pieces.map((piece, i) => (piece.index == null ? <span key={i}>{piece.text}</span> : <mark key={i} className={piece.index === noteIndex ? 'pp-picked' : ''}>{piece.text}</mark>))}
          </div>
          <textarea ref={textRef} id="pp-essay" rows={1} dir="auto" value={essayText} onChange={event => setEssayText(event.target.value)} onClick={openAt} placeholder="Write or paste your draft here." aria-label={`Essay draft${essaySchool ? ` for ${label(essaySchool)}` : ''}`} />
        </div>

        </Column>
        <Column {...column('pj-essay-side')}>
        {work}
        {opened && <ScreenHint hint={opened} onAction={onNoteAction} />}
        {notes.length > 0 && (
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
          <details className="pp-more-block">
            <summary>Full feedback</summary>
            {review && <EssayReview review={{ ...review, specificFeedback: [] }} />}
            {saved.map((text, i) => <p key={i} dir="auto">{text}</p>)}
          </details>
        )}
        {versions.length > 0 && (
          <details className="pp-more-block">
            <summary>{`Saved versions (${versions.length})`}</summary>
            {versions.map(doc => (
              <details key={doc.id}>
                <summary>{doc.name}</summary>
                <p className="pp-version" dir="auto">{doc.text}</p>
              </details>
            ))}
            {!sheet && <button type="button" className="pp-link" onClick={onDocuments}>All documents</button>}
          </details>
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
