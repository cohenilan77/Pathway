// The school student's pages: the plan with activities and tests beside it, and
// the schools with applications and scholarships. All of it is saved data.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { journeyStages } from '../../../lib/undergrad/candidate-view.js';
import { plainPoint } from '../../../lib/undergrad/plain-points.js';
import { undergradGradeNumber } from '../../../lib/undergrad-profile.js';
import { formatDue } from '../../../lib/platform-view.js';
import { UNDERGRAD_LIST_REQUEST, openUndergradTasks } from '../../../lib/next-step.js';
import { normalizeProgramList } from '../../../lib/program-normalizer.js';
import { stepActions } from '../../lib/stepActions.js';
import { OkIcon } from '../platform/icons.jsx';
import { EssaySheetContext, JourneyContext } from './shellContext.js';
import PracticeTest, { keptRound } from './PracticeTest.jsx';
import SchoolListCard from './SchoolListCard.jsx';
import Scholarships from '../candidate/Scholarships.jsx';

const DAY = 864e5;
const dueText = value => formatDue(String(value || '').slice(0, 10)) || '';
const PLAN = ['ugRoadmap', 'dashboard', 'calendar', 'activities', 'testing'];
const ACTIVITY_AREAS = ['Activities', 'Leadership', 'Volunteering', 'Awards', 'Research', 'Projects'];
const STAGE_NAMES = { profile: 'About you', testing: 'Tests', experience: 'Activities', programs: 'Schools', essays: 'Essays', applications: 'Applications' };
const textOf = item => (typeof item === 'string' ? item : item?.header || item?.title || item?.name || '');
const listOf = value => (Array.isArray(value) ? value.map(textOf) : String(value || '').split(/[;\n]|,(?!\d)/))
  .map(item => String(item).trim()).filter(item => item && !/^(?:unknown|none|not sure.*|n\/a)$/i.test(item));
const unique = items => [...new Set(items)];

function Tabs({ items, active, onOpen }) {
  return (
    <div className="pj-tabs pj-ug-tabs" role="group" aria-label="Pages">
      {items.map(([key, label]) => <button type="button" key={key} aria-pressed={active === key} onClick={() => onOpen(key)}>{label}</button>)}
    </div>
  );
}

function TaskRow({ task, now, onToggle }) {
  const done = task.status === 'done';
  const late = !done && task.deadline && Date.parse(task.deadline) < now - DAY;
  const note = task.deadline ? dueText(task.deadline) : '';
  return (
    <button type="button" className="pj-row-card" aria-pressed={done} data-done={done || undefined} onClick={() => onToggle(task)}>
      <i aria-hidden="true">{done && <OkIcon />}</i>
      <span><b dir="auto">{task.header || task.title}</b>{(note || late) && <small>{late && <em className="pj-late">Late</em>}{note && <span>{note}</span>}</small>}</span>
    </button>
  );
}

