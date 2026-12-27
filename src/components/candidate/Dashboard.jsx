import React, { useContext } from 'react';
import { JourneyContext } from '../journey/shellContext.js';
import { miniCalendar } from '../../../lib/undergrad/candidate-view.js';
import { undergradScoreLabel } from '../../../lib/undergrad/profile-temperature.js';
import UndergradKpiPanel from './UndergradKpiPanel.jsx';

const UNDERGRAD_HELPER_TEXT = 'This is not an admissions chance. It measures how strong your profile is becoming for your stage.';

function fmtDay(date) {
  if (!date) return '—';
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function ScoreRing({ value }) {
  const pct = Math.max(0, Math.min(100, value ?? 0));
  const r = 42;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <svg viewBox="0 0 100 100" width="104" height="104" style={{ flexShrink: 0 }}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="#f2f6ff" strokeWidth="9" />
      <circle cx="50" cy="50" r={r} fill="none" stroke="url(#dashGrad)" strokeWidth="9"
        strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round" transform="rotate(-90 50 50)" />
      <defs>
        <linearGradient id="dashGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3a63ff" />
          <stop offset="100%" stopColor="#6d8cff" />
        </linearGradient>
      </defs>
      <text x="50" y="54" textAnchor="middle" fontSize="24" fontWeight="800" fill="#111a33" fontFamily="inherit">{value != null ? value : '–'}</text>
      <text x="50" y="70" textAnchor="middle" fontSize="8.5" fontWeight="700" letterSpacing="1" fill="#97a3c0" fontFamily="inherit">READINESS</text>
    </svg>
  );
}

// Undergrad Dashboard mini calendar insight. Reads the stored engine state and
// opens the full Tracker on click. Undergraduate candidates only.
function UndergradMiniCalendar({ undergrad, setCandTab }) {
  const mini = miniCalendar(undergrad || {}, Date.now());
  const cells = [
    ['Today', mini.counts.today],
    ['This week', mini.counts.thisWeek],
    ['Overdue', mini.counts.overdue, mini.counts.overdue ? '#e8476b' : '#111a33'],
  ];
  return (
    <Card style={{ cursor: 'pointer' }}>
      <div onClick={() => setCandTab?.('calendar')} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setCandTab?.('calendar'); }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.6px', color: '#8b97b8', textTransform: 'uppercase' }}>Calendar</div>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#3a63ff' }}>Open →</span>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {cells.map(([label, value, tone]) => (
            <div key={label} style={{ flex: 1, background: '#f2f6ff', borderRadius: 12, padding: '12px 10px', textAlign: 'center' }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: tone || '#111a33' }}>{value}</div>
              <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.4px', color: '#8b97b8', textTransform: 'uppercase', marginTop: 3 }}>{label}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 12.5, color: '#5a6a8f', marginTop: 12 }}>Next deadline · {mini.nextDeadline ? `${fmtDay(mini.nextDeadline.date)} — ${mini.nextDeadline.title}` : 'None yet'}</div>
      </div>
    </Card>
  );
}

function Card({ children, style }) {
  return (
    <div style={{ background: '#fff', borderRadius: 22, border: '1px solid #dbe4f7', boxShadow: '0 1px 2px rgba(30,45,90,.04),0 10px 30px rgba(30,45,90,.05)', padding: 24, ...style }}>
      {children}
    </div>
  );
}

function CardLabel({ children }) {
  return <div className="pj-eyebrow" style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.6px', color: '#8b97b8', marginBottom: 14, textTransform: 'uppercase' }}>{children}</div>;
}

// The single most useful next move, derived from real data only.
function nextBestMove({ tasks, weaknesses, overall, isUndergrad }) {
  if (tasks && tasks.length) return { text: tasks[0], tab: isUndergrad ? 'calendar' : 'advisor', cta: 'Open tracker' };
  if (overall == null) return { text: 'Start your profile analysis with the advisor.', tab: isUndergrad ? 'studentProfile' : 'advisor', cta: 'Talk to advisor' };
  if (weaknesses && weaknesses.length) return { text: `Close a key gap: ${weaknesses[0]}`, tab: isUndergrad ? 'studentProfile' : 'advisor', cta: 'Work on it' };
  return { text: 'Keep building — review your roadmap and next steps.', tab: isUndergrad ? 'ugRoadmap' : 'advisor', cta: 'Open roadmap' };
}

