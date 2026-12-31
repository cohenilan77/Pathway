// The essay editor over the chat. The chat stays where it was underneath.
import React, { useEffect, useRef, useState } from 'react';
import EssaysScreen from '../platform/EssaysScreen.jsx';
import WorkCard from './WorkCard.jsx';
import { degreeInfo } from '../../../lib/degrees.js';
import EssayExample from './EssayExample.jsx';
import NoteCards from './NoteCards.jsx';
import { essayNotes, acceptNote, undoNote, withDone } from '../../../lib/essay-notes.js';
import { getPlan } from '../../../lib/plan-catalog.js';
import { requestLine } from '../../../lib/next-step.js';
import '../platform/platform.css';

// What can be done with a note, in the words used here.
const actionsFor = (note, hint, canAnswer) => (canAnswer && !note.done && !(note.replacement && note.found)
  ? [{ label: 'Answer your advisor', type: 'note-answer', index: note.index }, { label: 'Keep mine', type: 'note-keep', index: note.index }]
  : note.done?.kind === 'kept'
  ? [{ label: 'Undo', type: 'note-reopen', index: note.index }]
  : hint.actions.map(action => (action.label === 'Keep it' ? { ...action, label: 'Keep mine' } : action)));

export default function EssaySheet(props) {
  const { locked, planRequest, onPlan, onClose, essayText, setEssayText, essaySchool, essayQuestion, setEssays, essays, essayReview, setEssayReview,
    chosenSchools, essayWork, reviewInChat, stopReview, saveStatus, draftConflicts, resolveDraft, showToast, chat, cvText, narrativeText, refreshSession,
    // Beside the chat: its colour, the school's short name, its days and what an answer in the chat does.
    dock, colour, dockName, dockDays, onAnswer, onBack } = props;
  const [noteIndex, setNoteIndex] = useState(null);
  const closeRef = useRef(null);
  const boxRef = useRef(null);
  useEffect(() => { closeRef.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { setNoteIndex(null); }, [essaySchool, essayReview?.reviewedAt]);

  // A tab opened earlier shows what was written since, before anything is typed here.
  useEffect(() => {
    if (locked) return undefined;
    const look = () => { if (document.visibilityState === 'visible') refreshSession(); };
    refreshSession();
    document.addEventListener('visibilitychange', look);
    window.addEventListener('focus', look);
    return () => { document.removeEventListener('visibilitychange', look); window.removeEventListener('focus', look); };
  }, [locked]);

  const status = locked ? '' : saveStatus === 'saved' ? 'Saved' : saveStatus === 'saving' ? 'Saving…' : 'Not saved yet. Your text is kept on this device.';
  const frame = dock ? { className: 'pj-sheet pj-dock pp', role: 'region', 'data-colour': colour } : { className: 'pj-sheet pp', role: 'dialog' };
  // The document is named for the degree: an essay, a statement or a proposal.
  const { doc } = degreeInfo(props.profile);
  const piece = doc === 'Essays' ? 'essay' : doc.toLowerCase();
  const head = dock ? (
    <header className="pj-dock-head">
      {onBack && <button type="button" className="pj-x" aria-label="Back to the school" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>}
      <h2>{dockName ? <><span translate="no">{dockName}</span>{' '}<span>{piece}</span></> : doc}</h2>
      {dockDays != null && <span className="pj-pill">{`${dockDays} day${dockDays === 1 ? '' : 's'}`}</span>}
      <span className="pj-dock-status" role="status" data-calm={/^(saved|saving)$/.test(saveStatus) || undefined}>{status}</span>
      <button ref={closeRef} type="button" className="pj-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
    </header>
  ) : (
    <header className="pj-sheet-head">
      <h2>{doc}</h2>
      <span role="status">{status}</span>
      <button ref={closeRef} type="button" className="pj-btn" onClick={onClose}>Close</button>
    </header>
  );

  const school = essaySchool || '';
  const review = essayReview && (essayReview.school || '') === school ? essayReview : null;
  const notes = !locked && review ? essayNotes(review, essayText, [cvText, narrativeText, essays, (chat || []).filter(message => message?.role === 'user').map(message => message.text)]) : [];
  // The first note still waiting is open until another is chosen; -1 is none.
  const openIndex = noteIndex ?? notes.find(item => !item.done)?.index ?? -1;
  // Beside the draft, the open note's sentence is brought into view. In one
  // column the note sits at the top of the page, so the page goes there.
  useEffect(() => {
    if (openIndex < 0 || document.activeElement?.id === 'pp-essay') return;
    if (dock || window.matchMedia('(max-width:1100px)').matches) boxRef.current?.querySelector('.pp-page')?.scrollTo(0, 0);
    else boxRef.current?.querySelector('mark.pp-picked')?.scrollIntoView({ block: 'nearest' });
  }, [openIndex]);

  // An answer just given in the chat is shown where it went.
  const answeredAt = Math.max(0, ...notes.filter(item => item.done?.kind === 'answered').map(item => item.done.when || 0));
  useEffect(() => {
    if (!dock || !answeredAt || Date.now() - answeredAt > 5000) return undefined;
    const timer = setTimeout(() => {
      const marks = [...(boxRef.current?.querySelectorAll('mark.pj-added') || [])];
      const latest = notes.find(item => item.done?.when === answeredAt)?.done.text?.trim();
      (marks.find(mark => mark.textContent === latest) || marks.at(-1))?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 120);
    return () => clearTimeout(timer);
  }, [answeredAt]);

  if (locked) {
    const ai = getPlan('ai');
    return (
      <section {...frame} aria-label="Essays">
        {head}
        <div className="pj-sheet-locked">
          <p>Essay feedback opens with the AI plan. This is what a review looks like.</p>
          <EssayExample />
          <p>{`AI plan: ${ai.price} ${ai.priceSuffix}, ${ai.period}.`}</p>
          {planRequest && <p role="status">{requestLine(planRequest)}</p>}
          <div className="pp-row"><button type="button" className="pp-btn pp-primary" onClick={planRequest ? onClose : onPlan}>{planRequest ? 'Back to your advisor' : props.instantPlans ? 'Choose AI plan' : 'Request AI plan'}</button></div>
        </div>
      </section>
    );
  }

  // Saved under its school as it is typed, so another tab cannot silently put
  // older text over it.
  const setDraft = (text) => {
    setEssayText(text);
    if (school) setEssays(prev => ({ ...prev, [school]: { question: essayQuestion, text } }));
  };
  const act = (action, note) => {
    // Once dealt with, the next note opens.
    setNoteIndex(null);
    if (action.type === 'note-answer') onAnswer(note);
    else if (action.type === 'note-keep') setEssayReview(current => withDone(current, action.index, { kind: 'kept' }));
    else if (action.type === 'note-reopen') setEssayReview(current => withDone(current, action.index, null));
    else if (action.type === 'note-accept') {
      const result = acceptNote(essayText, note);
      if (!result) return;
      setDraft(result.text);
      setEssayReview(current => withDone(current, action.index, { kind: 'accepted', at: result.at }));
    } else if (action.type === 'note-undo') {
      const text = undoNote(essayText, note);
      if (text == null) { showToast('That passage has been edited since, so it is left as it is.'); return; }
      setDraft(text);
      setEssayReview(current => withDone(current, action.index, null));
    }
  };
  const waiting = essayWork && essayWork.school === school ? essayWork : null;
  const other = draftConflicts?.[`essays.${school}`];

  return (
    <section {...frame} aria-label="Essays" ref={boxRef}>
      {head}
      {other && (
        <div className="pj-other" role="alert">
          <p><b>This draft was changed in two places.</b> The newest is in the editor. The other one reads:</p>
          <blockquote dir="auto">{other.value?.text}</blockquote>
          <div className="pp-row">
            <button type="button" className="pj-btn" onClick={() => resolveDraft(school, true)}>Use that one</button>
            <button type="button" className="pj-btn" onClick={() => resolveDraft(school, false)}>Keep the one in the editor</button>
          </div>
        </div>
      )}
      <EssaysScreen docName={piece} {...props} setEssayText={setDraft} sheet dock={dock} busy={false} analyzeEssay={reviewInChat} reviewError={null} noteIndex={openIndex} onSelectNote={setNoteIndex} noteCard={null}
        work={waiting && (
          <WorkCard work={{ kind: 'essay', ...waiting }} onRetry={reviewInChat} onRestart={() => reviewInChat({ again: true })} onStop={stopReview} onSignIn={props.signOut} onContact={() => props.setShowContactModal(true)} />
        )}
        cards={<NoteCards notes={notes} openIndex={openIndex} onOpen={setNoteIndex} actionsFor={(note, hint) => actionsFor(note, hint, !!onAnswer)} onAction={act} />} />
    </section>
  );
}
