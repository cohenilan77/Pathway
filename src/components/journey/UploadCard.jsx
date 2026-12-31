import React, { useState } from 'react';

export default function UploadCard({ onChoose, onFile, onNoCv, disabled }) {
  const [over, setOver] = useState(false);
  return (
    <div className="pj-upload" data-over={over || undefined}
      onDragOver={event => { event.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={event => { event.preventDefault(); setOver(false); if (!disabled) onFile(event.dataTransfer.files?.[0]); }}>
      <div>
        <b>Add your CV</b>
        <span>PDF or Word<span className="pj-desk">. Drop it here, or choose it.</span></span>
        <span className="pj-tip">From LinkedIn: open your profile, tap More, then Save to PDF.</span>
      </div>
      <button type="button" className="pj-btn pj-primary" onClick={onChoose} disabled={disabled}>Choose file</button>
      <button type="button" className="pj-link" onClick={onNoCv} disabled={disabled}>I don’t have a CV</button>
    </div>
  );
}
