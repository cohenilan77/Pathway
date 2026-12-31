import React from 'react';
import { PLAN_CATALOG } from '../../../lib/plan-catalog.js';
import PlanPicker from '../journey/PlanPicker.jsx';
import { useNewLook } from '../journey/shellContext.js';
import { planCardState, requestLine, waitingRequest } from '../../../lib/next-step.js';

// Plan comparison used in Settings and the Live Chat page. Plans are switched
// on by an admin, so choosing one opens a request rather than changing it.
export default function PlanCards({ plan, setShowContactModal, planRequest, instantPlans, profile }) {
  if (useNewLook()) return <PlanPicker plan={plan} choose={setShowContactModal} planRequest={planRequest} instantPlans={instantPlans} profile={profile} />;
  return (
    <>
      <p style={{ fontSize: 13, color: '#5a6a8f', lineHeight: 1.5, margin: '0 0 18px' }}>
        {instantPlans ? 'Choose a plan and everything in it opens at once. Nothing is charged now. Our team contacts you about payment.' : 'Requesting a plan does not charge you. We contact you first, then switch it on.'}
      </p>
      {waitingRequest(planRequest, plan) && (
        <p role="status" style={{ fontSize: 13.5, fontWeight: 700, color: '#111a33', margin: '0 0 14px' }}>{requestLine(planRequest)}</p>
      )}
      <div className="pj-plans" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
        {PLAN_CATALOG.map((item) => {
          const held = planCardState(item.key, plan, planRequest);
          // Where a plan opens at once, any other plan can be tried.
          const state = instantPlans && held !== 'current' ? 'open' : held;
          const active = state === 'current';
          const badge = { current: 'Your plan', requested: 'Requested' }[state];
          return (
            <section key={item.key} aria-label={`${item.name} plan`} aria-current={active || undefined} style={{
              display: 'flex', flexDirection: 'column',
              border: active ? '2px solid #3a63ff' : state === 'requested' ? '2px dashed #3a63ff' : '1.5px solid #dbe4f7',
              background: active ? '#eef4ff' : '#ffffff',
              borderRadius: 16, padding: '20px 18px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0 8px' }}>
                <div style={{ fontSize: 15.5, fontWeight: 700, color: '#111a33' }}>{item.name}</div>
                {badge && <span style={{ whiteSpace: 'nowrap', fontSize: 12, fontWeight: 700, borderRadius: 999, padding: active ? '3px 10px' : 0, background: active ? '#2f52e6' : 'none', color: active ? '#ffffff' : '#2f52e6' }}>{active ? `✓ ${badge}` : badge}</span>}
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
              {state === 'included' && <p style={{ marginTop: 'auto', marginBottom: 0, padding: '11px 0', fontSize: 13, fontWeight: 600, color: '#5a6a8f', textAlign: 'center' }}>Included in your plan</p>}
              {state !== 'included' && <button onClick={() => setShowContactModal(item.key)} disabled={state !== 'open'} style={{
                marginTop: 'auto',
                background: state === 'open' ? '#2f52e6' : 'none',
                color: state === 'open' ? '#ffffff' : '#5a6a8f',
                border: state === 'open' ? 'none' : '1.5px solid #dbe4f7',
                borderRadius: 12, padding: '11px 0', fontSize: 13, fontWeight: 700,
                cursor: state === 'open' ? 'pointer' : 'default', fontFamily: 'inherit',
              }}>
                {active ? 'Current plan' : state === 'requested' ? 'Request sent' : `${instantPlans ? 'Choose' : 'Request'} ${item.name}`}
              </button>}
            </section>
          );
        })}
      </div>
    </>
  );
}
