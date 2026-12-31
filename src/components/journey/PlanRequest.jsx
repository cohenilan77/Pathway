// Asking for the AI plan from inside the chat, and what there is to do until it
// is switched on. Asking charges nothing.
import React, { useRef, useState } from 'react';
import PaymentCard from '../platform/PaymentCard.jsx';
import { requestLine } from '../../../lib/next-step.js';
import { sendPlanRequest } from '../../../lib/send-plan-request.js';

export default function PlanRequest({ schools, mba, undergrad, early, request, token, name, email, program, missingDates, onSent, onDates, onCompare, onLater, startOpen, onChoose }) {
  const [step, setStep] = useState(startOpen ? 'confirm' : 'offer');
  const sending = useRef(false);

  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    setStep('sending');
    const stored = await sendPlanRequest({ token, name, email, program });
    sending.current = false;
    if (stored) onSent({ plan: 'ai', createdAt: Date.now() });
    else setStep('failed');
  };

  if (request) {
    return (
      <section className="pp-card pj-plan-card" aria-label="Plan request">
        <p className="pj-card-title" role="status">Request sent</p>
        <p>{`${requestLine(request)} Nothing has been charged.`}</p>
        {missingDates > 0
          ? <p>While you wait, add your due dates. We’ll remind you a week before.</p>
          : <p>You’re all set. Your work is saved.</p>}
        <div className="pp-row">
          {missingDates > 0 && <button type="button" className="pp-btn pp-primary" onClick={onDates}>Add application dates</button>}
          <button type="button" className="pp-link" onClick={onCompare}>Compare plans</button>
        </div>
      </section>
    );
  }
  if (onChoose) {
    const choose = async () => {
      if (sending.current) return;
      sending.current = true;
      setStep('sending');
      const chosen = await onChoose('ai');
      sending.current = false;
      if (!chosen) setStep('failed');
    };
    return (
      <PaymentCard schools={[]} mba={mba} undergrad={undergrad} early={early} footer={(
        <>
          <p className="pp-note">It opens at once. Nothing is charged now. Our team contacts you about payment.</p>
          {step === 'failed' && <p className="pj-failed" role="alert">The plan was not changed. Try again.</p>}
          <div className="pp-row">
            <button type="button" className="pp-btn pp-primary" disabled={step === 'sending'} onClick={choose}>{step === 'sending' ? 'Opening…' : step === 'failed' ? 'Try again' : 'Choose AI plan'}</button>
            <button type="button" className="pp-btn" onClick={onCompare}>Compare plans</button>
            <button type="button" className="pp-link" onClick={onLater}>Not now</button>
          </div>
        </>
      )} />
    );
  }
  const offer = step === 'offer';
  return (
    <PaymentCard schools={[]} mba={mba} undergrad={undergrad} early={early} footer={(
      <>
        {!offer && <p>{`We’ll send this with ${email}.`}</p>}
        <p className="pp-note">Sending a request does not charge you.</p>
        {step === 'failed' && <p className="pj-failed" role="alert">Not sent. Try again.</p>}
        <div className="pp-row">
          {offer
            ? <button type="button" className="pp-btn pp-primary" onClick={() => setStep('confirm')}>Request AI plan</button>
            : <button type="button" className="pp-btn pp-primary" autoFocus disabled={step === 'sending'} onClick={send}>{step === 'sending' ? 'Sending…' : step === 'failed' ? 'Try again' : 'Send request'}</button>}
          {offer
            ? <button type="button" className="pp-btn" onClick={onCompare}>Compare plans</button>
            : <button type="button" className="pp-btn" disabled={step === 'sending'} onClick={() => setStep('offer')}>Cancel</button>}
          {offer && <button type="button" className="pp-link" onClick={onLater}>Not now</button>}
        </div>
      </>
    )} />
  );
}
