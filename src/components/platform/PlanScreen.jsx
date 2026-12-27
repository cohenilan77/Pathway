// Plan tab until its own stage: today's tracker, from the same saved answers.
import React, { useMemo } from 'react';
import AdvisorTracker from '../candidate/AdvisorTracker.jsx';
import { buildTracker } from '../../../lib/insight-tracker.js';
import { normalizeProgramList } from '../../../lib/program-normalizer.js';
import { stepActions } from '../../lib/stepActions.js';
import { useNow } from '../../lib/useNow.js';
import '../candidate/advisor.css';

export default function PlanScreen(props) {
  const { profile, scores, programs, chosenSchools, narrative, cvText, essays, tasks, completedTasks, undergrad, reminders, onAsk, authUser, sessionLoading } = props;
  const now = useNow();
  const tracker = useMemo(
    () => buildTracker({ profile, scores, programs: normalizeProgramList(programs) || [], chosenSchools, narrative, cvText, essays, tasks, completedTasks, undergrad, now }),
    [profile, scores, programs, chosenSchools, narrative, cvText, essays, tasks, completedTasks, undergrad, now],
  );
  const { toggleStep, remindStep } = stepActions(props);
  const name = String(profile?.name || authUser?.name || '').trim().split(/\s+/)[0] || '';
  return (
    <>
      <div className="pp-head"><div><h1>Plan</h1><p>What to do next, from what you have saved.</p></div></div>
      {sessionLoading
        ? <p className="pp-empty" role="status">Loading your plan…</p>
        : (
          <div className="pp-tracker pa-root">
            <div className="pa-track"><AdvisorTracker tracker={tracker} name={name} reminders={reminders} now={now} onAsk={onAsk} onToggle={toggleStep} onRemind={remindStep} /></div>
          </div>
        )}
    </>
  );
}
