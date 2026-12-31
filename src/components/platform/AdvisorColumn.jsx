/*
 * The advisor as a column beside the work. Presentation only: every answer,
 * reminder and choice goes through the handlers in AdvisorConversational.
 */
import { shownFromAdvisor, shownFromStudent } from '../../../lib/shown-text.js';
import React, { useEffect, useRef, useState } from 'react';
import { renderFormattedText } from '../../lib/formatText.jsx';
import { numberQuestion, parseOptions, splitQuestion } from '../../../lib/advisor-turn.js';
import { findReminder, formatReminderTime, addReminder, reminderChoices } from '../../../lib/reminders.js';
import { SendIcon, ClipIcon, OkIcon } from './icons.jsx';
import ScreenHint from './ScreenHint.jsx';
import { PLAN_UPGRADE_MESSAGE } from '../../../lib/plan-catalog.js';
import { PROGRAM_GENERATION_FAILURE_REPLY } from '../../../lib/program-validation.js';
import { isCvQuestion, workField } from '../../../lib/first-visit.js';
import { LABELS, onlyFiller, replyIdeas, shortLabel, withoutEmoji } from '../../../lib/reply-ideas.js';
import { UNDERGRAD_LIST_REQUEST } from '../../../lib/next-step.js';
import { spokenLanguage } from '../../i18n/chat-language.js';
import WorkCard from '../journey/WorkCard.jsx';
import UploadCard from '../journey/UploadCard.jsx';
import { TOP, listPlace, placeCard, resultPlace } from '../../../lib/chat-places.js';

// Sent and matched as they are; shown in plainer words.
const CONFIRMED = 'I confirm these target schools: ';
// The layouts before the menu and chat one keep their own button words.
const PLAIN = ['Recommend my portfolio', 'This feels true. I confirm this story.', 'Start my Narrative Strategy review using my existing evidence.'];
const plain = text => (String(text).startsWith(CONFIRMED)
  ? `My schools: ${text.slice(CONFIRMED.length).replace(/\.$/, '').split(' | ').join(', ')}.`
  : PLAIN.includes(text) ? LABELS[text] : text);

