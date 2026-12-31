import React, { useContext, useEffect, useState } from 'react';
import { EssaySheetContext, useNewLook } from '../journey/shellContext.js';
import { downloadAsPdf, downloadAsDocx } from '../../lib/documentExport.js';
import GMATSimulation from './GMATSimulation.jsx';
import StoryPage, { savedStory } from '../journey/StoryPage.jsx';
import { usesNewJourney } from '../../lib/platformShell.js';
import { getTrackConfig } from '../../trackConfig.js';
import { insightItems, savedReview } from '../../../lib/saved-shapes.js';
import { degreeInfo } from '../../../lib/degrees.js';
import { withoutSourceMarkers } from '../../../lib/profile-source-bundle.js';

const docNavStyle = (active) => ({
  display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', borderRadius: 13,
  fontSize: 13.5, fontWeight: active ? 700 : 600, cursor: 'pointer', width: '100%',
  textAlign: 'left', border: 'none', fontFamily: 'inherit',
  background: active ? 'linear-gradient(135deg,#3a63ff,#6d8cff)' : 'transparent',
  color: active ? '#f2f6ff' : '#5a6a8f',
  boxShadow: active ? '0 10px 20px rgba(58,99,255,.32)' : 'none',
});

function relativeTime(ts) {
  if (!ts) return '';
  const diffMs = Date.now() - Number(ts);
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

const noteButton = { background: '#ffffff', border: '1.5px solid #e3ebfa', borderRadius: 12, padding: '9px 14px', fontSize: 12.5, fontWeight: 700, color: '#3a63ff', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' };

const reviewCard = { background: '#ffffff', border: '1px solid #e3ebfa', borderRadius: 14, padding: '16px 18px', fontSize: 13.5, lineHeight: 1.6, color: '#38456b' };
const reviewHeading = { fontSize: 12, fontWeight: 800, letterSpacing: '.5px', textTransform: 'uppercase', color: '#8b97b8', marginBottom: 6 };
const SCORE_LABELS = { structure: 'Structure', storytelling: 'Storytelling', authenticity: 'Authenticity', promptFit: 'Prompt fit' };

export function EssayReview({ review: stored }) {
  const review = savedReview(stored);
  if (!review) return null;
  return (
    <div dir="auto" style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 14 }}>
      <div style={reviewCard}>
        <div style={reviewHeading}>Essay feedback{review.school ? ` - ${review.school}` : ''}</div>
        {review.overallScore !== null && <div style={{ fontSize: 22, fontWeight: 800, color: '#111a33' }}>{review.overallScore} / 10</div>}
        {Object.entries(review.scores).map(([key, value]) => (
          <div key={key} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{SCORE_LABELS[key]}</span><strong>{value} / 10</strong></div>
        ))}
        {review.verdict && <p style={{ margin: '10px 0 0' }}>{review.verdict}</p>}
      </div>
      {[['Strengths', review.strengths], ['To improve', review.weaknesses]].filter(([, items]) => items.length).map(([title, items]) => (
        <div key={title} style={reviewCard}>
          <div style={reviewHeading}>{title}</div>
          <ul style={{ margin: 0, paddingInlineStart: 18 }}>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
        </div>
      ))}
      {review.specificFeedback.map((item, i) => (
        <div key={i} style={reviewCard}>
          {item.line && <div style={{ fontStyle: 'italic', color: '#8b97b8' }}>"{item.line}"</div>}
          {item.issue && <div style={{ fontWeight: 700, color: '#111a33' }}>{item.issue}</div>}
          {item.suggestion && <div>{item.suggestion}</div>}
        </div>
      ))}
    </div>
  );
}

