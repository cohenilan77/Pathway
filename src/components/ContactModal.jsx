import React, { useState } from 'react';
import { PLAN_CATALOG } from '../../lib/plan-catalog.js';
import { useDialog } from '../lib/useDialog.js';
import { requestLine } from '../../lib/next-step.js';

const CONTACT_EMAIL = 'cohenilan@gmail.com';

export default function ContactModal({ onClose, profile, user, token, requestedPlan, planRequest, onRequested }) {
  // Opened without a plan it is a general enquiry (true), not a plan key.
  const requested = PLAN_CATALOG.find(item => item.key === requestedPlan);
  const planName = requested?.name;
  const [form, setForm] = useState({
    name: profile?.name || user?.name || '',
    email: profile?.email || user?.email || '',
    phone: '',
    program: profile?.program || profile?.degree || '',
    message: planName ? `I'd like to switch to the ${planName} plan.` : '',
  });

  const [status, setStatus] = useState('idle'); // idle | sending | sent | saved | error

  const dialog = useDialog(onClose);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  // Offered as a link if sending fails, so what was typed isn't lost.
  const mailtoHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Pathway inquiry')}&body=${encodeURIComponent(
    `Name: ${form.name}\nEmail: ${form.email}\nPhone: ${form.phone || '—'}\nProgram: ${form.program || '—'}\n\nMessage:\n${form.message || '—'}`
  )}`;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus('sending');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(requested ? { ...form, plan: requested.key } : form),
      });
      const data = res.ok ? await res.json().catch(() => ({})) : null;
      // "saved" without an email means staff can see it but were not alerted.
      setStatus(!res.ok ? 'error' : data.saved && data.emailed === false ? 'saved' : 'sent');
      if (requested && data?.saved) onRequested?.({ plan: requested.key, createdAt: Date.now() });
    } catch {
      setStatus('error');
    }
  };

  return (
    <div
      className="pp-dialog-back"
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(15,26,48,0.72)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={planName ? `Request the ${planName} plan` : 'Talk to our team'}
        tabIndex={-1}
        className="pp-dialog pp-request"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#faf7f2',
          borderRadius: 20,
          maxWidth: 540,
          width: '100%',
          boxShadow: '0 24px 80px rgba(15,26,48,0.32), 0 4px 16px rgba(15,26,48,0.12)',
          maxHeight: 'calc(100dvh - 40px)',
          overflowX: 'hidden',
          overflowY: 'auto',
        }}
      >
        {/* Header */}
        <div
          className="pp-dialog-head"
          style={{
            background: '#16233f',
            padding: '32px 40px 28px',
            position: 'relative',
          }}
        >
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              position: 'absolute', top: 18, right: 20,
              background: 'none', border: 'none', cursor: 'pointer',
              color: '#9bb0d8', fontSize: 22, lineHeight: 1,
              padding: '4px 8px', borderRadius: 6,
              transition: 'color .15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = '#f4da90')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#9bb0d8')}
          >
            ×
          </button>
          <div
            className="pp-dialog-tag"
            style={{
              display: 'inline-block',
              background: 'linear-gradient(90deg,#cbab5e,#f4da90)',
              borderRadius: 4,
              padding: '3px 10px',
              fontSize: 12, fontWeight: 700, letterSpacing: '1.2px',
              color: '#42320a', marginBottom: 12,
              fontFamily: "'Public Sans',sans-serif",
              textTransform: 'uppercase',
            }}
          >
            Pathway
          </div>
          <h2
            style={{
              fontFamily: "'Playfair Display',serif",
              fontSize: 26, fontWeight: 800,
              color: '#faf7f2', margin: 0, lineHeight: 1.2,
            }}
          >
            {planName ? `Request the ${planName} plan` : 'Talk to our team'}
          </h2>
          <p
            style={{
              fontFamily: "'Public Sans',sans-serif",
              fontSize: 14, color: '#9bb0d8',
              margin: '8px 0 0', lineHeight: 1.5,
            }}
          >
            {requested?.priceSuffix && `${requested.price} ${requested.priceSuffix}, ${requested.period}. `}
            {requested && 'Sending this does not charge you or change your plan. '}
            {status !== 'saved' && 'We will contact you within one business day.'}
          </p>
          {requested && planRequest?.plan === requested.key && (
            <p role="status" style={{ fontSize: 14, color: '#faf7f2', margin: '10px 0 0', lineHeight: 1.5 }}>{requestLine(planRequest)}</p>
          )}
        </div>

        {/* Success state */}
        {status === 'sent' && (
          <div style={{ padding: '40px', textAlign: 'center' }}>
            <div style={{ width: 60, height: 60, borderRadius: '50%', background: '#f0fdf4', border: '2px solid #86efac', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', fontSize: 28 }}>✓</div>
            <h3 style={{ fontFamily: "'Playfair Display',serif", fontSize: 22, fontWeight: 700, color: '#16233f', margin: '0 0 10px' }}>{requested ? 'Request sent' : 'Message sent'}</h3>
            <p style={{ fontSize: 14, color: '#7a8295', margin: '0 0 24px', lineHeight: 1.6 }}>We'll be in touch within one business day.</p>
            <button onClick={onClose} className="pp-dialog-primary" style={{ background: '#16233f', color: '#faf7f2', border: 'none', borderRadius: 10, padding: '12px 28px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Close</button>
          </div>
        )}

        {status === 'saved' && (
          <div role="status" style={{ padding: '40px', textAlign: 'center' }}>
            <h3 style={{ fontFamily: "'Playfair Display',serif", fontSize: 22, fontWeight: 700, color: '#16233f', margin: '0 0 10px' }}>Request saved</h3>
            <p style={{ fontSize: 14, color: '#7a8295', margin: '0 0 24px', lineHeight: 1.6 }}>
              Your request is saved for our team, but the email alerting them did not send. For a quicker reply, you can also <a href={mailtoHref} style={{ color: '#16233f', fontWeight: 700 }}>email us</a> at {CONTACT_EMAIL}.
            </p>
            <button onClick={onClose} className="pp-dialog-primary" style={{ background: '#16233f', color: '#faf7f2', border: 'none', borderRadius: 10, padding: '12px 28px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Close</button>
          </div>
        )}

        {/* Form */}
        {status !== 'sent' && status !== 'saved' && <form onSubmit={handleSubmit} style={{ padding: '32px 40px 0' }}>
          <div className="pp-dialog-pair" style={{ display: 'flex', gap: 16, marginBottom: 18 }}>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Full Name</label>
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                placeholder="Jane Smith"
                style={inputStyle}
                onFocus={inputFocus}
                onBlur={inputBlur}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Email</label>
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                required
                placeholder="jane@example.com"
                style={inputStyle}
                onFocus={inputFocus}
                onBlur={inputBlur}
              />
            </div>
          </div>

          <div className="pp-dialog-pair" style={{ display: 'flex', gap: 16, marginBottom: 18 }}>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>
                Phone{' '}
                <span style={{ color: '#adb5c7', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                placeholder="+1 (555) 000-0000"
                style={inputStyle}
                onFocus={inputFocus}
                onBlur={inputBlur}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Program Type</label>
              <input
                name="program"
                value={form.program}
                onChange={handleChange}
                placeholder="MBA, JD, MD…"
                style={inputStyle}
                onFocus={inputFocus}
                onBlur={inputBlur}
              />
            </div>
          </div>

          <div style={{ marginBottom: 22 }}>
            <label style={labelStyle}>Message</label>
            <textarea
              name="message"
              value={form.message}
              onChange={handleChange}
              rows={4}
              placeholder="Tell us about your goals and how we can help…"
              style={{
                ...inputStyle,
                resize: 'vertical',
                minHeight: 96,
                lineHeight: 1.5,
              }}
              onFocus={inputFocus}
              onBlur={inputBlur}
            />
          </div>

          {status === 'error' && (
            <div role="alert" style={{ marginBottom: 16, padding: '12px 16px', background: '#fff5f5', border: '1px solid #fecaca', borderRadius: 10, fontSize: 13, color: '#b42318', fontWeight: 600, lineHeight: 1.5 }}>
              Your inquiry was not sent. Please try again, or <a href={mailtoHref} style={{ color: '#b42318' }}>send it by email</a> to {CONTACT_EMAIL}.
            </div>
          )}

          <button
            type="submit"
            className="pp-dialog-primary"
            style={{
              width: '100%',
              background: 'linear-gradient(135deg,#cbab5e,#f4da90)',
              color: '#42320a',
              border: 'none', borderRadius: 10,
              padding: '14px 0',
              fontSize: 15, fontWeight: 800,
              fontFamily: "'Public Sans',sans-serif",
              cursor: 'pointer',
              letterSpacing: '.3px',
              boxShadow: '0 4px 14px rgba(184,144,47,0.28)',
              transition: 'opacity .15s, transform .1s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.opacity = '0.92';
              e.currentTarget.style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.opacity = '1';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          disabled={status === 'sending'}
          >
            {status === 'sending' ? 'Sending…' : requested ? 'Send request' : 'Send message'}
          </button>
        </form>}

        {/* Footer */}
        <div
          className="pp-dialog-foot"
          style={{
            padding: '16px 40px 24px',
            textAlign: 'center',
          }}
        >
          <span
            style={{
              fontFamily: "'Public Sans',sans-serif",
              fontSize: 12, color: '#adb5c7',
              letterSpacing: '.4px',
            }}
          >
            Pathway Private Office · Confidential
          </span>
        </div>
      </div>
    </div>
  );
}

const labelStyle = {
  display: 'block',
  fontFamily: "'Public Sans',sans-serif",
  fontSize: 12, fontWeight: 700,
  color: '#3a425a', marginBottom: 6,
  letterSpacing: '.3px',
};

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  fontFamily: "'Public Sans',sans-serif",
  fontSize: 14, color: '#16233f',
  background: '#f6f1e8',
  border: '1.5px solid #e7dcc7',
  borderRadius: 9,
  padding: '10px 13px',
  outline: 'none',
  transition: 'border-color .15s, box-shadow .15s',
};

function inputFocus(e) {
  e.currentTarget.style.borderColor = '#cbab5e';
  e.currentTarget.style.boxShadow = '0 0 0 3px rgba(184,144,47,0.12)';
  e.currentTarget.style.background = '#faf7f2';
}

function inputBlur(e) {
  e.currentTarget.style.borderColor = '#e7dcc7';
  e.currentTarget.style.boxShadow = 'none';
  e.currentTarget.style.background = '#f6f1e8';
}