export default function AdvisorColumn({ view, on, parts, bodyRef, inputRef }) {
  const { NumberAnswer, ToolStatusLine, programList, schoolCard, openingLine, isAction, isUnsure } = parts;
  // The improved journey adds a file button, work states and one next action.
  const journey = view.journey;
  const work = journey?.work;
  const planText = journey?.planText || PLAN_UPGRADE_MESSAGE;
  const listRequest = journey && view.isUndergrad ? UNDERGRAD_LIST_REQUEST : 'Recommend my portfolio';
  const fileRef = useRef(null);
  const chooseFile = () => fileRef.current?.click();
  useEffect(() => {
    const body = bodyRef.current;
    if (body && (work || journey?.assistStatus)) body.scrollTop = body.scrollHeight;
  }, [work?.status, work?.kind, journey?.assistKey]);
  // The box grows with what is typed, up to about five lines.
  useEffect(() => {
    const field = inputRef.current;
    if (!journey || !field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, 130)}px`;
  }, [view.input, view.busy]);
  const { visibleChat, lastIndex, busy, activeReminder, now, reminders } = view;

  const last = visibleChat[lastIndex];
  const settled = last?.role === 'ai' && view.savedAnswers?.(last.text);
  // An intake question still waiting for its answer comes before anything else.
  const waiting = !settled && view.waiting;
  // The payment card stands in for the plan message and its buttons.
  const hint = view.hint?.force || (!busy && !activeReminder && !waiting && !view.failedTurn) ? view.hint : null;

  // The school card has said it, so the thread does not say it again.
  const listShown = journey && view.hasPrograms;
  const tidy = text => (journey ? withoutEmoji(text) : text);
  const once = text => tidy(listShown ? shownFromAdvisor(String(text).replace(/\s*Do you want me to recommend[^?]*\?/, '')) : text);

  const question = (message, parsedMessage) => {
    // A list that did not arrive is said in the list's own words.
    if (journey && message.text.includes(PROGRAM_GENERATION_FAILURE_REPLY)) {
      return (
        <section className="pj-work" data-tone="problem" aria-label="School list">
          {view.hasPrograms
            ? <p className="pj-work-title"><b>I couldn’t build a new school list. Your earlier list is unchanged.</b></p>
            : (
              <>
                <p className="pj-work-title"><b>I couldn’t build your school list. Your profile is saved.</b></p>
                <div className="pj-row"><button type="button" className="pj-btn pj-primary" disabled={busy} onClick={() => on.send(listRequest)}>Try again</button></div>
              </>
            )}
        </section>
      );
    }
    if (journey && isCvQuestion(message.text)) {
      return (
        <>
          <p className="pp-ask">{splitQuestion(parsedMessage?.mainText || message.text).lead || 'Send me your CV and I’ll show you where you stand.'}</p>
          {!work && !busy && <UploadCard onChoose={chooseFile} onFile={journey.attach} onNoCv={() => on.option('I don’t have a CV')} />}
        </>
      );
    }
    const done = view.savedAnswers?.(message.text);
    const paywall = !!view.payment && message.text.includes(planText);
    if (paywall) {
      const said = once(message.text.replace(planText, '')).trim();
      return <>{said && <div dir="auto">{renderFormattedText(said)}</div>}{view.payment}</>;
    }
    const parsed = done ? null : parsedMessage;
    // A list just built is on its card, which has the buttons.
    const listSaid = listShown && /^Based on grade [\s\S]*starting list:/.test(message.text);
    const split = splitQuestion(listSaid ? once(parsedMessage?.mainText || message.text) : parsedMessage ? parsedMessage.mainText : message.text);
    const { after } = split;
    const lead = once(split.lead || '');
    const asked = done ? '' : tidy(split.question).trim();
    const failed = view.failedTurn && view.failedTurn.message === message.text;
    const number = parsed ? null : numberQuestion(asked);
    // Answers that fit the question, where the advisor named none of its own.
    const filler = !!journey && onlyFiller(parsed?.options);
    const ideas = journey && asked && !number && !failed && (!parsed || filler) && !/^(?:note|story|essay)-/.test(String(message.sourceMessageId || ''))
      ? replyIdeas(asked, { undergrad: view.isUndergrad }) : [];
    const options = listSaid ? [] : filler || !parsed ? ideas : parsed.options.filter(option => !journey || option !== 'Add track team priority');
    const aboutThem = !!asked && !(journey && String(message.sourceMessageId || '').startsWith('note-')) && !!view.category && !failed && !parsed?.options.some(isAction) && !/^Should I leave out schools in /.test(asked);
    const existing = asked ? findReminder(reminders, 'question', asked) : null;
    return (
      <>
        {view.resumedQuestion && asked && <p>{`Welcome back${view.firstName ? `, ${view.firstName}` : ''}. This is where you stopped.`}</p>}
        {lead && <div dir="auto">{renderFormattedText(lead)}</div>}
        {asked && <p className="pp-ask" dir="auto">{asked}</p>}
        {after && <div dir="auto">{renderFormattedText(after)}</div>}
        {failed && <div className="pp-acts"><button type="button" onClick={on.retry}>Try again</button></div>}
        {options.length > 0 && (
          <div className="pp-acts">
            {options.map(option => <button type="button" key={option} onClick={() => on.option(option)} disabled={busy}><span dir="auto">{journey ? shortLabel(option) : plain(option)}</span></button>)}
          </div>
        )}
        {number && <NumberAnswer key={asked} spec={number} question={asked} onAnswer={on.reply} />}
        {view.reminderStep === 'choose' && (
          <div className="pp-acts" role="group" aria-label="When should I ask you again?">
            {reminderChoices(now, { student: view.isUndergrad }).map(choice => (
              <button type="button" key={choice.label} onClick={() => { on.setReminders(items => addReminder(items, { title: asked, kind: 'question', ref: asked, dueAt: choice.dueAt })); on.setReminderStep(null); }}>{choice.label}</button>
            ))}
          </div>
        )}
        {existing && existing.dueAt > now && <p className="pp-note">{`Reminder set: ${formatReminderTime(existing.dueAt, now)}. You can turn it off in the bell.`}</p>}
        {(aboutThem || (!journey && view.showEndForNow && parsed)) && (
          <div className="pp-quiet-row">
            {aboutThem && !ideas.length && !options.some(isUnsure) && <button type="button" onClick={() => on.send('I’m not sure yet.')}>Not sure yet</button>}
            {aboutThem && !existing && view.reminderStep !== 'choose' && <button type="button" onClick={() => on.setReminderStep('choose')}>Remind me later</button>}
            {!journey && view.showEndForNow && parsed && <button type="button" onClick={on.endChat}>End for now</button>}
          </div>
        )}
      </>
    );
  };

  // What is typed answers the advisor, or goes into the essay when that was asked.
  const answer = () => { if (view.input.trim() && !busy && !journey?.takeAnswer?.(view.input)) on.reply(view.input); };

  // Read aloud as it is shown: the card stands in for the plan message.
  const spoken = text => view.history(view.payment ? String(text || '').replace(planText, '') : text || '');


  const card = view.result && (journey ? view.result : <div className="pp-phone-only">{view.result}</div>);
  const asksSchools = visibleChat.reduce((found, message, index) => (message.role === 'ai' && message.text.includes('Do you want me to recommend') ? index : found), -1);
  // Every card keeps its place with the message that brought it.
  const places = useRef({ result: {}, list: {}, payment: {} });
  const place = (name, key, known) => {
    places.current[name] = placeCard(places.current[name], { key, known, last: lastIndex, ready: !journey?.loading });
    return places.current[name].at;
  };

  // The school card stands where the list was saved, or at the end while choosing.
  const list = journey && view.hasPrograms ? schoolCard() : null;
  const savedAt = list && view.isConfirmed ? visibleChat.reduce((found, message, index) => (message.role === 'user' && message.text.startsWith(CONFIRMED) ? index : found), -1) : -1;

  // A student's saved schools have a page of their own.
  const listShows = !!list && savedAt < 0 && !(view.isUndergrad && view.isConfirmed && !journey?.schoolsHere);
  // The plan card stands in the plan message; without one it has its own place.
  const planLast = last?.role === 'ai' && last.text.includes(planText);
  const resultAt = journey ? place('result', card ? 'result' : '', resultPlace(visibleChat)) : null;
  const listAt = journey ? place('list', listShows ? view.listKey : '', listPlace(visibleChat)) : null;
  const paymentAt = journey ? place('payment', view.payment && !planLast ? `${view.payment.key}-${!!view.payment.props.request}` : '', null) : null;
  // A result that comes with a question stands above it, so the question is last.
  const above = index => card && resultAt === index && index !== asksSchools && index === lastIndex && !!parseOptions(visibleChat[index].text);
  const cardsAt = index => (
    <>
      {card && resultAt === index && !above(index) && index !== asksSchools && <div className="pj-slot">{card}</div>}
      {listShows && listAt === index && list}
      {view.payment && !planLast && paymentAt === index && view.payment}
    </>
  );

  // After every advisor turn there is one thing to do next towards the goal.
  // A card further up has been passed, so its button no longer stands in for it.
  const offered = journey && asksSchools >= 0 && asksSchools === lastIndex && !!view.result;
  const listOpen = listShows && !view.isConfirmed && listAt === lastIndex;
  const payOpen = !!view.payment && (planLast || paymentAt === lastIndex);
  // Only what is on screen counts: a list message is shown shortened.
  const lastShown = last?.role === 'ai' ? (listShown ? shownFromAdvisor(last.text) : last.text) : '';
  const answering = /[?]/.test(lastShown) && (waiting || !!workField(lastShown));
  // A question with answers to tap comes before the next step.
  const lastIdeas = journey && last?.role === 'ai' ? replyIdeas(splitQuestion(lastShown).question, { undergrad: view.isUndergrad }) : [];
  // The story card has its own buttons.
  const storyLast = !!journey && last?.role === 'ai' && !!journey.storyCard(last);
  const next = journey && !storyLast && !busy && !work && !journey.assistStatus && !journey.cardOpen?.(last) && !activeReminder && !view.failedTurn && last?.role === 'ai'
    && !parseOptions(lastShown) && !answering && !lastIdeas.length && !payOpen && !offered && !listOpen
    && !view.showNarrativeCTA && !view.showProgramRecovery ? journey.nextAction : null;

  return (
    <div className="pp-chat">
      <div className="pp-log" {...(journey?.loading ? { inert: '' } : {})} ref={bodyRef} tabIndex={0} role="region" aria-label="Conversation with your AI advisor">
        {!visibleChat.length && !busy && <p>Ask a question, or add your CV to start.</p>}
        {journey && cardsAt(TOP)}
        {visibleChat.map((message, index) => {
          const parsed = message.role === 'ai' ? parseOptions(message.text) : null;
          const latest = index === lastIndex;
          // The card carries this question and its two answers itself, so they are said once.
          const slot = content => <React.Fragment key={index}><div className="pj-slot" data-latest={latest || undefined}>{content}</div>{cardsAt(index)}</React.Fragment>;
          if (journey && index === asksSchools && card) return slot(card);
          const essay = journey && message.sourceMessageId?.startsWith('essay-') ? journey.essayCard(message) : null;
          if (essay) return slot(essay);
          const career = journey?.careerCard?.(message);
          if (career) return slot(<>{latest && <div className="pp-say" data-said={spokenLanguage(message.text)}><p className="pp-ask">{message.text}</p></div>}{career}</>);
          const story = journey && message.role === 'ai' ? journey.storyCard(message) : null;
          if (story) return slot(<div data-said={spokenLanguage(message.text)}>{story}</div>);
          if (index === savedAt) return slot(list);
          const milestone = view.milestones.find(item => item.anchor === index + 1);
          return (
            <React.Fragment key={index}>
              {!journey && index === asksSchools && card}
              {journey && above(index) && <div className="pj-slot">{card}</div>}
              {message.role === 'user'
                ? <div className="pp-you" dir="auto" data-latest={latest || undefined}>{journey ? plain(shownFromStudent(message.text, journey.fileName)) : plain(openingLine(message))}</div>
                : (
                  <div className="pp-say" data-said={spokenLanguage(message.text)} data-latest={latest || undefined}>
                    {latest && !activeReminder
                      ? question(message, parsed)
                      : <div dir="auto">{renderFormattedText(once(view.history(parsed ? parsed.mainText : message.text)))}</div>}
                  </div>
                )}
              {milestone && <p className="pp-mile">{milestone.text}</p>}
              {view.markNotes.filter(note => note.anchor === index + 1).map(note => <p className="pp-say" key={note.id}>{note.text}</p>)}
              {journey && cardsAt(index)}
            </React.Fragment>
          );
        })}
        {activeReminder && (
          <div className="pp-say" data-latest>
            <p className="pp-note pp-late">Reminder, due now</p>
            <p className="pp-ask" dir="auto">{activeReminder.title}</p>
            <div className="pp-acts">
              {activeReminder.kind === 'task'
                ? <button type="button" onClick={() => on.finishReminder(activeReminder)}>Done</button>
                : <button type="button" onClick={() => on.answerReminder(activeReminder)}>Answer now</button>}
              {activeReminder.kind !== 'question' && <button type="button" onClick={() => { on.closeReminder(activeReminder.id); on.send(`Help me with this step: ${activeReminder.title}. Give me one small thing I can do first.`); }}>Help me start</button>}
              <button type="button" onClick={() => on.moveReminder(activeReminder.id)}>Remind me tomorrow</button>
              <button type="button" onClick={() => on.closeReminder(activeReminder.id)}>Back to our chat</button>
            </div>
          </div>
        )}
        {!activeReminder && !hint && view.showNarrativeCTA && (
          <div className="pp-acts"><button type="button" onClick={on.narrative}>{journey ? 'Build your story' : 'Next: build your narrative strategy'}</button></div>
        )}
        {!activeReminder && view.showProgramRecovery && (
          <div className="pp-acts"><button type="button" disabled={busy} onClick={() => on.send(journey && view.isUndergrad ? UNDERGRAD_LIST_REQUEST : 'Generate my complete school list now. I cannot see any schools in Chat or Analysis.')}>{journey ? 'Show my schools' : 'Generate my school list'}</button></div>
        )}
        {!journey && !activeReminder && !hint && view.hasPrograms && !view.isConfirmed && !busy && (
          <div className="pp-acts"><button type="button" onClick={on.schools}>{`Choose from your school list (${view.programCount})`}</button></div>
        )}
        {journey?.essayStatus}
        {journey?.assistStatus}
        {journey
          ? <WorkCard work={work} onRetry={file => (file instanceof Blob ? journey.attach(file) : journey.retry())} onPaste={on.cv} onRestart={journey.restart} onQuestions={journey.askQuestions} onChoose={chooseFile} onRest={() => on.send('Please finish your last answer.')} onSignIn={journey.signIn} onContact={journey.contact} />
          : <ToolStatusLine busy={busy} message={visibleChat.filter(m => m.role === 'user').slice(-1)[0]?.text} />}
        {next && <div className="pj-next"><button type="button" className="pj-btn pj-primary" onClick={() => (next.cv ? chooseFile() : journey.take(next))}>{next.id === 'waiting' ? next.actionLabel : next.title}</button></div>}
        {!journey && !activeReminder && !hint && view.showChips && (
          <div className="pp-acts">
            {view.chips.map(chip => <button type="button" key={chip.label} onClick={() => (chip.upload ? on.cv() : on.send(chip.msg))}>{chip.label}</button>)}
          </div>
        )}
        {!journey && asksSchools < 0 && card}
        {hint && <ScreenHint hint={hint} onAction={on.hint} />}
      </div>
      {journey && <input ref={fileRef} className="pp-vh" type="file" accept=".pdf,.docx,.txt,.rtf" tabIndex={-1} aria-label="Your CV file" onChange={event => { const file = event.target.files[0]; event.target.value = ''; journey.attach(file); }} />}
      {journey?.composeNote}
      {journey ? (
        <form className="pj-compose" {...(journey.loading ? { inert: '' } : {})} onSubmit={event => { event.preventDefault(); answer(); }}>
          <button type="button" className="pj-clip" onClick={chooseFile} disabled={busy} title={view.isUndergrad ? 'Add a file' : 'Add your CV'} aria-label={view.isUndergrad ? 'Add a file' : 'Add your CV'}><ClipIcon /></button>
          <textarea ref={inputRef} id="pp-input" rows={1} value={view.input} onChange={event => on.setInput(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); answer(); } }}
            dir="auto" autoComplete="off" placeholder={journey.hasResult ? 'Ask, or tell me what changed' : 'Type your answer'} aria-label="Answer in your own words" />
          {busy
            ? <button type="button" className="pj-stop" onClick={journey.stop}>Stop</button>
            : <button type="submit" className="pj-send" disabled={!view.input.trim()} aria-label="Send message"><SendIcon /></button>}
        </form>
      ) : <form className="pp-compose" onSubmit={event => { event.preventDefault(); if (view.input.trim() && !busy) on.reply(view.input); }}>
        {view.cvText
          ? <span className="pp-cv" role="img" aria-label="CV received" title="CV received"><OkIcon /></span>
          : <button type="button" className="pp-cv" onClick={on.cv} title="Upload CV" aria-label="Upload CV"><ClipIcon /></button>}
        <input ref={inputRef} id="pp-input" value={view.input} onChange={event => on.setInput(event.target.value)} disabled={busy} dir="auto" autoComplete="off" placeholder={view.firstVisit ? 'Type your answer' : 'Ask, or tell me what changed'} aria-label="Answer in your own words" />
        <button type="submit" className="pp-send" disabled={busy || !view.input.trim()} aria-label="Send message"><SendIcon /></button>
      </form>}
      {journey?.loading
        ? <p className="pp-saved" role="status">Loading your account…</p>
        : <p className="pp-saved">{!journey || journey.saveStatus === 'saved' ? 'Saved to your account.' : journey.saveStatus === 'saving' ? 'Saving…' : 'Not saved yet. Trying again.'} Your Pathway team can read this chat.</p>}
      <p className="pp-vh" aria-live="polite" data-said={busy || activeReminder ? undefined : spokenLanguage(view.latestAiText)}>{busy ? '' : activeReminder ? `Reminder due: ${activeReminder.title}` : spoken(once(parseOptions(view.latestAiText)?.mainText || view.latestAiText || ''))}</p>
    </div>
  );
}