function Plan({ undergrad, scores, profile, programs, chosenSchools, documents, regenerateRoadmap, busy, now = Date.now(), toggle, ask }) {
  const { goal, take } = useContext(JourneyContext);
  const open = openUndergradTasks(undergrad);
  const done = (undergrad?.tasks || []).filter(task => task?.status === 'done');
  const at = task => Date.parse(task.deadline) || Infinity;
  const groups = [
    ['This week', open.filter(task => at(task) <= now + 7 * DAY)],
    ['This month', open.filter(task => at(task) > now + 7 * DAY && at(task) <= now + 30 * DAY)],
    ['Later', open.filter(task => at(task) > now + 30 * DAY)],
  ].filter(([, items]) => items.length);
  const dates = (undergrad?.calendar || [])
    .filter(item => item.visibility !== 'consultant' && ['test_date', 'application_deadline'].includes(item.type) && item.status !== 'done' && Date.parse(item.date) >= now - DAY)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(0, 6);
  const stages = journeyStages({ undergrad, scores, profile, documents, programs: (programs || []).map(item => ({ ...item, chosen: (chosenSchools || []).includes(item.name) })) });
  const next = goal?.action;

  return (
    <>
      {next && next.id !== 'task' && (
        <section className="pj-ug-next" data-colour="lilac">
          <span>Next</span>
          <h2>{next.title}</h2>
          <p>{next.why}</p>
          <button type="button" className="pj-btn pj-primary" onClick={() => take(next)}>{next.actionLabel}</button>
        </section>
      )}
      {!open.length && (
        <section className="pj-empty" data-colour="sky">
          <h2>{done.length ? 'All done for now' : 'No tasks yet'}</h2>
          <p>{done.length ? 'Want more? Three small steps are enough for a month.' : 'Three small steps are enough to begin.'}</p>
          <button type="button" className="pj-btn pj-primary" disabled={busy} onClick={() => ask('Give me three small tasks for this month.')}>Give me three</button>
        </section>
      )}
      {groups.map(([label, items], index) => (
        <section key={label} className="pj-ug-group" data-colour={['pink', 'sky', 'lime'][index]}>
          <h2>{label}</h2>
          {items.map(task => <TaskRow key={task.id} task={task} now={now} onToggle={toggle} />)}
        </section>
      ))}
      {dates.length > 0 && (
        <section className="pj-ug-group" data-colour="peach">
          <h2>Dates</h2>
          {dates.map(item => <div className="pj-row-card" key={item.id || `${item.title}${item.date}`}><span><b dir="auto">{item.title}</b><small>{dueText(item.date)}</small></span></div>)}
        </section>
      )}
      <section className="pj-ug-stages" aria-label="How far you are">
        <h2>How far you are</h2>
        <ul>
          {stages.map(stage => (
            <li key={stage.key}>
              <i className="pj-ug-ring" style={{ '--p': stage.progress }} aria-hidden="true" />
              <span><b>{STAGE_NAMES[stage.key] || stage.label}</b><small>{`${stage.progress}%`}</small></span>
            </li>
          ))}
        </ul>
      </section>
      {done.length > 0 && (
        <details className="pj-panel"><summary>{`Done (${done.length})`}</summary>{done.slice(-12).reverse().map(task => <TaskRow key={task.id} task={task} now={now} onToggle={toggle} />)}</details>
      )}
      {open.length > 0 && <button type="button" className="pj-link" disabled={busy} onClick={() => regenerateRoadmap?.()}>Refresh my plan</button>}
    </>
  );
}

function Activities({ profile, strengths, weaknesses, undergrad, now, toggle, ask, tell, busy }) {
  const mine = unique([...listOf(profile?.strongestActivity), ...listOf(profile?.activities), ...listOf(profile?.extracurriculars), ...listOf(profile?.leadership), ...listOf(profile?.awardsProjects || profile?.awards)]).slice(0, 10);
  const tasks = openUndergradTasks(undergrad).filter(task => ACTIVITY_AREAS.includes(task.area));
  const good = unique((strengths || []).map(textOf).map(plainPoint).filter(Boolean)).slice(0, 3);
  const grow = unique((weaknesses || []).map(textOf).map(plainPoint).filter(Boolean)).slice(0, 3);
  return (
    <>
      <section className={mine.length ? 'pj-ug-next' : 'pj-empty'} data-colour="pink">
        <h2>{mine.length ? 'What you do' : 'What do you do outside class?'}</h2>
        {mine.length ? <ul className="pj-ug-chips">{mine.map(item => <li key={item} dir="auto">{item}</li>)}</ul> : <p>Clubs, sport, a job, helping at home. It all counts.</p>}
        <div className="pj-row">
          <button type="button" className="pj-btn pj-primary" onClick={() => tell('One thing I do outside class: ')}>Add one</button>
          <button type="button" className="pj-btn" disabled={busy} onClick={() => ask('Give me three activity ideas that fit me.')}>Give me ideas</button>
        </div>
      </section>
      {tasks.length > 0 && <section className="pj-ug-group" data-colour="lilac"><h2>To do</h2>{tasks.map(task => <TaskRow key={task.id} task={task} now={now} onToggle={toggle} />)}</section>}
      {(good.length > 0 || grow.length > 0) && (
        <div className="pj-ug-two">
          {good.length > 0 && <section data-colour="lime"><h2>Going well</h2><ul>{good.map(item => <li key={item} dir="auto">{item}</li>)}</ul></section>}
          {grow.length > 0 && <section data-colour="sky"><h2>To grow</h2><ul>{grow.map(item => <li key={item} dir="auto">{item}</li>)}</ul></section>}
        </div>
      )}
    </>
  );
}

