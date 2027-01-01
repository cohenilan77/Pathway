// The school student's pages: the plan with activities and tests beside it, and
// the schools with applications and scholarships. All of it is saved data.
import React, { useContext, useEffect, useRef, useState } from 'react';
import { journeyStages } from '../../../lib/undergrad/candidate-view.js';
import { plainPoint } from '../../../lib/undergrad/plain-points.js';
import { undergradGradeNumber } from '../../../lib/undergrad-profile.js';
import { levelSummary } from '../../../lib/undergrad/level.js';
import { peopleChange, schoolProgress, sentChange } from '../../../lib/school-progress.js';
import { reminderForDate } from '../../../lib/planner.js';
import { formatDue } from '../../../lib/platform-view.js';
import { UNDERGRAD_LIST_REQUEST, openUndergradTasks } from '../../../lib/next-step.js';
import { normalizeProgramList } from '../../../lib/program-normalizer.js';
import { stepActions } from '../../lib/stepActions.js';
import { OkIcon } from '../platform/icons.jsx';
import { EssaySheetContext, JourneyContext } from './shellContext.js';
import PracticeTest, { keptRound } from './PracticeTest.jsx';
import SchoolListCard from './SchoolListCard.jsx';
import Scholarships from '../candidate/Scholarships.jsx';
import SchoolReply from './SchoolReply.jsx';
import { replyChange, replyShown } from '../../../lib/school-reply.js';
import { intoView } from '../../lib/intoView.js';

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
      <span><b dir="auto">{(task.header?.endsWith('…') && task.title) || task.header || task.title}</b>{(note || late) && <small>{late && <em className="pj-late">Late</em>}{note && <span>{note}</span>}</small>}</span>
    </button>
  );
}

function Level({ profile, chosenSchools, programs }) {
  const level = levelSummary({ profile, chosenSchools, programs });
  return (
    <section className="pj-ug-next" data-colour="sky">
      <h2>Where you stand</h2>
      <p>{level.now}</p>
      {level.schools.map(item => <p key={item.school}>{item.text}</p>)}
      {level.gaps.length > 0 && <><h3>Biggest gaps</h3><ul>{level.gaps.map(gap => <li key={gap}>{gap}</li>)}</ul></>}
      <p>{level.when}</p>
      <p>{level.caveat}</p>
    </section>
  );
}

// Schools with an essay saved or reviewed.
const writtenSchools = ({ essays, essayReviews, essayText, essaySchool }) => new Set([
  ...Object.entries(essays || {}).filter(([, essay]) => String(essay?.text || '').trim()).map(([school]) => school),
  ...Object.keys(essayReviews || {}),
  ...(String(essayText || '').trim() ? [essaySchool || ''] : []),
]).size;

