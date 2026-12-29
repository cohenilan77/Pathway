import React, { useEffect, useRef } from 'react';
import { useNewLook } from '../journey/shellContext.js';

// Undergraduate "Workspace" tab shell — the home for every saved-work/output
// page (Analysis, Schools, Roadmap, Activities, Testing, Essays, Documents,
// Applications). It is purely presentational: CandidatePortal still owns all
// routing/data (candTab stays the source of truth for which sub-page is
// active), this just renders the horizontal sub-nav and a content slot so the
// old pages don't need to be rebuilt or lose their existing wiring.
export default function WorkspaceHub({ tabs, activeKey, onSelect, children }) {
  const newLook = useNewLook();
  const row = useRef(null);
  // On a phone the row scrolls: keep the open tab in sight.
  useEffect(() => {
    const el = row.current;
    if (newLook && el && el.scrollWidth > el.clientWidth) el.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [activeKey, newLook]);
  return (
    <div className="pw-workspace-hub" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div ref={row} className="pw-workspace-tabs" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '0 28px 14px', borderBottom: '1px solid #dbe4f7', flexShrink: 0 }}>
        {tabs.map(([key, label]) => {
          const active = activeKey === key;
          return (
            <button
              key={key}
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelect(key)}
              style={{
                border: 'none', borderRadius: 999, padding: '8px 16px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                background: active ? 'linear-gradient(135deg,#3a63ff,#6d8cff)' : 'transparent',
                color: active ? '#fff' : '#5a6a8f',
                boxShadow: active ? '0 3px 10px rgba(58,99,255,.35)' : 'none',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {children}
      </div>
    </div>
  );
}
