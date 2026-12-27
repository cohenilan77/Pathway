import React from 'react';

// Full-page "something went wrong" notice with one way forward.
export default function ErrorPanel({ title, action, onAction }) {
  return (
    <div role="alert" style={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center' }}>
      <p style={{ fontSize: 17, fontWeight: 600, color: '#12203f', margin: 0, maxWidth: 420, lineHeight: 1.5 }}>{title}</p>
      <button type="button" onClick={onAction} style={{ background: '#12203f', color: '#fff', border: 'none', borderRadius: 999, padding: '12px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
        {action}
      </button>
    </div>
  );
}
