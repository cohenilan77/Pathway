// The three plans side by side. The one they have is marked and outlined.
import React from 'react';
import { PLAN_CATALOG, planFeatures } from '../../../lib/plan-catalog.js';
import { undergradGradeNumber } from '../../../lib/undergrad-profile.js';
import { planCardState, requestLine, waitingRequest } from '../../../lib/next-step.js';
import { OkIcon } from '../platform/icons.jsx';

const COLOURS = { ai: 'pink', ai_strategy: 'lilac' };

export default function PlanPicker({ plan, choose, planRequest, instantPlans, profile }) {
  const undergrad = profile?.category === 'Undergraduate';
  const grade = undergrad ? undergradGradeNumber(profile) : null;
  const reader = { undergrad, early: !!grade && grade <= 10 };
  return (
    <>
      <p className="pj-page-note">{instantPlans ? 'Choose a plan and everything in it opens at once. Nothing is charged now. Our team contacts you about payment.' : 'Requesting a plan does not charge you. We contact you first, then switch it on.'}</p>
      {waitingRequest(planRequest, plan) && <p className="pj-page-note" role="status"><b>{requestLine(planRequest)}</b></p>}
      <div className="pj-plan-cards">
        {PLAN_CATALOG.map((item) => {
          const held = planCardState(item.key, plan, planRequest);
          // Where a plan opens at once, any other plan can be tried.
          const state = instantPlans && held !== 'current' ? 'open' : held;
          return (
            <section key={item.key} aria-label={`${item.name} plan`} aria-current={state === 'current' || undefined} data-colour={COLOURS[item.key]} data-state={state}>
              <header><h3>{item.name}</h3>{state === 'current' && <em><OkIcon />Your plan</em>}{state === 'requested' && <em>Requested</em>}</header>
              <p className="pj-price"><b>{item.price}</b>{item.priceSuffix && <span>{` ${item.priceSuffix}`}</span>}<small>{item.period}</small></p>
              <ul>{planFeatures(item, reader).map(feature => <li key={feature}><OkIcon /><span>{feature}</span></li>)}</ul>
              {item.limit && <p className="pj-plan-limit">{item.limit}</p>}
              {state === 'included' ? <p className="pj-plan-held">Included in your plan</p>
                : <button type="button" className={`pj-btn${item.key === 'free' ? '' : ' pj-primary'}`} disabled={state !== 'open'} onClick={() => choose(item.key)}>{state === 'current' ? 'Current plan' : state === 'requested' ? 'Request sent' : `${instantPlans ? 'Choose' : 'Request'} ${item.name}`}</button>}
            </section>
          );
        })}
      </div>
    </>
  );
}
