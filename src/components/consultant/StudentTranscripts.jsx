import React, { useState, useEffect } from 'react';

// Consultant/admin view of a student's undergrad chat transcripts: session
// summaries first, full verbatim chat one click deeper, plus a live peek at an
// in-progress session. Staff-only server-side; requests carry the session token.
export default function StudentTranscripts({ userId, authToken }) {
  const [data, setData] = useState(null);   // list + summaries
  const [open, setOpen] = useState(null);   // one full transcript
  const [error, setError] = useState(null);

  const token = authToken || (typeof localStorage !== 'undefined' ? localStorage.getItem('pathway_token') : null);

  const post = (body) => fetch('/api/undergrad-transcripts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }).then(r => r.json());

  useEffect(() => {
    post({ action: 'list', userId })
      .then(d => (d?.error ? setError(d.error) : setData(d)))
      .catch(() => setError('load_failed'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const openSession = async (endedAt) => {
    const full = await post({ action: 'get', userId, endedAt });
    if (!full?.error) setOpen(full);
  };

  if (error) return <div className="transcript-error">Can't load transcripts: {error}</div>;
  if (!data) return <div>Loading…</div>;

  // Full-chat drill-down
  if (open) return (
    <div className="transcript-full">
      <button onClick={() => setOpen(null)}>← Back to sessions</button>
      <div className="transcript-meta">{fmt(open.endedAt)} · {open.phase} · {open.summary}</div>
      <div className="transcript-messages">
        {open.messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            <span className="who">{m.role === 'student' ? (data.student.name || 'Student') : 'Coach'}</span>
            <span className="txt">{m.text}</span>
          </div>
        ))}
      </div>
    </div>
  );

  // Scan view: summaries, with a live badge if a session is open right now
  return (
    <div className="transcript-list">
      {data.liveSession && (
        <div className="live-badge"
             onClick={() => setOpen({ ...data.liveSession, phase: data.student.phase, summary: 'In progress…', endedAt: null })}>
          🔴 Session in progress — peek live
        </div>
      )}
      {(!data.sessions || !data.sessions.length) && !data.liveSession && (
        <div className="transcript-empty">No archived sessions yet.</div>
      )}
      {data.sessions.map(s => (
        <button key={s.endedAt} className="session-row" onClick={() => openSession(s.endedAt)}>
          <span className="date">{fmt(s.endedAt)}</span>
          <span className="summary">{s.summary}</span>
          <span className="count">{s.turnCount} msgs</span>
          {s.flags?.length ? <span className="flags">⚑ {s.flags.join(', ')}</span> : null}
        </button>
      ))}
    </div>
  );
}

const fmt = iso => iso ? new Date(iso).toLocaleDateString() : 'now';