function Tests({ undergrad, savePractice, authToken, sessionId, now, toggle, ask, tell, early, busy }) {
  const [test, setTest] = useState(null);
  const plan = undergrad?.testingPlan;
  const planned = plan && (plan.targetScore || plan.nextStep || plan.testDates?.length);
  const tasks = openUndergradTasks(undergrad).filter(task => task.area === 'Testing');
  const tiles = useRef(null);
  const close = () => { setTest(null); setTimeout(() => tiles.current?.querySelector('button')?.focus({ preventScroll: true }), 0); };
  if (test) return <PracticeTest key={test} testType={test} authToken={authToken} sessionId={sessionId} onClose={close} onScore={savePractice} />;
  const about = (type, length) => {
    if (keptRound(sessionId, type)?.phase === 'active') return 'Your round is open. Go on';
    const score = undergrad?.practice?.[type]?.score;
    return score ? `Last score: ${score}` : length;
  };
  return (
    <>
      {planned ? (
        <section className="pj-ug-next" data-colour="peach">
          <span>Your test plan</span>
          {plan.targetScore && <h2>{`Target: ${plan.targetScore}`}</h2>}
          {plan.nextStep && <p dir="auto">{plan.nextStep}</p>}
          {plan.testDates?.length > 0 && <ul className="pj-ug-chips">{plan.testDates.map(date => <li key={textOf(date) || date}>{dueText(textOf(date) || date) || textOf(date)}</li>)}</ul>}
          <div className="pj-row"><button type="button" className="pj-btn" onClick={() => tell('About my tests: ')}>Change it</button></div>
        </section>
      ) : (
        <section className="pj-empty" data-colour="peach">
          <h2>{early ? 'No rush with tests' : 'Do you need the SAT or ACT?'}</h2>
          <p>{early ? 'Most students start in grade 11. A practice round shows you what it is like.' : 'It depends on your schools. Ask, or try a short practice round.'}</p>
          {!early && <button type="button" className="pj-btn pj-primary" disabled={busy} onClick={() => ask('Which tests do I need for my schools?')}>Which tests do I need?</button>}
        </section>
      )}
      <section>
        <h2 className="pj-ug-title">Practice round</h2>
        <div className="pj-ug-two pj-ug-tests" ref={tiles}>
          <button type="button" data-colour="lilac" onClick={() => setTest('sat')}><b>SAT</b><span>{about('sat', '20 questions, 28 minutes')}</span></button>
          <button type="button" data-colour="sky" onClick={() => setTest('act')}><b>ACT</b><span>{about('act', '20 questions, 20 minutes')}</span></button>
        </div>
      </section>
      {tasks.length > 0 && <section className="pj-ug-group" data-colour="pink"><h2>To do</h2>{tasks.map(task => <TaskRow key={task.id} task={task} now={now} onToggle={toggle} />)}</section>}
    </>
  );
}

function Schools({ programs, chosenSchools, setChosenSchools, profile, essays, busy, planner, savePlanner, reminders, setReminders, showToast, ask, early }) {
  const openEssays = useContext(EssaySheetContext);
  const [picks, setPicks] = useState([]);
  const list = normalizeProgramList(programs) || [];
  if (!list.length) {
    return (
      <section className="pj-empty" data-colour="lime">
        <h2>{early ? 'See where you could go' : 'Let’s find your schools'}</h2>
        <p>{early ? 'A few ideas to explore. Nothing to decide yet.' : 'A list matched to you, from ambitious to likely.'}</p>
        <button type="button" className="pj-btn pj-primary" disabled={busy} onClick={() => ask(UNDERGRAD_LIST_REQUEST)}>Show schools</button>
      </section>
    );
  }
  return (
    <SchoolListCard programs={list} chosenSchools={chosenSchools} profile={profile} essays={essays} busy={busy}
      picks={picks} onPicks={setPicks} onPick={name => setPicks(items => (items.includes(name) ? items.filter(item => item !== name) : [...items, name]))}
      planner={planner} savePlanner={savePlanner} reminders={reminders} setReminders={setReminders}
      onSave={(names) => { setChosenSchools(names); showToast('Schools saved.'); }} onChange={setChosenSchools}
      onAsk={text => ask(text === 'Recommend my portfolio' ? UNDERGRAD_LIST_REQUEST : text)} onEssays={early ? undefined : openEssays} />
  );
}

const SENT = { not_started: 'Not started', in_progress: 'In progress', submitted: 'Sent' };
function Interviews({ chosenSchools, interviews, ask, busy }) {
  if (!chosenSchools?.length) return null;
  return (
    <section className="pj-ug-group pj-ug-talk" data-colour="lilac">
      <h2>Practice interview</h2>
      {chosenSchools.map((school) => {
        const result = interviews?.[school];
        return (
          <div className="pj-row-card" key={school}>
            <span><b translate="no">{school}</b><small>{result?.rating != null ? `Score ${result.rating} of 10` : '10 minutes, in the chat'}</small></span>
            <button type="button" className="pj-btn" disabled={busy} onClick={() => ask(`I'd like to do my mock interview for ${school}.`)}>{result ? 'Again' : 'Start'}</button>
          </div>
        );
      })}
    </section>
  );
}

