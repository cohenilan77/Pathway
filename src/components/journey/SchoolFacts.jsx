// What this school asks for, from its own pages, each with its link and the day
// it was checked. A date is only used when the student says so.
import React from 'react';
import { factsKey } from '../../../lib/career-path.js';
import { formatDue } from '../../../lib/platform-view.js';
import { AssistWait } from './AssistWait.jsx';
import { Out } from './CareerCards.jsx';

const today = () => new Date().toISOString().slice(0, 10);
const Page = ({ url }) => <Out className="pj-link" href={url}>Official page</Out>;

export default function SchoolFacts({ school, assist, planner, date, sent, locked, onUseDate, onUseQuestion, onPlans }) {
  const facts = planner?.[factsKey(school)];
  const mine = assist.work?.action === 'facts' && assist.work.body?.school === school ? assist.work : null;
  const get = () => assist.run('facts', { school });
  const wait = mine && <AssistWait work={mine} onRetry={get} onStop={assist.stop} onClose={assist.clear} onPlans={onPlans} />;
  if (wait && !facts) return wait;
  if (!facts) return <button type="button" className="pj-btn" disabled={assist.work?.status === 'running'} onClick={get}>Get this school’s facts</button>;
  const none = <p className="pj-quiet-text">Not found. Check the school’s page.</p>;
  const old = facts.checkedAt && Date.now() - facts.checkedAt > 30 * 86400000;
  return (
    <section className="pj-career pj-facts" aria-label="School facts">
      <h2>What this school asks for</h2>
      <p className="pj-quiet-text">{`Checked ${formatDue(new Date(facts.checkedAt).toISOString().slice(0, 10))}`}</p>
      <ul>
        <li>
          <h3>Deadlines</h3>
          {facts.deadlines.length ? facts.deadlines.map((item) => {
            const past = item.date < today();
            return (
              <div key={`${item.label}${item.date}`} className="pj-fact">
                <p><b dir="auto" translate="no">{item.label}</b> <span>{formatDue(item.date)}</span></p>
                {past ? <small>Last cycle. New dates are not here yet.</small> : !item.sure && <small>The page gives no year. Check it first.</small>}
                <div className="pj-row">
                  {!past && item.sure && !sent && (item.date === date ? <small>This is your date</small> : <button type="button" className="pj-link" onClick={() => onUseDate(item.date)}>Use this date</button>)}
                  <Page url={item.url} />
                </div>
              </div>
            );
          }) : none}
        </li>
        <li>
          <h3>Essay questions</h3>
          {facts.essays.length ? facts.essays.map(item => (
            <div key={item.text} className="pj-fact"><p dir="auto" translate="no">{item.text}</p>{item.words && <small translate="no">{item.words}</small>}
              <div className="pj-row">{!locked && <button type="button" className="pj-link" onClick={() => onUseQuestion(item)}>Write this essay</button>}<Page url={item.url} /></div></div>
          )) : none}
        </li>
        <li><h3>Tests</h3>{facts.tests.length ? facts.tests.map(item => <div key={item.text} className="pj-fact"><p dir="auto" translate="no">{item.text}</p><Page url={item.url} /></div>) : none}</li>
        <li><h3>Fee</h3>{facts.fee.length ? facts.fee.map(item => <div key={item.text} className="pj-fact"><p dir="auto" translate="no">{item.text}</p><Page url={item.url} /></div>) : none}</li>
      </ul>
      {wait}
      {old && !wait && <button type="button" className="pj-link" onClick={get}>Check again</button>}
    </section>
  );
}