// ── Undergraduate journey dashboard ─────────────────────────────────────────
// Undergrad gets a trajectory-first shell: a horizontal stage map as the hero, a
// "where you are -> projected" score, and grade-driven milestones. Graduate and
// every other track keep the score-ring layout in Dashboard() untouched.

function gradeNumber(profile) {
  const m = String(profile?.grade || profile?.currentGrade || '').match(/\d{1,2}/);
  return m ? Number(m[0]) : null;
}

// Milestones are keyed off the student's grade, so a 9th-grader and a 12th-grader
// see a different, stage-appropriate set instead of the same static placeholders.
function undergradMilestones(profile) {
  const grade = gradeNumber(profile);
  if (grade != null && grade <= 9) {
    return [
      { title: 'Build strong Grade 9 habits', detail: 'Your GPA starts now — aim for consistency across every core subject.' },
      { title: 'Sample 2–3 activities', detail: 'Try clubs, sports, or projects to find what genuinely interests you.' },
      { title: 'Start a curiosity log', detail: 'Collect the moments and interests that become essays later.' },
    ];
  }
  if (grade === 10) {
    return [
      { title: 'Go deeper on one or two activities', detail: 'Shift from trying things to committing and taking initiative.' },
      { title: 'Get familiar with the PSAT', detail: 'Learn the test format early so junior year stays calm.' },
      { title: 'Add academic rigor', detail: 'Pick a stretch course to show an upward trajectory.' },
    ];
  }
  if (grade === 11) {
    return [
      { title: 'Lock your SAT / ACT plan', detail: 'Sit your first official test and set a target score.' },
      { title: 'Draft your university shortlist', detail: 'Build a balanced reach, target, and likely list.' },
      { title: 'Step into a leadership role', detail: 'Turn participation into ownership with real impact.' },
    ];
  }
  if (grade != null && grade >= 12) {
    return [
      { title: 'Finalize your university list', detail: 'Confirm where you are applying and lock every deadline.' },
      { title: 'Polish your essays', detail: 'Complete your personal statement and each supplement.' },
      { title: 'Submit on time', detail: 'Track required documents and hit every application deadline.' },
    ];
  }
  return [
    { title: 'Tell us your grade', detail: 'Share where you are in school so milestones match your year.' },
    { title: 'Explore your interests', detail: 'Note the subjects and activities you enjoy most right now.' },
    { title: 'Start your profile', detail: 'A quick analysis unlocks your personalized roadmap.' },
  ];
}

