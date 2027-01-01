// The first page of the menu: the next step, the way to the goal, where the
// student stands, and the chosen schools. Everything comes from saved data.
import React from 'react';
import { getCandidateKpiDisplayItems } from '../../../lib/candidate-kpi-schemas.js';
import { PART_NAMES } from '../../../lib/analysis-summary.js';
import { itemsFor, scoreFor } from '../candidate/UndergradKpiPanel.jsx';
import { face } from './SchoolBubbles.jsx';

const ROUND = 2 * Math.PI * 47;
const number = value => (value != null && value !== '' && Number.isFinite(Number(value)) ? Math.round(Number(value)) : null);

// The scorer's names, in the student's words.
const PLAIN = {
  'Academic Foundation': 'Studies', 'Curiosity & Interests': 'Interests', 'Activity Exploration': 'Activities', 'Initiative & Habits': 'Habits', 'Direction Fit': 'Direction',
  'Testing Awareness': 'Test score', 'Narrative Seeds': 'Your story', 'Profile Completeness': 'How complete your profile is', Tests: 'Test score',
  'Academic Base': 'Studies', 'Subject Direction': 'Direction', 'Activity Depth': 'Activities', 'Testing Readiness': 'Test score', 'Initiative / Projects': 'Projects', 'Consistency / Momentum': 'Habits',
};

function partsOf(profile, scores) {
  if (profile?.category === 'Undergraduate') return itemsFor(profile, scores).map(([label, keys]) => ({ key: label, label: PLAIN[label] || label, value: scoreFor(scores, keys) }));
  return getCandidateKpiDisplayItems(scores, profile).map(({ key, label, value }) => ({ key, label: PART_NAMES[key] || label, value: number(value) }));
}

export default function DashboardScreen({ goal, take, onChat, profile, scores, schools = [], names = {}, onSchool, applications = [], onApplication, lines, dates }) {
  if (!goal) return null;
  const started = !!profile?.category;
  const overall = number(scores?.overall);
  const parts = started && overall != null ? partsOf(profile, scores) : [];
  const { action } = goal;
  return (
    <div className="pj-page pj-dash">
      {dates}
      <section className="pj-dash-next" data-colour="pink" aria-label="Your next step">
        <p>{goal.title}</p>
        <h2>{started && action ? action.title : started ? 'You are on track' : 'Tell us what you are applying for'}</h2>
        {started && action?.why && <span>{action.why}</span>}
        <button type="button" className="pj-btn pj-primary" onClick={() => (started && action ? take(action) : onChat())}>{(started && action?.actionLabel) || 'Go to your advisor'}</button>
      </section>

      {started && (
        <div className="pj-dash-side">
          <section className="pj-dash-card" aria-label="Your steps">
            <h2>Your steps</h2>
            <ol className="pj-dash-steps">
              {goal.steps.map((step, index) => (
                <li key={step.label} data-done={step.done || undefined} aria-current={step.current ? 'step' : undefined}>
                  <i aria-hidden="true">{index + 1}</i><b>{step.label}</b><small>{step.done ? 'Done' : step.current ? 'Now' : 'Next'}</small>
                </li>
              ))}
            </ol>
          </section>
          {applications.length > 0 && (
            <section className="pj-dash-card" aria-label="My applications">
              <h2>My applications</h2>
              <ul className="pj-dash-jobs">
                {applications.map(app => (
                  <li key={app.key}><button type="button" className="pj-row-card" data-done={app.applied ? true : undefined} onClick={() => onApplication(app)}>
                    <span><b translate="no" dir="auto">{app.title || app.company || '…'}</b><small translate="no" dir="auto">{app.title ? app.company : ''}</small></span><small>{app.applied ? 'Applied' : 'To send'}</small>
                  </button></li>
                ))}
              </ul>
            </section>
          )}
          {schools.length > 0 && (
            <section className="pj-dash-card" aria-label="Your schools">
              <h2>Your schools</h2>
              <ul className="pj-dash-schools">
                {schools.map((item) => {
                  const { mark, unit, label } = face(item);
                  return (
                    <li key={item.school}>
                      <button type="button" data-colour={item.colour} onClick={() => onSchool(item.school)}>
                        <i><b>{mark}</b><small>{unit}</small></i>
                        <span><b translate="no">{names[item.school] || item.school}</b><small>{label}</small><em aria-hidden="true"><u style={{ width: `${Math.round(item.share * 100)}%` }} /></em></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      {started && (
        <section className="pj-dash-card" aria-label="Where you stand">
          <h2>Where you stand</h2>
          {overall == null ? <p className="pj-page-note">Your score appears here once your advisor knows enough about you.</p> : <>
            <div className="pj-dash-score">
              <span className="pj-dash-ring">
                <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" /><circle cx="50" cy="50" r="47" strokeDasharray={`${(overall / 100) * ROUND} ${ROUND}`} /></svg>
                <b>{overall}</b>
              </span>
              <p><span>How strong your profile is now, out of 100.</span>{profile.category !== 'Personal Development' && <> <span>It is not your chance of getting in.</span></>}</p>
            </div>
            <ul className="pj-dash-parts">
              {parts.filter(part => part.key !== 'narrative' || profile.category !== 'Personal Development').map(part => (
                <li key={part.key} data-none={part.value == null || undefined}>
                  <span>{part.label}</span><small>{part.value ?? 'Not added yet'}</small>
                  <i aria-hidden="true"><u style={{ width: `${part.value ?? 0}%` }} /></i>
                </li>
              ))}
            </ul>
            {lines}
          </>}
        </section>
      )}
    </div>
  );
}