function Plan(props) {
  const { undergrad, scores, profile, programs, chosenSchools, documents, regenerateRoadmap, busy, now = Date.now(), toggle, ask, early } = props;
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
  const rows = (chosenSchools || []).map(school => schoolProgress(school, props, now));
  const applied = rows.length ? rows.reduce((sum, row) => sum + row.share, 0) / rows.length : null;
  const stages = journeyStages({ undergrad, scores, profile, documents, applied, written: writtenSchools(props), programs: (programs || []).map(item => ({ ...item, chosen: (chosenSchools || []).includes(item.name) })) })
    .filter(stage => !early || !['essays', 'applications'].includes(stage.key));
  const grade = undergradGradeNumber(profile);
  const next = goal?.action;

  return (
    <>
      {grade >= 10 && <Level profile={profile} chosenSchools={chosenSchools} programs={programs} />}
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
  const list = normalizeProgramList(programs, { profile }) || [];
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

function Interviews({ chosenSchools, interviews, ask, busy }) {
  if (!chosenSchools?.length) return null;
  return (
    <section className="pj-ug-group pj-ug-talk" data-colour="lilac">
      <h2>Practice interview</h2>
      {chosenSchools.map((school) => {
        const result = interviews?.[school];
        return (
          <div className="pj-row-card" key={school}>
            <span><b translate="no">{school}</b><small>{result?.rating != null ? `Score ${result.rating} of 10` : '10 minutes, with your advisor'}</small></span>
            <button type="button" className="pj-btn" disabled={busy} onClick={() => ask(`I'd like to do my mock interview for ${school}.`)}>{result ? 'Again' : 'Start'}</button>
          </div>
        );
      })}
    </section>
  );
}

const day = value => String(formatDue(value) || '').replace(/ \d{4}$/, '');

// One card per chosen school, from the same record as the school's own panel.
function Applications(props) {
  const { chosenSchools, planner, savePlanner, setReminders, showToast, onSchools, onTests, now = Date.now() } = props;
  const openEssays = useContext(EssaySheetContext);
  const [asking, setAsking] = useState(null);
  if (!chosenSchools?.length) {
    return (
      <section className="pj-empty" data-colour="peach">
        <h2>Nothing to send yet</h2>
        <p>Save your schools first. What each one needs will be here.</p>
        <button type="button" className="pj-btn pj-primary" onClick={onSchools}>My schools</button>
      </section>
    );
  }
  const tick = async (change) => {
    try { await savePlanner(change); } catch (problem) { showToast(problem.message || 'Not saved. Try again.'); }
  };
  // Once it is in, there is nothing left to remind about.
  const send = (row) => {
    if (row.date) setReminders?.(items => (row.sent ? reminderForDate(items, row.school, row.date, null) : reminderForDate(items, row.school, null, row.date)));
    return tick(sentChange(row.school, !row.sent));
  };
  return chosenSchools.map((school, index) => {
    const row = schoolProgress(school, props, now);
    const unwritten = row.parts.find(part => part.id === 'essay').note === 'Not started';
    const lines = {
      test: { title: 'Tests', note: part => (part.done ? part.note : 'SAT, ACT or English, if this school asks'), run: onTests },
      essay: { title: 'Essay', note: part => part.note, run: () => openEssays(school) },
      people: { title: 'Recommenders', note: part => (part.done ? 'Everyone said yes' : 'Tap when everyone has said yes'), run: part => tick(peopleChange(school, !part.done)), tick: true },
      sent: { title: 'Send it', note: part => (part.done ? (day(part.date) ? `Sent on ${day(part.date)}` : 'Sent') : 'Tap when your application is in'), run: () => (!row.sent && unwritten ? setAsking(school) : send(row)), tick: true },
    };
    return (
      <section key={school} className="pj-ug-group" data-colour={['pink', 'sky', 'lime', 'peach', 'lilac'][index % 5]}>
        <h2><span translate="no">{school}</span><small className="pj-pill">{row.sent ? replyShown(row.reply) || 'Sent' : row.share > 0 ? 'In progress' : 'Not started'}</small></h2>
        {row.date && <div className="pj-row-card"><span><b>Due date</b><small>{dueText(row.date)}</small></span></div>}
        {row.parts.map(part => (
          <button type="button" key={part.id} className="pj-row-card" data-done={part.done || undefined} aria-pressed={lines[part.id].tick ? part.done : undefined} onClick={() => lines[part.id].run(part)}>
            <i aria-hidden="true">{part.done && <OkIcon />}</i>
            <span><b>{lines[part.id].title}</b><small>{lines[part.id].note(part)}</small></span>
          </button>
        ))}
        {row.sent && <SchoolReply reply={row.reply} onSave={id => tick(replyChange(planner, school, id))} />}
        {asking === school && !row.sent && (
          <div className="pj-row" ref={intoView} role="alert">
            <p>Your essay is not written yet. Mark it as sent anyway?</p>
            <button type="button" className="pj-btn" onClick={() => { setAsking(null); send(row); }}>Mark as sent</button>
            <button type="button" className="pj-link" onClick={() => setAsking(null)}>Cancel</button>
          </div>
        )}
      </section>
    );
  });
}

function Essays() {
  const open = useContext(EssaySheetContext);
  return (
    <section className="pj-empty" data-colour="sky">
      <h2>Your essays</h2>
      <p>Write, get notes and fix them, next to your advisor.</p>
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
  // Grades 9 and 10 have no essays or applications.
  if (candTab === 'essays' && !early) return <div className="pj-page"><Essays /></div>;
  const planning = PLAN.includes(candTab);
  const tab = ['calendar', 'dashboard'].includes(candTab) ? 'ugRoadmap' : planning || candTab === 'scholarships' || (candTab === 'applications' && !early) ? candTab : 'universities';
  return (
    <div className="pj-page pj-ug" ref={top} tabIndex={-1}>
      <Tabs active={tab} onOpen={setCandTab} items={planning
        ? [['ugRoadmap', 'Plan'], ['activities', 'Activities'], ['testing', 'Tests']]
        : [['universities', 'Schools'], ...(early ? [] : [['applications', 'Applications']]), ['scholarships', 'Scholarships']]} />
      {tab === 'ugRoadmap' && <Plan {...shared} />}
      {tab === 'activities' && <Activities {...shared} />}
      {tab === 'testing' && <Tests {...shared} />}
      {tab === 'universities' && <Schools {...shared} />}
      {tab === 'applications' && !early && <><Applications {...shared} onSchools={() => setCandTab('universities')} onTests={() => setCandTab('testing')} /><Interviews {...shared} /></>}
      {tab === 'scholarships' && <Scholarships {...props} />}
    </div>
  );
}