function Applications({ undergrad, onSchools }) {
  const applications = undergrad?.applications || [];
  if (!applications.length) {
    return (
      <section className="pj-empty" data-colour="peach">
        <h2>Nothing to send yet</h2>
        <p>Save your schools first. What each one needs will be here.</p>
        <button type="button" className="pj-btn pj-primary" onClick={onSchools}>My schools</button>
      </section>
    );
  }
  return applications.map((app, index) => (
    <section key={app.id || app.schoolName} className="pj-ug-group" data-colour={['pink', 'sky', 'lime', 'peach', 'lilac'][index % 5]}>
      <h2><span translate="no">{app.schoolName}</span><small className="pj-pill">{SENT[app.submissionStatus] || SENT.not_started}</small></h2>
      {(app.deadlines || []).map(item => <div className="pj-row-card" key={`${item.label}${item.date}`}><span><b>{item.label}</b><small>{dueText(item.date) || item.date}</small></span></div>)}
      {(app.checklist || []).map(item => <div className="pj-row-card" key={item.label} data-done={item.status === 'done' || undefined}><i aria-hidden="true">{item.status === 'done' && <OkIcon />}</i><span><b>{item.label}</b></span></div>)}
      {(app.recommendations || []).map(item => <div className="pj-row-card" key={item.name} data-done={/received|done|submitted/.test(item.status) || undefined}><i aria-hidden="true">{/received|done|submitted/.test(item.status) && <OkIcon />}</i><span><b translate="no">{item.name}</b><small>Recommender</small></span></div>)}
    </section>
  ));
}

function Essays() {
  const open = useContext(EssaySheetContext);
  return (
    <section className="pj-empty" data-colour="sky">
      <h2>Your essays</h2>
      <p>Write, get notes and fix them, beside the chat.</p>
      <button type="button" className="pj-btn pj-primary" onClick={() => open()}>Open essays</button>
    </section>
  );
}

export const UNDERGRAD_TABS = [...PLAN, 'universities', 'universityList', 'analysis', 'workspace', 'applications', 'scholarships', 'essays'];

export default function UndergradScreens(props) {
  const { candTab, setCandTab, setInput, send, profile } = props;
  const grade = undergradGradeNumber(profile);
  const early = grade !== null && grade <= 10;
  const { setTaskDone } = stepActions(props);
  const top = useRef(null);
  const toggle = (task) => {
    setTaskDone('engine', task.id, task.status !== 'done');
    // A ticked task moves to another group; the keyboard stays on the page.
    setTimeout(() => { if (document.activeElement === document.body) top.current?.focus({ preventScroll: true }); }, 60);
  };
  // The answer comes in the chat, so that is where they go.
  const ask = (text) => { setCandTab('studentProfile'); send(text); };
  const tell = (text) => {
    setCandTab('studentProfile');
    setInput(text);
    setTimeout(() => { const field = document.getElementById('pp-input'); field?.focus(); field?.setSelectionRange(text.length, text.length); }, 80);
  };
  const shared = { ...props, early, toggle, ask, tell };
  // Each page starts at its top.
  useEffect(() => {
    for (let box = top.current; box; box = box.parentElement) if (box.scrollTop) box.scrollTop = 0;
  }, [candTab]);
  if (candTab === 'essays') return <div className="pj-page"><Essays /></div>;
  const planning = PLAN.includes(candTab);
  const tab = ['calendar', 'dashboard'].includes(candTab) ? 'ugRoadmap' : planning || ['applications', 'scholarships'].includes(candTab) ? candTab : 'universities';
  return (
    <div className="pj-page pj-ug" ref={top} tabIndex={-1}>
      <Tabs active={tab} onOpen={setCandTab} items={planning
        ? [['ugRoadmap', 'Plan'], ['activities', 'Activities'], ['testing', 'Tests']]
        : [['universities', 'Schools'], ...(early ? [] : [['applications', 'Applications']]), ['scholarships', 'Scholarships']]} />
      {tab === 'ugRoadmap' && <Plan {...shared} />}
      {tab === 'activities' && <Activities {...shared} />}
      {tab === 'testing' && <Tests {...shared} />}
      {tab === 'universities' && <Schools {...shared} />}
      {tab === 'applications' && <><Applications {...shared} onSchools={() => setCandTab('universities')} /><Interviews {...shared} /></>}
      {tab === 'scholarships' && <Scholarships {...props} />}
    </div>
  );
}