function JourneyMap({ steps, currentIdx, setCandTab }) {
  return (
    <Card style={{ gridColumn: '1 / -1', background: 'linear-gradient(135deg,#eef1ff,#f2f6ff)', border: '1px solid #e8efff' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.6px', color: '#6d8cff', textTransform: 'uppercase' }}>Your journey</div>
          <div style={{ fontFamily: "'Bricolage Grotesque',serif", fontSize: 22, fontWeight: 700, color: '#111a33', marginTop: 6 }}>Foundation → Applications</div>
        </div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#3a63ff' }}>Stage {Math.min(currentIdx + 1, steps.length)} of {steps.length}</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', overflowX: 'auto', paddingBottom: 4 }}>
        {steps.map((label, i) => {
          const state = i < currentIdx ? 'done' : i === currentIdx ? 'current' : 'locked';
          const dot = state === 'done'
            ? { background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#fff', border: '2px solid transparent' }
            : state === 'current'
              ? { background: '#fff', color: '#3a63ff', border: '2px solid #3a63ff' }
              : { background: '#f2f6ff', color: '#8b97b8', border: '2px solid #f2f6ff' };
          return (
            <div key={label} style={{ flex: 1, minWidth: 76, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', position: 'relative' }}>
              {i > 0 && <div style={{ position: 'absolute', top: 16, right: '50%', width: '100%', height: 3, background: i <= currentIdx ? 'linear-gradient(90deg,#3a63ff,#6d8cff)' : '#f2f6ff' }} />}
              <button onClick={() => setCandTab?.('ugRoadmap')} title={label} style={{ position: 'relative', width: 34, height: 34, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', ...dot }}>
                {state === 'done' ? '✓' : i + 1}
              </button>
              <div style={{ fontSize: 11.5, fontWeight: state === 'current' ? 800 : 600, color: state === 'locked' ? '#8b97b8' : '#38456b', marginTop: 8, lineHeight: 1.25 }}>{label}</div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function TrajectoryScore({ scoreLabel, overall, profile }) {
  const grade = gradeNumber(profile);
  const yearsLeft = grade ? Math.max(0, 12 - grade) : 0;
  // Illustrative trajectory: more runway (younger grades) closes more of the gap to 100.
  const projected = overall == null ? null : Math.min(100, Math.round(overall + (100 - overall) * Math.min(1, yearsLeft / 4) * 0.6));
  return (
    <Card>
      <CardLabel>{scoreLabel}</CardLabel>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#8b97b8', letterSpacing: '.5px', textTransform: 'uppercase' }}>Where you are</div>
          <div style={{ fontFamily: "'Bricolage Grotesque',serif", fontSize: 34, fontWeight: 700, color: '#111a33', lineHeight: 1 }}>{overall != null ? overall : '–'}</div>
        </div>
        <div style={{ fontSize: 22, fontWeight: 800, color: '#6d8cff' }}>→</div>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#6d8cff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Projected by senior year</div>
          <div style={{ fontFamily: "'Bricolage Grotesque',serif", fontSize: 34, fontWeight: 700, color: '#3a63ff', lineHeight: 1 }}>{projected != null ? projected : '–'}</div>
        </div>
      </div>
      <div style={{ fontSize: 13, color: '#5a6a8f', lineHeight: 1.55, marginTop: 12 }}>
        {overall == null
          ? 'Start your profile analysis to see your trajectory.'
          : grade
            ? `Grade ${grade} today — this is where focused work can take you by senior year.`
            : 'This is where focused work can take you by senior year.'}
      </div>
    </Card>
  );
}

function MilestonesCard({ profile }) {
  const grade = gradeNumber(profile);
  const items = undergradMilestones(profile);
  return (
    <Card>
      <CardLabel>{grade ? `Grade ${grade} milestones` : 'Milestones'}</CardLabel>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {items.map((m, i) => (
          <div key={i} style={{ display: 'flex', gap: 11, alignItems: 'flex-start' }}>
            <span style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, background: '#f2f6ff', color: '#3a63ff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800 }}>{i + 1}</span>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#111a33' }}>{m.title}</div>
              <div style={{ fontSize: 12.5, color: '#5a6a8f', lineHeight: 1.45, marginTop: 2 }}>{m.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

// Large, visual 0–100 candidate rating gauge — the focal point of the summary
// card. The value is sourced live from scores.overall (the AI advisor's computed
// competitiveness/readiness score); nothing is hardcoded, so it re-renders every
// time the advisor runs a fresh analysis.
function CandidateRatingGauge({ value, label }) {
  const has = value != null && Number.isFinite(Number(value));
  const pct = has ? Math.max(0, Math.min(100, Number(value))) : 0;
  const r = 62;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flexShrink: 0 }}>
      <svg viewBox="0 0 150 150" width="150" height="150">
        <circle cx="75" cy="75" r={r} fill="none" stroke="#f2f6ff" strokeWidth="13" />
        <circle cx="75" cy="75" r={r} fill="none" stroke="url(#ratingGrad)" strokeWidth="13"
          strokeDasharray={c} strokeDashoffset={has ? offset : c} strokeLinecap="round" transform="rotate(-90 75 75)"
          style={{ transition: 'stroke-dashoffset .6s ease' }} />
        <defs>
          <linearGradient id="ratingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3a63ff" />
            <stop offset="100%" stopColor="#6d8cff" />
          </linearGradient>
        </defs>
        <text x="75" y="78" textAnchor="middle" fontSize="40" fontWeight="800" fill="#111a33" fontFamily="inherit">{has ? Math.round(pct) : '–'}</text>
        <text x="75" y="98" textAnchor="middle" fontSize="11" fontWeight="700" letterSpacing="1.2" fill="#97a3c0" fontFamily="inherit">/ 100</text>
      </svg>
      <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '.6px', color: '#6d8cff', textTransform: 'uppercase' }}>{label}</div>
    </div>
  );
}

// Hero candidate summary card. Every field is read straight from live profile /
// scores state — any field that is missing is simply skipped, never mocked.
function CandidateSummaryCard({ profile, scores, scoreLabel, chosenSchools, authUser, currentTrack }) {
  const name = authUser?.name || profile?.name || 'Candidate';
  const type = profile?.category || profile?.degreeType || profile?.pathwayType || currentTrack || 'Undergraduate';
  const gpa = profile?.gpa || profile?.academic || profile?.grades;
  const major = profile?.intendedMajor || profile?.major || profile?.subjects;
  const grade = gradeNumber(profile);
  const geography = profile?.targetCountries || profile?.countries || profile?.destination;
  const tests = profile?.tests || profile?.testScore || profile?.sat || profile?.act || profile?.testingPlan;
  const targets = Array.isArray(chosenSchools) ? chosenSchools.filter(Boolean) : [];

  const facts = [
    grade != null && ['Grade', `Grade ${grade}`],
    gpa && ['GPA', String(gpa)],
    major && ['Intended major', String(major)],
    tests && ['Testing', String(tests)],
    geography && ['Target geography', Array.isArray(geography) ? geography.join(', ') : String(geography)],
    targets.length && ['Target schools', targets.slice(0, 3).join(', ') + (targets.length > 3 ? ` +${targets.length - 3}` : '')],
  ].filter(Boolean);

  return (
    <Card style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 260 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
          <div style={{ fontFamily: "'Bricolage Grotesque',serif", fontSize: 28, fontWeight: 700, color: '#111a33', lineHeight: 1.1 }}>{name}</div>
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.4px', color: '#3a63ff', background: '#eef1ff', border: '1px solid #e8efff', borderRadius: 999, padding: '4px 11px', textTransform: 'capitalize' }}>{type}</span>
        </div>
        <div style={{ fontSize: 12.5, color: '#8b97b8', fontWeight: 600, marginBottom: 16 }}>{scoreLabel}</div>
        {facts.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
            {facts.map(([label, val]) => (
              <div key={label}>
                <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.5px', color: '#8b97b8', textTransform: 'uppercase' }}>{label}</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#111a33', marginTop: 3, lineHeight: 1.35 }}>{val}</div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 13.5, color: '#8b97b8', lineHeight: 1.55 }}>Chat with your advisor to build your profile — your details and rating will appear here.</div>
        )}
      </div>
      <CandidateRatingGauge value={scores?.overall} label={scoreLabel} />
    </Card>
  );
}

function UndergradJourneyDashboard({ steps, currentIdx, scores, scoreLabel, move, setCandTab, profile, strengths, weaknesses, tasks, undergrad, chosenSchools, authUser, currentTrack, onTalkToHuman }) {
  const overall = scores?.overall;
  return (
    <div className="pw-dashboard-page" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 28px 36px' }}>
      <div className="pw-dashboard-grid" style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 20, maxWidth: 1000, margin: '0 auto' }}>

        <CandidateSummaryCard profile={profile} scores={scores} scoreLabel={scoreLabel} chosenSchools={chosenSchools} authUser={authUser} currentTrack={currentTrack} />

        <JourneyMap steps={steps} currentIdx={currentIdx} setCandTab={setCandTab} />

        <div>
          <TrajectoryScore scoreLabel={scoreLabel} overall={overall} profile={profile} />
          <div style={{ fontSize: 12, color: '#8b97b8', lineHeight: 1.5, marginTop: 8, padding: '0 4px' }}>{UNDERGRAD_HELPER_TEXT}</div>
        </div>

        <Card style={{ background: 'linear-gradient(135deg,#eef1ff,#f2f6ff)', border: '1px solid #e8efff' }}>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.6px', color: '#6d8cff', textTransform: 'uppercase' }}>Your next best move</div>
          <div style={{ fontFamily: "'Bricolage Grotesque',serif", fontSize: 20, fontWeight: 700, color: '#111a33', margin: '8px 0 14px', lineHeight: 1.3 }}>{move.text}</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button onClick={() => setCandTab(move.tab)} style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#fff', border: 'none', borderRadius: 999, padding: '11px 20px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 3px 10px rgba(58,99,255,.4)' }}>{move.cta} →</button>
            <button onClick={onTalkToHuman} title="Talk to a human strategist" style={{ background: '#fff', color: '#3a63ff', border: '1px solid #dbe4f7', borderRadius: 999, padding: '11px 18px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Talk to Human</button>
          </div>
        </Card>

        <MilestonesCard profile={profile} />

        <UndergradMiniCalendar undergrad={undergrad} setCandTab={setCandTab} />

        <div style={{ gridColumn: '1 / -1' }}><UndergradKpiPanel scores={scores || {}} profile={profile || {}} /></div>

        {[
          ['Top strengths', (strengths || []).slice(0, 3), '#0ca678'],
          ['Current risks', (weaknesses || []).slice(0, 3), '#e8476b'],
          ['Next tasks', (tasks || []).slice(0, 3), '#3a63ff'],
        ].map(([label, items, color]) => (
          <Card key={label}>
            <CardLabel>{label}</CardLabel>
            {items.length ? items.map((item, index) => (
              <div key={index} style={{ display: 'flex', gap: 9, fontSize: 13, color: '#38456b', lineHeight: 1.45, marginBottom: 9 }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, marginTop: 6, flexShrink: 0 }} />
                <span>{typeof item === 'string' ? item : item?.header || item?.title}</span>
              </div>
            )) : <div style={{ fontSize: 13, color: '#8b97b8' }}>Needs update</div>}
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard({ scores, currentConfig, STEPS, stepIdx, tasks, setCandTab, resetSession, requiresOAuthDetails, profile, strengths, weaknesses, undergrad, currentTrack, chosenSchools, authUser, onTalkToHuman, nextMove }) {
  // Set only inside the new chat shell, so the other tracks are unchanged.
  const journey = useContext(JourneyContext);
  const overall = scores?.overall;
  const isUndergrad = currentTrack === 'Undergraduate' || profile?.category === 'Undergraduate';
  const scoreLabel = isUndergrad ? (scores?.label || undergradScoreLabel(profile || {})) : (currentConfig?.scoreLabel || 'Competitiveness Score');
  const steps = STEPS || [];
  const safeStepIdx = Math.min(stepIdx ?? 0, Math.max(steps.length - 1, 0));
  // The platform shell passes the same next step every screen shows.
  // In the shell (nextMove given, or null when nothing is open) no other next
  // step or step count is named here.
  const goal = journey?.goal;
  const own = goal ? goal.action && { text: goal.action.title, cta: goal.action.actionLabel, run: () => journey.take(goal.action) } : nextMove;
  const shell = !isUndergrad && (!!goal || nextMove !== undefined);
  const move = shell ? own || { text: 'Nothing is waiting on you right now.' } : nextBestMove({ tasks, weaknesses, overall, isUndergrad });
  const focusItems = (weaknesses || []).slice(0, 3);

  // Undergraduate gets a distinct journey-first shell; every other track falls
  // through to the score-ring layout below, which stays completely untouched.
  if (isUndergrad) {
    return (
      <UndergradJourneyDashboard onTalkToHuman={onTalkToHuman}
        steps={steps} currentIdx={safeStepIdx} scores={scores} scoreLabel={scoreLabel}
        move={move} setCandTab={setCandTab} profile={profile}
        strengths={strengths} weaknesses={weaknesses} tasks={tasks} undergrad={undergrad}
        chosenSchools={chosenSchools} authUser={authUser} currentTrack={currentTrack}
      />
    );
  }

  return (
    <div className="pw-dashboard-page" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 28px 36px' }}>
      <div className="pw-dashboard-grid" style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 20, maxWidth: 1000, margin: '0 auto' }}>

        {/* Hero — Your next best move */}
        <Card style={{ gridColumn: '1 / -1', background: 'linear-gradient(135deg,#eef1ff,#f2f6ff)', border: '1px solid #e8efff', display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.6px', color: '#6d8cff', textTransform: 'uppercase', ...(goal && { color: '#5A6A8F' }) }}>{goal ? goal.title : 'Your next best move'}</div>
            <div style={{ fontFamily: "'Bricolage Grotesque',serif", fontSize: 24, fontWeight: 700, color: '#111a33', margin: '8px 0 14px', lineHeight: 1.3 }}>{move.text}</div>
            {goal && <div style={{ fontSize: 14, color: '#5A6A8F', margin: '-8px 0 14px' }}>{goal.now}</div>}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {move.cta && <button onClick={() => (move.run ? move.run() : setCandTab(move.tab))} style={{ background: 'linear-gradient(135deg,#3a63ff,#6d8cff)', color: '#fff', border: 'none', borderRadius: 999, padding: '11px 20px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 3px 10px rgba(58,99,255,.4)' }}>{move.cta} →</button>}
              <button onClick={resetSession} disabled={requiresOAuthDetails} style={{ background: '#fff', color: '#38456b', border: '1px solid #dbe4f7', borderRadius: 999, padding: '11px 18px', fontSize: 13.5, fontWeight: 600, cursor: requiresOAuthDetails ? 'not-allowed' : 'pointer', opacity: requiresOAuthDetails ? 0.45 : 1, fontFamily: 'inherit' }}>New session</button>
            </div>
          </div>
          <ScoreRing value={overall} />
        </Card>

        {/* Readiness detail */}
        <Card style={shell ? { gridColumn: '1 / -1' } : undefined}>
          <CardLabel>{scoreLabel}</CardLabel>
          <div style={{ fontFamily: "'Bricolage Grotesque',serif", fontSize: 26, fontWeight: 600, color: '#111a33', marginBottom: 6 }}>
            {overall != null ? `${overall} / 100` : 'Not analyzed yet'}
          </div>
          <div style={{ fontSize: 13, color: '#5a6a8f', lineHeight: 1.55 }}>
            Built from your full profile — uploaded files, chat context, and saved facts.
          </div>
        </Card>

        {/* Current progress */}
        {!shell && <Card>
          <CardLabel>Current Progress</CardLabel>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#111a33', marginBottom: 4 }}>Step {safeStepIdx + 1} of {steps.length || '–'}</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#3a63ff' }}>{steps[safeStepIdx] || '—'}</div>
          <div style={{ height: 8, background: '#f2f6ff', borderRadius: 4, marginTop: 16, overflow: 'hidden' }}>
            <div style={{ width: `${steps.length ? ((safeStepIdx + 1) / steps.length) * 100 : 0}%`, height: '100%', background: 'linear-gradient(90deg,#3a63ff,#6d8cff)' }} />
          </div>
        </Card>}

        {/* Smart focus */}
        {!isUndergrad && <Card style={{ gridColumn: '1 / -1' }}>
          <CardLabel>Smart focus</CardLabel>
          {focusItems.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {focusItems.map((w, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13.5, color: '#38456b', lineHeight: 1.5 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#e8476b', marginTop: 6, flexShrink: 0 }} />
                  {w}
                </div>
              ))}
            </div>
          ) : strengths && strengths.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {strengths.slice(0, 3).map((s, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13.5, color: '#38456b', lineHeight: 1.5 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#0ca678', marginTop: 6, flexShrink: 0 }} />
                  {s}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 13.5, color: '#8b97b8' }}>Your focus areas appear here after your first analysis.</div>
          )}
        </Card>}
      </div>
    </div>
  );
}