export default function Documents({ docTab, setDocTab, cvText, setCvText, cvFile, essayText, setEssayText, essaySchool, setEssaySchool, essayQuestion, setEssayQuestion, essays, interviews, selectEssaySchool, chosenSchools, insights, essayReview, rewriteEssay, analyzeEssay, saveEssayToDocuments, saveCvToDocuments, busy, setShowCvModal, setCandTab, send, showToast, narrative, narrativeText, strategy, profile, language, setInput, setNarrativeText, narrativeTextUpdatedAt, setNarrativeTextUpdatedAt, authToken, authUser, currentConfig, variant, rewriteNote, undoRewrite, applySuggestion, dismissRewriteNote }) {
  const openEssaySheet = useContext(EssaySheetContext);
  const newLook = useNewLook();
  // Arriving at the editor opens the same sheet the chat opens.
  useEffect(() => { if (openEssaySheet && docTab === 'editor') openEssaySheet(); }, [docTab]);
  // Undergraduate "Essays & Documents" reuses this workspace.
  const isUndergradVariant = variant === 'undergrad';
  // The GMAT simulator is only for degrees that take it, and a career
  // direction has no one to interview with.
  const degree = degreeInfo(profile);
  const hidden = [
    ...(isUndergradVariant || !degree.test.startsWith('GMAT') ? ['gmat'] : []),
    ...(profile?.category === 'Personal Development' ? ['interview'] : []),
  ];
  useEffect(() => { if (hidden.includes(docTab)) setDocTab?.('documents'); }, [docTab, hidden.join()]);
  // What AI Insights actually holds: comments on a draft and any suggestions.
  const comments = insightItems(insights);
  const insightCount = comments.length
    + (essayReview ? savedReview(essayReview)?.specificFeedback.length || 1 : 0);
  const [editingCv, setEditingCv] = useState(false);
  const [cvEdit, setCvEdit] = useState('');
  const [editingNarrative, setEditingNarrative] = useState(false);
  const [narrativeEdit, setNarrativeEdit] = useState('');
  const [savingNarrative, setSavingNarrative] = useState(false);
  // The card is drawn in the new layout only; it carries the styles.
  const story = usesNewJourney(getTrackConfig(profile || {}).key) && savedStory({ strategy, profile, narrativeText });
  const NARRATIVE_TEXT_MIN = 200;
  const NARRATIVE_TEXT_MAX = 800;

  const startCoachingFromChat = () => {
    setCandTab('advisor');
    send(`In a paragraph, what do you actually want after the ${degree.name || 'degree'}?`);
  };

  const refineNarrative = () => {
    setCandTab('advisor');
    send('I want to sharpen my narrative.');
  };

  const saveNarrativeEdit = async () => {
    const text = narrativeEdit.trim();
    if (text.length < NARRATIVE_TEXT_MIN || text.length > NARRATIVE_TEXT_MAX) {
      showToast(`Narrative must be ${NARRATIVE_TEXT_MIN}-${NARRATIVE_TEXT_MAX} characters.`);
      return;
    }
    setSavingNarrative(true);
    try {
      const res = await fetch('/api/admin-user-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ action: 'save_narrative_edit', userId: authUser?.id, text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Save failed');
      setNarrativeText(data.narrativeText);
      setNarrativeTextUpdatedAt(data.updatedAt);
      setEditingNarrative(false);
      showToast('Narrative saved.');
    } catch (err) {
      showToast(err.message || 'Could not save narrative.');
    } finally {
      setSavingNarrative(false);
    }
  };

  const wordCount = essayText ? essayText.trim().split(/\s+/).filter(Boolean).length : 0;
  const essayPct = Math.min(100, Math.round((wordCount / 1000) * 100));
  const savedSchools = Array.from(new Set([...(chosenSchools || []), ...Object.keys(essays || {})]));
  const interviewSchools = Array.from(new Set([...(chosenSchools || []), ...Object.keys(interviews || {})]));

  const startInterview = (school) => {
    setCandTab('advisor');
    send(`I'd like to do my mock interview for ${school}.`);
  };

  const downloadOriginalCv = async () => {
    if (!cvFile || !authToken) return;
    try {
      const res = await fetch('/api/download-file', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = cvFile.name || 'candidate-cv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast('Could not download the original file.');
    }
  };

  const subNavItems = [
    { key: 'editor', label: 'Essay Editor', icon: <svg viewBox="0 0 24 24" width="18" height="18" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg> },
    { key: 'documents', label: 'My CV', icon: <svg viewBox="0 0 24 24" width="18" height="18" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M9 13h6M9 17h6" /></svg> },
    { key: 'interview', label: 'Mock Interview', icon: <svg viewBox="0 0 24 24" width="18" height="18" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5Z" /></svg> },
    { key: 'gmat', label: 'GMAT', icon: <svg viewBox="0 0 24 24" width="18" height="18" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M4 19V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" /><path d="M8 8h8M8 12h3M14 12h2M8 16h2M13 16h3" /></svg> },
    { key: 'insights', label: 'AI Insights', icon: <svg viewBox="0 0 24 24" width="18" height="18" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="m12 3 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" /></svg> },
    { key: 'narrative', label: 'Narrative', icon: <svg viewBox="0 0 24 24" width="18" height="18" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M17 6H7a4 4 0 0 0-4 4v4a4 4 0 0 0 4 4h1v3l4-3h5a4 4 0 0 0 4-4v-4a4 4 0 0 0-4-4Z" /><path d="M9 10c0-1 1-1.5 1-1.5M15 10c0-1 1-1.5 1-1.5" /></svg> },
  ].filter(item => !hidden.includes(item.key) && !(isUndergradVariant && item.key === 'narrative') && !(newLook && item.key === 'editor')
    // The story has its own page; this one shows only when something opens it.
    && !(newLook && item.key === 'narrative' && docTab !== 'narrative'))
    .map(item => (newLook && item.key === 'insights' ? { ...item, label: 'Essay feedback' } : item));

  return (
    <div className="pw-simulation-page" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '24px 28px 28px', background: '#f2f6ff' }}>
      <div className="pw-doc-grid" style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '270px minmax(0, 1fr)', background: '#ffffff', borderRadius: 24, border: '1px solid #e3ebfa', boxShadow: '0 18px 40px rgba(30,45,90,.06)', overflow: 'hidden' }}>
        {/* Left nav */}
        <div className="pw-sim-sidebar" style={{ borderRight: '1px solid #e3ebfa', display: 'flex', flexDirection: 'column', overflowY: 'auto', background: '#eef4ff' }}>
          <div style={{ padding: '20px 16px 14px', borderBottom: '1px solid #e3ebfa' }}>
            {currentConfig?.docLabel && (
              <div style={{ fontSize: 12, color: '#5a6a8f', lineHeight: 1.5, marginBottom: 14 }}>
                Simulation for this track: <span style={{ color: '#3a63ff', fontWeight: 700 }}>{currentConfig.docLabel}</span>
              </div>
            )}
            <div className="pw-sim-nav" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {subNavItems.map(item => (
                <button key={item.key} aria-current={docTab === item.key ? 'page' : undefined} onClick={() => { if (item.key === 'editor' && docTab === 'editor') openEssaySheet?.(); setDocTab(item.key); }} style={docNavStyle(docTab === item.key)}>
                  {item.icon}{item.label}
                </button>
              ))}
            </div>
          </div>
          {/* Status panel */}
          <div className="pw-sim-status" style={{ padding: 18, flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '1.2px', color: '#97a3c0', marginBottom: 14 }}>STATUS</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 13, background: cvText ? '#e6faf3' : '#ffffff', border: `1px solid ${cvText ? '#b7ecd8' : '#e3ebfa'}` }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: cvText ? '#12b886' : '#c6d2ea', flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#111a33' }}>CV / Resume</div>
                  <div style={{ fontSize: 12, color: '#8b97b8' }}>{cvText ? `${cvText.trim().split(/\s+/).length} words${cvFile ? ' + original file' : ''}` : 'Not uploaded'}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 13, background: essayText ? '#e6faf3' : '#ffffff', border: `1px solid ${essayText ? '#b7ecd8' : '#e3ebfa'}` }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: essayText ? '#12b886' : '#c6d2ea', flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#111a33' }}>Personal Essay</div>
                  <div style={{ fontSize: 12, color: '#8b97b8' }}>{essayText ? `${wordCount} words` : 'Not started'}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 13, background: insightCount ? '#e6faf3' : '#ffffff', border: `1px solid ${insightCount ? '#b7ecd8' : '#e3ebfa'}` }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: insightCount ? '#12b886' : '#c6d2ea', flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#111a33' }}>AI Insights</div>
                  <div style={{ fontSize: 12, color: '#8b97b8' }}>{insightCount ? `${insightCount} suggestion${insightCount === 1 ? '' : 's'}` : 'Submit essay to unlock'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="pw-sim-mobile-status">
          <div className="pw-sim-mobile-stat">
            <span style={{ background: cvText ? '#12b886' : '#c6d2ea' }} />
            <div><strong>CV</strong><small>{cvText ? `${cvText.trim().split(/\s+/).length} words` : 'Missing'}</small></div>
          </div>
          <div className="pw-sim-mobile-stat">
            <span style={{ background: essayText ? '#12b886' : '#c6d2ea' }} />
            <div><strong>Essay</strong><small>{essayText ? `${wordCount} words` : 'Draft'}</small></div>
          </div>
          <div className="pw-sim-mobile-stat">
            <span style={{ background: insightCount ? '#12b886' : '#c6d2ea' }} />
            <div><strong>Insights</strong><small>{insightCount ? `${insightCount} item${insightCount === 1 ? '' : 's'}` : 'None'}</small></div>
          </div>
        </div>

        {/* Main content */}
        <div className="pw-sim-main" style={{ background: '#f2f6ff', padding: 40, overflowY: 'auto', display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
          {docTab === 'editor' && openEssaySheet && (
            <div className="pj-essay-door">
              <p>Your essays, their questions and feedback are in one place.</p>
              <button type="button" className="pj-btn pj-primary" onClick={() => openEssaySheet()}>Open essays</button>
            </div>
          )}

          {docTab === 'editor' && !openEssaySheet && (
            <div className="pw-sim-editor-card" style={{ background: '#ffffff', maxWidth: 580, width: '100%', borderRadius: 20, boxShadow: '0 18px 40px rgba(30,45,90,.08)', padding: '44px 48px', minHeight: 600, border: '1px solid #e3ebfa' }}>
              <div className="pw-sim-mode-label" style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, letterSpacing: '.5px', color: '#97a3c0', marginBottom: 28 }}>PATHWAY STRATEGIST REVIEW MODE</div>

              {savedSchools.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <label style={{ fontSize: 12, fontWeight: 800, color: '#8b97b8', letterSpacing: '.6px', display: 'block', marginBottom: 8 }}>YOUR SCHOOLS</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {savedSchools.map(school => (
                      <button key={school} onClick={() => selectEssaySchool(school)}
                        style={{
                          background: essaySchool === school ? 'linear-gradient(135deg,#3a63ff,#6d8cff)' : '#ffffff',
                          color: essaySchool === school ? '#f2f6ff' : '#111a33',
                          border: essaySchool === school ? 'none' : '1.5px solid #e3ebfa', borderRadius: 12, padding: '7px 14px',
                          fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                          boxShadow: essaySchool === school ? '0 8px 16px rgba(58,99,255,.3)' : 'none',
                        }}>
                        {school}{essays?.[school]?.text ? ' ✓' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ marginBottom: 20 }}>
                <label style={{ fontSize: 12, fontWeight: 800, color: '#8b97b8', letterSpacing: '.6px', display: 'block', marginBottom: 8 }}>TARGET SCHOOL</label>
                <input
                  value={essaySchool}
                  onChange={e => setEssaySchool(e.target.value)}
                  placeholder="e.g. Harvard Business School"
                  style={{ width: '100%', border: '1.5px solid #e3ebfa', borderRadius: 12, padding: '10px 14px', fontSize: 14, fontFamily: 'inherit', outline: 'none', color: '#111a33', boxSizing: 'border-box', background: '#ffffff' }}
                />
              </div>

              <div style={{ marginBottom: 20 }}>
                <label style={{ fontSize: 12, fontWeight: 800, color: '#8b97b8', letterSpacing: '.6px', display: 'block', marginBottom: 8 }}>ESSAY QUESTION</label>
                <textarea
                  value={essayQuestion}
                  onChange={e => setEssayQuestion(e.target.value)}
                  placeholder="Paste the exact essay prompt/question for this school…"
                  style={{ width: '100%', minHeight: 60, border: '1.5px solid #e3ebfa', borderRadius: 12, padding: '10px 14px', fontSize: 14, fontFamily: 'inherit', outline: 'none', color: '#111a33', boxSizing: 'border-box', resize: 'vertical', lineHeight: 1.5, background: '#ffffff' }}
                />
              </div>

              <div className="pw-sim-title-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, marginBottom: 24 }}>
                <h1 style={{ fontSize: 24, lineHeight: 1.2, fontWeight: 800, color: '#111a33', margin: 0, letterSpacing: '-.4px' }}>
                  Personal Statement{essaySchool ? `: ${essaySchool}` : ''}
                </h1>
                {essayText && (
                  <button onClick={saveEssayToDocuments}
                      style={{ background: '#ffffff', border: '1.5px solid #e3ebfa', borderRadius: 12, padding: '9px 14px', fontSize: 12.5, fontWeight: 700, color: '#3a63ff', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                    Save to Documents
                  </button>
                )}
              </div>
              {rewriteNote && rewriteNote.school === essaySchool && (
                <div role="status" style={{ border: '1px solid #dbe4f7', borderRadius: 12, padding: '10px 14px', marginBottom: 14, fontSize: 13.5, color: '#12203f' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                    <span style={{ flex: 1, fontWeight: 700 }}>{rewriteNote.suggestion ? 'Suggested text. Your draft is unchanged.' : 'Rewrite added.'}</span>
                    {rewriteNote.suggestion ? (
                      <>
                        <button type="button" onClick={applySuggestion} style={noteButton}>Use it</button>
                        <button type="button" onClick={dismissRewriteNote} style={noteButton}>Dismiss</button>
                      </>
                    ) : <button type="button" onClick={undoRewrite} style={noteButton}>Undo</button>}
                  </div>
                  {rewriteNote.suggestion && <div style={{ whiteSpace: 'pre-wrap', marginTop: 8, lineHeight: 1.6 }}>{rewriteNote.suggestion}</div>}
                </div>
              )}
              {essayText && (
                <div className="pw-sim-mobile-ai-actions">
                  <div>
                    <strong>{wordCount} / 1000 words</strong>
                    <div><span style={{ width: `${Math.min(essayPct, 100)}%`, background: wordCount > 1000 ? '#f2789b' : 'linear-gradient(90deg,#3a63ff,#6d8cff)' }} /></div>
                  </div>
                  <button onClick={() => analyzeEssay()} disabled={busy}>Analyze</button>
                  <button onClick={() => rewriteEssay()} disabled={busy}>{busy ? 'Writing...' : 'Rewrite'}</button>
                </div>
              )}
              {essayText ? (
                <textarea
                  value={essayText}
                  onChange={e => setEssayText(e.target.value)}
                  style={{ width: '100%', minHeight: 380, border: '1.5px solid #dbe4f7', borderRadius: 14, padding: '16px', fontSize: 15, lineHeight: 1.8, color: '#38456b', fontFamily: 'inherit', resize: 'vertical', outline: 'none', boxSizing: 'border-box', background: '#eef4ff' }}
                />
              ) : (
                <div style={{ minHeight: 380, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', border: '2px dashed #e3ebfa', borderRadius: 14, padding: 32, textAlign: 'center' }}>
                  <div style={{ fontSize: 14.5, color: '#8b97b8', marginBottom: 18, lineHeight: 1.6 }}>
                    Paste your personal statement or essay draft here to unlock AI analysis and rewriting.
                  </div>
                  <button
                    onClick={() => setEssayText(' ')}
                    style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 13, padding: '11px 22px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 10px 20px rgba(58,99,255,.32)' }}>
                    Start Writing →
                  </button>
                </div>
              )}
            </div>
          )}

          {docTab === 'documents' && (
            <div style={{ width: '100%', maxWidth: 680 }}>
              <div className="pw-sim-cv-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                <div>
                  <h2 style={{ fontSize: 24, fontWeight: 800, color: '#111a33', margin: 0, letterSpacing: '-.4px' }}>My CV</h2>
                  {cvFile && <div style={{ fontSize: 12, color: '#8b97b8', marginTop: 4 }}>Original file saved: {cvFile.name}</div>}
                </div>
                {cvText ? (
                  <div className="pw-sim-actions" style={{ display: 'flex', gap: 10 }}>
                    {cvFile && (
                      <button onClick={downloadOriginalCv}
                        style={{ background: '#f2f6ff', border: '1.5px solid #dbe4f7', borderRadius: 12, padding: '9px 18px', fontSize: 13, fontWeight: 600, color: '#111a33', cursor: 'pointer', fontFamily: 'inherit' }}>
                        Original
                      </button>
                    )}
                    <button onClick={() => downloadAsPdf(cvText, 'my_cv')}
                      style={{ background: '#f2f6ff', border: '1.5px solid #dbe4f7', borderRadius: 12, padding: '9px 18px', fontSize: 13, fontWeight: 600, color: '#111a33', cursor: 'pointer', fontFamily: 'inherit' }}>
                      PDF
                    </button>
                    <button onClick={() => downloadAsDocx(cvText, 'my_cv')}
                      style={{ background: '#f2f6ff', border: '1.5px solid #dbe4f7', borderRadius: 12, padding: '9px 18px', fontSize: 13, fontWeight: 600, color: '#111a33', cursor: 'pointer', fontFamily: 'inherit' }}>
                      Word
                    </button>
                    {!editingCv ? (
                      <button onClick={() => { setEditingCv(true); setCvEdit(withoutSourceMarkers(cvText)); }}
                        style={{ background: '#f2f6ff', border: '1.5px solid #dbe4f7', borderRadius: 12, padding: '9px 18px', fontSize: 13, fontWeight: 600, color: '#111a33', cursor: 'pointer', fontFamily: 'inherit' }}>
                        Edit
                      </button>
                    ) : (
                      <>
                        <button onClick={() => setEditingCv(false)}
                          style={{ background: 'none', border: '1.5px solid #dbe4f7', borderRadius: 12, padding: '9px 18px', fontSize: 13, fontWeight: 600, color: '#5a6a8f', cursor: 'pointer', fontFamily: 'inherit' }}>
                          Cancel
                        </button>
                        <button onClick={() => { setCvText(cvEdit); saveCvToDocuments(cvEdit); setEditingCv(false); showToast('CV saved.'); }}
                          style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 12, padding: '9px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 8px 16px rgba(58,99,255,.3)' }}>
                          Save
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <button onClick={() => setShowCvModal(true)}
                    style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 12, padding: '10px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 8px 16px rgba(58,99,255,.3)' }}>
                    + Upload CV
                  </button>
                )}
              </div>
              {cvText ? (
                <>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
                  <button onClick={() => saveCvToDocuments(cvText)}
                    style={{ background: '#ffffff', border: '1.5px solid #e3ebfa', borderRadius: 12, padding: '9px 16px', fontSize: 13, fontWeight: 700, color: '#3a63ff', cursor: 'pointer', fontFamily: 'inherit' }}>
                    {newLook ? 'Save to Files' : 'Save to Documents'}
                  </button>
                </div>
                {editingCv ? (
                  <textarea
                    value={cvEdit}
                    onChange={e => setCvEdit(e.target.value)}
                    style={{ width: '100%', minHeight: 500, border: '1.5px solid #e3ebfa', borderRadius: 14, padding: '20px', fontSize: 14, fontFamily: 'inherit', lineHeight: 1.7, color: '#111a33', resize: 'vertical', outline: 'none', boxSizing: 'border-box', background: '#ffffff' }}
                  />
                ) : (
                  <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e3ebfa', padding: '28px 32px', whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.8, color: '#38456b', fontFamily: 'inherit', minHeight: 400, boxShadow: '0 18px 40px rgba(30,45,90,.06)' }}>
                    {withoutSourceMarkers(cvText)}
                  </div>
                )}
                </>
              ) : (
                <div style={{ background: '#ffffff', borderRadius: 16, border: '2px dashed #e3ebfa', padding: 48, textAlign: 'center' }}>
                  <div style={{ fontSize: 14.5, color: '#8b97b8', marginBottom: 18, lineHeight: 1.6 }}>
                    No CV uploaded yet. Paste your CV to unlock profile analysis and personalized strategy.
                  </div>
                  <button onClick={() => setShowCvModal(true)}
                    style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 13, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 10px 20px rgba(58,99,255,.32)' }}>
                    Paste My CV →
                  </button>
                </div>
              )}

              <h2 style={{ fontSize: 24, fontWeight: 800, color: '#111a33', margin: '40px 0 16px', letterSpacing: '-.4px' }}>My Essays</h2>
              {narrativeText && (
                <div style={{ background: '#dbe4f7', borderRadius: 12, padding: '12px 16px', marginBottom: 16, fontSize: 12.5, color: '#5a6a8f', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span>Based on your narrative: "{narrativeText.split(/(?<=[.!?])\s/)[0]}"…</span>
                  <button onClick={() => setDocTab('narrative')}
                    style={{ background: 'none', border: 'none', color: '#3a63ff', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12.5, padding: 0 }}>
                    View full →
                  </button>
                </div>
              )}
              {savedSchools.filter(s => essays?.[s]?.text).length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {savedSchools.filter(s => essays?.[s]?.text).map(school => (
                    <div className="pw-sim-list-row" key={school} style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e3ebfa', padding: '18px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: '#111a33' }}>{school}</div>
                        <div style={{ fontSize: 12, color: '#8b97b8' }}>{`${essays[school].text.trim().split(/\s+/).filter(Boolean).length} words`}</div>
                      </div>
                  <div className="pw-sim-actions" style={{ display: 'flex', gap: 8 }}>
                        <button onClick={() => (newLook ? openEssaySheet(school) : selectEssaySchool(school))}
                          style={{ background: '#ffffff', border: '1.5px solid #e3ebfa', borderRadius: 12, padding: '8px 14px', fontSize: 12.5, fontWeight: 700, color: '#3a63ff', cursor: 'pointer', fontFamily: 'inherit' }}>
                          Open
                        </button>
                        <button onClick={() => downloadAsPdf(essays[school].text, `essay_${school.replace(/[^a-z0-9]+/gi, '_')}`)}
                          style={{ background: '#ffffff', border: '1.5px solid #e3ebfa', borderRadius: 12, padding: '8px 14px', fontSize: 12.5, fontWeight: 700, color: '#111a33', cursor: 'pointer', fontFamily: 'inherit' }}>
                          PDF
                        </button>
                        <button onClick={() => downloadAsDocx(essays[school].text, `essay_${school.replace(/[^a-z0-9]+/gi, '_')}`)}
                          style={{ background: '#ffffff', border: '1.5px solid #e3ebfa', borderRadius: 12, padding: '8px 14px', fontSize: 12.5, fontWeight: 700, color: '#111a33', cursor: 'pointer', fontFamily: 'inherit' }}>
                          Word
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 13.5, color: '#8b97b8' }}>{newLook ? 'No saved essays yet. Open Essays in the menu to write one.' : 'No saved essays yet — write one in the Essay Editor tab.'}</div>
              )}
            </div>
          )}

          {docTab === 'interview' && !hidden.includes('interview') && (
            <div style={{ width: '100%', maxWidth: 680 }}>
              <h2 style={{ fontSize: 24, fontWeight: 800, color: '#111a33', margin: '0 0 8px', letterSpacing: '-.4px' }}>Mock Interview</h2>
              <p style={{ fontSize: 13.5, color: '#5a6a8f', margin: '0 0 24px', lineHeight: 1.55, fontWeight: 500 }}>
                A 10-minute practice interview with your advisor. You get a score and what to fix.
              </p>

              {interviewSchools.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {interviewSchools.map(school => {
                    const result = interviews?.[school];
                    return (
                      <div key={school} style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e3ebfa', padding: '20px 22px', boxShadow: '0 18px 40px rgba(30,45,90,.06)' }}>
                        <div className="pw-interview-school-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: result ? 10 : 4 }}>
                          <div className="pw-interview-school-name" style={{ fontSize: 15.5, fontWeight: 700, color: '#111a33' }}>{school}</div>
                          {result?.rating != null && (
                            <div className="pw-interview-school-rating" style={{ fontSize: 13, fontWeight: 800, color: '#3a63ff' }}>{result.rating}/10</div>
                          )}
                        </div>
                        {result ? (
                          <>
                            <div style={{ fontSize: 13.5, lineHeight: 1.6, color: '#38456b', marginBottom: result.nextSteps?.length ? 12 : 0 }}>{result.feedback}</div>
                            {result.nextSteps?.length > 0 && (
                              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7, color: '#5a6a8f' }}>
                                {result.nextSteps.map((step, i) => <li key={i}>{step}</li>)}
                              </ul>
                            )}
                            <button onClick={() => startInterview(school)}
                              style={{ marginTop: 14, background: 'none', border: '1.5px solid #dbe4f7', color: '#3a63ff', borderRadius: 12, padding: '9px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                              Redo Interview →
                            </button>
                          </>
                        ) : (
                          <button onClick={() => startInterview(school)}
                            style={{ marginTop: 6, background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 12, padding: '10px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 8px 16px rgba(58,99,255,.3)' }}>
                            Start interview
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ background: '#ffffff', borderRadius: 16, border: '2px dashed #e3ebfa', padding: 48, textAlign: 'center' }}>
                  <div style={{ fontSize: 14.5, color: '#8b97b8', marginBottom: 18, lineHeight: 1.6 }}>
                    Choose your target schools with your advisor first, then come back here to start a mock interview for each one.
                  </div>
                  <button onClick={() => setCandTab('advisor')}
                    style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 13, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 10px 20px rgba(58,99,255,.32)' }}>
                    Go to Chat →
                  </button>
                </div>
              )}
            </div>
          )}

          {docTab === 'gmat' && !hidden.includes('gmat') && <GMATSimulation />}

          {docTab === 'insights' && (
            <div style={{ width: '100%', maxWidth: 580 }}>
              <h2 style={{ fontSize: 24, fontWeight: 800, color: '#111a33', margin: '0 0 24px', letterSpacing: '-.4px' }}>{newLook ? 'Essay feedback' : 'AI Insights'}</h2>
              {essayReview && <EssayReview review={essayReview} />}
              {comments.length > 0 || essayReview ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {comments.map((item, i) => (
                    <div key={i} style={{
                      background: item.type === 'strength' ? '#e6faf3' : '#ffffff',
                      border: `1px solid ${item.type === 'strength' ? '#b7ecd8' : '#fff4e2'}`,
                      borderRadius: 14, padding: '16px 18px',
                    }}>
                      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.5px', color: item.type === 'strength' ? '#12b886' : '#e08600', marginBottom: 6, textTransform: 'uppercase' }}>
                        {item.type === 'strength' ? '✓ Strength' : '→ Suggestion'}
                      </div>
                      <div style={{ fontSize: 13.5, lineHeight: 1.6, color: '#38456b' }}>{item.text}</div>
                    </div>
                  ))}
                  <button onClick={() => analyzeEssay()} disabled={busy}
                    style={{ marginTop: 8, background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 14, padding: '14px', fontSize: 14, fontWeight: 700, cursor: busy ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: busy ? 0.6 : 1, boxShadow: '0 10px 20px rgba(58,99,255,.32)' }}>
                    Re-analyze Essay
                  </button>
                </div>
              ) : (
                <div style={{ background: '#ffffff', borderRadius: 16, border: '2px dashed #e3ebfa', padding: 48, textAlign: 'center' }}>
                  <div style={{ fontSize: 14.5, color: '#8b97b8', marginBottom: 18, lineHeight: 1.6 }}>
                    {newLook ? 'Write or paste an essay, then choose Get feedback.' : 'Paste your essay in the Essay Editor, then click "Analyze" to get specific, actionable feedback.'}
                  </div>
                  <button onClick={() => setDocTab('editor')}
                    style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 13, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 10px 20px rgba(58,99,255,.32)' }}>
                    {newLook ? 'Open essays' : 'Go to Essay Editor →'}
                  </button>
                </div>
              )}
            </div>
          )}

          {docTab === 'narrative' && (
            <div style={{ width: '100%', maxWidth: 640 }}>
              <h2 style={{ fontSize: 24, fontWeight: 800, color: '#111a33', margin: '0 0 8px', letterSpacing: '-.4px' }}>Your Narrative</h2>
              {story ? (
                <StoryPage {...{ language, strategy, profile, narrativeText, busy, send, setInput, setCandTab }} />
              ) : narrativeText ? (
                editingNarrative ? (
                  <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e3ebfa', padding: 22 }}>
                    <textarea value={narrativeEdit} onChange={e => setNarrativeEdit(e.target.value)} rows={8}
                      style={{ width: '100%', fontFamily: 'inherit', fontSize: 14, lineHeight: 1.6, color: '#38456b', border: '1.5px solid #e3ebfa', borderRadius: 12, padding: 14, resize: 'vertical' }} />
                    <div style={{ fontSize: 12, color: '#8b97b8', marginTop: 6 }}>{narrativeEdit.trim().length} / {`${NARRATIVE_TEXT_MAX} characters (minimum ${NARRATIVE_TEXT_MIN})`}</div>
                    <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                      <button onClick={saveNarrativeEdit} disabled={savingNarrative}
                        style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 12, padding: '10px 20px', fontSize: 13, fontWeight: 700, cursor: savingNarrative ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: savingNarrative ? 0.6 : 1 }}>
                        {savingNarrative ? 'Saving…' : 'Save'}
                      </button>
                      <button onClick={() => setEditingNarrative(false)} disabled={savingNarrative}
                        style={{ background: 'none', border: '1.5px solid #e3ebfa', color: '#111a33', borderRadius: 12, padding: '10px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ background: '#ffffff', borderRadius: 16, border: '1px solid #e3ebfa', padding: 22, boxShadow: '0 18px 40px rgba(30,45,90,.06)' }}>
                    <div style={{ fontSize: 15, lineHeight: 1.75, color: '#38456b' }}>{narrativeText}</div>
                    <div style={{ fontSize: 12, color: '#8b97b8', marginTop: 16 }}>Updated {relativeTime(narrativeTextUpdatedAt) || 'recently'}</div>
                    <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                      <button onClick={refineNarrative}
                        style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 12, padding: '10px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                        Refine →
                      </button>
                      <button onClick={() => { setNarrativeEdit(narrativeText); setEditingNarrative(true); }}
                        style={{ background: 'none', border: '1.5px solid #e3ebfa', color: '#111a33', borderRadius: 12, padding: '10px 20px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                        Edit
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div style={{ background: '#ffffff', borderRadius: 16, border: '2px dashed #e3ebfa', padding: 48, textAlign: 'center' }}>
                  <div style={{ fontSize: 14.5, color: '#8b97b8', marginBottom: 18, lineHeight: 1.6 }}>
                    Your narrative is written during coaching. Start a session in Advisor to build yours.
                  </div>
                  <button onClick={startCoachingFromChat}
                    style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#f2f6ff', border: 'none', borderRadius: 13, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 10px 20px rgba(58,99,255,.32)' }}>
                    Start coaching →
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
