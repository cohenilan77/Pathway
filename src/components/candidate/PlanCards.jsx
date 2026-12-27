import React from 'react';
import { PLAN_CATALOG } from '../../../lib/plan-catalog.js';
import { planRank, requestLine } from '../../../lib/next-step.js';

// Plan comparison used in Settings and the Live Chat page. Plans are switched
// on by an admin, so choosing one opens a request rather than changing it.
export default function PlanCards({ plan, setShowContactModal, planRequest }) {
  return (
    <>
      <p style={{ fontSize: 13, color: '#5a6a8f', lineHeight: 1.5, margin: '0 0 18px' }}>
        Requesting a plan does not charge you. We contact you first, then switch it on.
      </p>
      {planRequest && planRank(planRequest.plan) > planRank(plan) && (
        <p role="status" style={{ fontSize: 13.5, fontWeight: 700, color: '#111a33', margin: '0 0 14px' }}>{requestLine(planRequest)}</p>
      )}
      <div className="pj-plans" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
        {PLAN_CATALOG.map((item) => {
          const active = plan === item.key;
          return (
            <section key={item.key} aria-label={`${item.name} plan`} style={{
              display: 'flex', flexDirection: 'column',
              border: active ? '2px solid #3a63ff' : '1.5px solid #dbe4f7',
              background: active ? '#eef4ff' : '#ffffff',
              borderRadius: 16, padding: '20px 18px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 15.5, fontWeight: 700, color: '#111a33' }}>{item.name}</div>
                {active && <span style={{ fontSize: 12, fontWeight: 700, color: '#2f52e6' }}>Your plan</span>}
              </div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#111a33', marginTop: 8 }}>
                {item.price}
                {item.priceSuffix && <span style={{ fontSize: 13, fontWeight: 600, color: '#5a6a8f' }}> {item.priceSuffix}</span>}
              </div>
              <div style={{ fontSize: 12.5, color: '#5a6a8f', marginBottom: 12 }}>{item.period}</div>
              <ul style={{ listStyle: 'none', margin: '0 0 14px', padding: 0, display: 'flex', flexDirection: 'column', gap: 7 }}>
                {item.features.map((feature) => (
                  <li key={feature} style={{ display: 'flex', gap: 8, fontSize: 13, lineHeight: 1.45, color: '#38456b' }}>
                    <span aria-hidden="true" style={{ color: '#2f52e6', fontWeight: 800 }}>✓</span>
                    {feature}
                  </li>
                ))}
              </ul>
              {item.limit && <p style={{ fontSize: 12.5, lineHeight: 1.45, color: '#5a6a8f', margin: '0 0 16px' }}>{item.limit}</p>}
              {/* There is nothing to request in the free plan once a paid one is on. */}
              {!(item.key === 'free' && !active) && <button onClick={() => setShowContactModal(item.key)} disabled={active} style={{
                marginTop: 'auto',
                background: active ? 'none' : '#2f52e6',
                color: active ? '#5a6a8f' : '#ffffff',
                border: active ? '1.5px solid #dbe4f7' : 'none',
                borderRadius: 12, padding: '11px 0', fontSize: 13, fontWeight: 700,
                cursor: active ? 'default' : 'pointer', fontFamily: 'inherit',
              }}>
                {active ? 'Current plan' : `Request ${item.name}`}
              </button>}
            </section>
          );
        })}
      </div>
    </>
  );
}
