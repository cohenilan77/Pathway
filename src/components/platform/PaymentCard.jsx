// What the AI plan costs and opens, once schools are chosen. Price, period and
// feature lines are the catalog's. Asking does not buy anything.
import React from 'react';
import { getPlan, planFeatures } from '../../../lib/plan-catalog.js';
import { requestLine } from '../../../lib/next-step.js';

export default function PaymentCard({ schools, mba, undergrad, early, request, onRequest, onCompare, onLater, footer }) {
  const plan = getPlan('ai');
  return (
    <section className="pp-card pp-plan-offer" aria-label="AI plan">
      {schools.length > 0 && <p><b>Saved: </b>{schools.join(', ')}.</p>}
      <p>{early ? 'Your schools, plan and practice tests, all open.' : undergrad ? 'Your schools, plan, practice tests and essays, all open.' : `With the plan you start on your ${mba ? 'MBA' : 'application'} story: why each school should believe your goal.`}</p>
      <p><b>{`AI plan: ${plan.price} ${plan.priceSuffix}, ${plan.period}.`}</b></p>
      <ul>{planFeatures(plan, { undergrad, early }).map(feature => <li key={feature}><span>{feature}</span></li>)}</ul>
      {footer || (
        <>
          {request
            ? <p role="status"><b>{requestLine(request)}</b></p>
            : <p className="pp-note">Sending a request does not charge you.</p>}
          <div className="pp-row">
            {!request && <button type="button" className="pp-btn pp-primary" onClick={onRequest}>Request AI plan</button>}
            <button type="button" className="pp-btn" onClick={onCompare}>Compare plans</button>
            {!request && <button type="button" className="pp-link" onClick={onLater}>Not now</button>}
          </div>
        </>
      )}
    </section>
  );
}
