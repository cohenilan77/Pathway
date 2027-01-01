// The school list inside the chat: a short list by level, what each fit rests
// on, one save button, and afterwards the chosen schools with their dates.
import React, { Fragment, useMemo, useState } from 'react';
import { APPROXIMATE_SOURCE, firmerWith, schoolRows, sharedReasons, shortNames, firstRows, startingRows, visibleSchools, workOnLine } from '../../../lib/platform-view.js';
import { excludedFrom, listMissesPlaces, placeOf, placesWithout, statedPlaces } from '../../../lib/exclusions.js';
import { listForPlaces, placesKey, placesLabel } from '../../../lib/school-places.js';
import { MIN_GENERATED_PROGRAMS } from '../../../lib/program-validation.js';
import { isSent, dateChange, dateReminder, followChoice, reminderForDate, schoolDates } from '../../../lib/planner.js';
import { removeReminder } from '../../../lib/reminders.js';
import { Due } from '../platform/SchoolsScreen.jsx';
import { OkIcon } from '../platform/icons.jsx';
import { undergradGradeNumber } from '../../../lib/undergrad-profile.js';
import { SCHOOL_COLOURS } from '../../../lib/school-progress.js';
import { LEVEL_CAVEAT } from '../../../lib/level.js';
import { CATALOG_TAG } from '../../../lib/study-limits.js';

// The internal match figure stays for ordering. This switch shows it again.
const SHOW_FIT = import.meta.env?.VITE_SHOW_FIT === 'true';

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Why({ row, early }) {
  const source = row.admitRate != null && row.admitRateSource;
  return (
    <div className="pj-why-body">
      {row.helps.length > 0 && <p><b>Helps</b>{row.helps.join('. ')}</p>}
      {row.holds.length > 0 && <p><b>To work on</b>{row.holds.join('. ')}</p>}
      {row.facts.length > 0 && <ul className="pj-facts">{row.facts.map(text => <li key={text}>{text}</li>)}</ul>}
      {row.costLine && <p>{row.costLine}</p>}
      {row.costLine && !early && row.reason && <p>{row.reason}</p>}
      {row.costLine && !early && row.admitRate >= 15 && <p>{`Admits about ${row.admitRate}%`}</p>}
      {row.page && <p className="pj-source"><a href={row.page} target="_blank" rel="noreferrer">See the source</a></p>}
      {row.entryPage && <p className="pj-source"><a href={row.entryPage} target="_blank" rel="noreferrer">See the class figures</a></p>}
      {row.explanation && <p dir="auto">{row.explanation}</p>}
      {row.money && <p dir="auto"><b>Money</b>{row.money}</p>}
      {source && <p className="pj-source">{source === APPROXIMATE_SOURCE ? source : `Admit rate from ${typeof source === 'string' ? source : source.name || 'the school'}`}</p>}
      {row.unverified && <p className="pj-source">Official figures for this program are not verified yet.</p>}
    </div>
  );
}

export default function SchoolListCard({ programs, chosenSchools, profile, essays, picks, onPick, onPicks, onSave, onChange, onAsk, busy, planner, savePlanner, reminders, setReminders, onEssays, essaysLocked }) {
  const firmer = firmerWith(profile?.listProvisional || []);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(null);
  const [showOutside, setShowOutside] = useState(false);
  const confirmed = !!chosenSchools?.length;
  // Years before applying these are ideas: no levels, figures or due dates.
  const early = profile?.category === 'Undergraduate' && undergradGradeNumber(profile) !== null && undergradGradeNumber(profile) <= 10;
  const visible = useMemo(() => visibleSchools({ programs, chosen: chosenSchools, profile }), [programs, chosenSchools, profile]);
  const places = statedPlaces(profile);
  const where = places.length ? placesLabel(places) : '';
  const located = useMemo(() => new Map(visible.programs.map(program => [program.name, places.length ? placeOf(program, places) : 'inside'])), [visible, places.join()]);
  // What most schools still need is said once. What helps stays with each school.
  const { rows, holds } = useMemo(() => {
    const all = schoolRows({ programs: visible.programs, chosen: visible.chosen, essays, dates: schoolDates(planner), profile });
    const read = sharedReasons(all);
    return { rows: read.rows.map((item, i) => ({ ...item, helps: all[i].helps })), holds: read.holds };
  }, [visible, essays, planner, profile]);
  const short = shortNames(rows.map(row => row.name));
  const at = row => located.get(row.name) || 'unknown';

  const mine = rows.filter(row => row.chosen);
  const listed = rows.filter(row => at(row) === 'inside');
  const elsewhere = rows.filter(row => at(row) !== 'inside');
  const missed = listMissesPlaces(visible.programs, profile);
  // The list for school students is fixed, so searching it again finds nothing new.
  const fixed = profile?.category === 'Undergraduate';
  const without = missed ? [] : placesWithout(visible.programs, profile);
  const fromData = visible.programs.some(program => program.sourceTag === CATALOG_TAG);
  const unsorted = (!fromData && visible.programs.length > 0 && [profile?.studyBudget && 'cost', profile?.programYears && 'length'].filter(Boolean).join(' or ')) || '';
  // The server runs the search again once per list, so a used one is not offered.
  const searched = places.length > 0 && profile?.placesSearched === placesKey(programs, places);
  const choosing = !confirmed || !!editing;
  const selected = editing || picks;
  const toggle = name => {
    if (!editing) { onPick(name); return; }
    setEditing(items => (items.includes(name) ? items.filter(item => item !== name) : [...items, name]));
  };

  const follow = next => setReminders(items => followChoice(items, planner, chosenSchools, next));
  const save = () => {
    follow(selected);
    if (editing) { onChange(selected); setEditing(null); }
    else { onSave(selected); onPicks([]); }
  };
  const saveDate = async (name, value, previous) => {
    if (!isSent(planner, name)) setReminders(items => reminderForDate(items, name, value || null, previous));
    await savePlanner(dateChange(name, value));
  };

  const row = item => {
    const expanded = open === item.name;
    const on = selected.includes(item.name);
    const kept = visible.kept[item.name];
    const flag = kept === 'ruled-out' ? 'In a country you ruled out'
      : kept === 'not-listed' ? 'Not on your current list'
        : at(item) === 'outside' ? `Outside ${where}`
          : at(item) === 'unknown' ? 'Location not confirmed' : '';
    const level = item.reason && (choosing || !item.tierLabel ? item.reason : `${item.tierLabel} · ${item.reason}`);
    const rate = item.admitRate == null ? 'Admit rate not confirmed' : item.admitRate >= 15 && `Admits about ${item.admitRate}%`;
    const price = item.costLine && choosing && (/not known/.test(item.costLine) ? 'Cost not known yet' : item.costLine.split(/ for the whole| with housing|\. /)[0]);
    const reason1 = choosing && item.facts.find(text => !/^(?:Above your|Tuition alone|Length not|Starts in)/.test(text));
    const meta = item.costLine && choosing ? [item.place, reason1, price, item.overBudget && 'Only works with aid', !early && item.tier && item.tierLabel].filter(Boolean) : early ? [reason1].filter(Boolean) : [reason1, SHOW_FIT && item.fit != null && `Fit ${item.fit}`, level, item.reason && !item.costLine && rate,
      !choosing && item.draftWords > 0 && `Essay ${count(item.draftWords, 'word')}`].filter(Boolean);
    return (
      <li key={item.name} data-on={(choosing && on) || undefined} data-colour={choosing && on ? SCHOOL_COLOURS[selected.indexOf(item.name) % SCHOOL_COLOURS.length] : undefined}>
        <div className="pj-school">
          <button type="button" className="pj-school-name" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : item.name)}>
            <svg className="pp-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            <span>
              <b dir="auto">{short[item.name]}</b>
              {(meta.length > 0 || flag) && <small>{meta.map(text => <i key={text}>{text}</i>)}{flag && <em>{flag}</em>}</small>}
            </span>
          </button>
          {choosing
            ? <button type="button" className="pj-add" aria-pressed={on} disabled={busy} aria-label={`${on ? 'Added' : 'Add'} ${item.name}`} onClick={() => toggle(item.name)}>{on ? <><OkIcon />Added</> : 'Add'}</button>
            : !early && (
              <div className="pj-date">
                <Due row={item} name={short[item.name]} reminder={dateReminder(reminders, item.name)} onSave={saveDate} onRemoveReminder={id => setReminders(items => removeReminder(items, id))} />
              </div>
            )}
        </div>
        {expanded && <Why row={item} early={early} />}
      </li>
    );
  };

  // Levels in the order their best school comes, each with its rows.
  const levels = shown => (early || fromData ? [''] : [...new Set(shown.map(item => item.tierLabel || ''))]).map(label => (
    <div key={label || 'none'} className="pj-level">
      {label && <h3>{label}</h3>}
      <ul>{shown.filter(item => early || fromData || (item.tierLabel || '') === label).map(row)}</ul>
    </div>
  ));

  const short6 = fromData ? firstRows(listed, (item, place) => placeOf({ name: item.name, location: item.place }, [place]) === 'inside', places) : startingRows(listed);
  const hiddenPicks = listed.filter(item => selected.includes(item.name) && !short6.includes(item));
  const shown = all ? listed : listed.filter(item => short6.includes(item) || hiddenPicks.includes(item));
  const tooFew = !fromData && visible.programs.length > 0 && visible.programs.length < MIN_GENERATED_PROGRAMS;

  return (
    <section className="pj-schools pj-list" data-editing={!!editing || undefined} aria-label={choosing ? (early ? 'Schools to explore' : 'Schools to start with') : 'Your schools'}>
      <h2>{choosing ? (early ? 'Schools to explore' : 'Schools to start with') : 'Your schools'}</h2>
      {profile?.listOutdated && (
        <p className="pj-flag" role="status">This list was made before you changed what you want. <button type="button" className="pj-link" disabled={busy} onClick={() => onAsk('Regenerate my school list')}>Build a new list</button></p>
      )}
      {firmer.length > 0 && <p className="pj-flag"><span>A first list. Add this to make it better:</span>{firmer.map((item, index) => <Fragment key={item}>{index ? ', ' : ' '}<span>{item}</span></Fragment>)}</p>}
      {choosing && visible.hidden > 0 && <p className="pj-flag">{`${count(visible.hidden, 'school')} in a country you ruled out ${visible.hidden === 1 ? 'is' : 'are'} not shown.`}</p>}
      {choosing && missed && <p className="pj-flag" role="status">{`None of the suggested schools is in ${where}.${searched ? ' I searched again and found none.' : ''}`}</p>}
      {choosing && without.length > 0 && <p className="pj-flag">{`No schools in ${placesLabel(without)} on this list yet.`}</p>}
      {choosing && !early && unsorted && <p className="pj-flag">{`Not checked by ${unsorted} yet. Look at each school’s own page.`}</p>}
      {choosing && !missed && elsewhere.length > 0 && (
        <p className="pj-flag">
          {`${count(elsewhere.length, 'suggested school')} ${elsewhere.length === 1 ? 'is' : 'are'} not in ${where}, so ${elsewhere.length === 1 ? 'it is' : 'they are'} left off.`}
          {' '}<button type="button" className="pj-link" aria-expanded={showOutside} onClick={() => setShowOutside(value => !value)}>{showOutside ? 'Hide them' : 'Show them'}</button>
        </p>
      )}
      {choosing && tooFew && !missed && (
        <p className="pj-flag">{`Only ${count(visible.programs.length, 'school')} came through.`} <button type="button" className="pj-link" disabled={busy} onClick={() => onAsk('Recommend my portfolio')}>Get the rest</button></p>
      )}
      {choosing && (!missed || showOutside) && holds.length > 0 && (
        <div className="pj-common"><p><b>Still to work on for most:</b> {workOnLine(holds)}</p></div>
      )}

      {choosing && fromData && !early && <p className="pj-caveat">Best matches first. Tap a school for more.</p>}
      {choosing ? levels(shown) : <ul>{mine.map(row)}</ul>}
      {choosing && listed.length > short6.length && (
        <button type="button" className="pj-link" aria-expanded={all} onClick={() => setAll(value => !value)}>{all ? 'Show fewer' : `See all ${listed.length}`}</button>
      )}
      {choosing && showOutside && elsewhere.length > 0 && (
        <div className="pj-level"><h3>{`Not in ${where}`}</h3><ul>{elsewhere.map(row)}</ul></div>
      )}

      {choosing ? (
        <>
          {missed && (
            <div className="pj-row">
              {!fixed && !profile?.listOutdated && !searched && <button type="button" className={`pj-btn${selected.length ? '' : ' pj-primary'}`} disabled={busy} onClick={() => onAsk(listForPlaces(places))}>{`Search for schools in ${where}`}</button>}
              <button type="button" className={searched && !showOutside && !selected.length ? 'pj-btn pj-primary' : 'pj-link'} aria-expanded={showOutside} onClick={() => setShowOutside(value => !value)}>{showOutside ? 'Hide the others' : 'Show the others'}</button>
            </div>
          )}
          {(listed.length > 0 || showOutside || selected.length > 0) && <p className="pj-caveat">{early ? 'Save the ones you like. You can change them any time.' : rows.some(item => item.tier) ? `Pick 3 to 5. ${LEVEL_CAVEAT}` : 'Pick 3 to 5.'}</p>}
          {(selected.length > 0 || editing) && (
            <div className="pj-row pj-act">
              <button type="button" className="pj-btn pj-primary" disabled={busy || !selected.length} onClick={save}>{selected.length ? `Save ${count(selected.length, 'school')}` : 'Add at least one school'}</button>
              {editing && <button type="button" className="pj-link" onClick={() => setEditing(null)}>Cancel</button>}
            </div>
          )}
        </>
      ) : (
        <>
          {!early && <p className="pj-caveat">Add your due dates. We’ll remind you a week before.</p>}
          <div className="pj-row">
            <button type="button" className="pj-link" data-change onClick={() => setEditing([...chosenSchools])}>Change</button>
            {onEssays && !early && <button type="button" className="pj-link" onClick={() => onEssays()}>{essaysLocked ? 'See example essay feedback' : 'Write an essay'}</button>}
          </div>
        </>
      )}
    </section>
  );
}
