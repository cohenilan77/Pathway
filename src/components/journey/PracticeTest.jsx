// A short timed SAT or ACT round: one question on screen, then what went wrong.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { estimatePracticeScore } from '../../lib/testScoring.js';

const letter = index => String.fromCharCode(65 + index);
const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// A round is kept in this browser tab, so leaving the page does not lose it.
const keyFor = (sessionId, testType) => `pathway_practice_${sessionId}_${testType}`;
export function keptRound(sessionId, testType) {
  try {
    const kept = JSON.parse(sessionStorage.getItem(keyFor(sessionId, testType)));
    return kept?.test?.questions?.length ? kept : null;
  } catch { return null; }
}

export default function PracticeTest({ testType, authToken, sessionId, onClose, onScore }) {
  const [kept] = useState(() => keptRound(sessionId, testType));
  const [phase, setPhase] = useState(kept ? kept.phase : 'idle'); // idle | loading | error | active | results
  const [test, setTest] = useState(kept?.test || null);
  const [left, setLeft] = useState(() => (kept ? Math.max(0, Math.ceil((kept.endsAt - Date.now()) / 1000)) : 0));
  const [at, setAt] = useState(kept?.at || 0);
  const [answers, setAnswers] = useState(kept?.answers || {});
  const [result, setResult] = useState(kept?.result || null);
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);
  const latest = useRef(answers);
  latest.current = answers;
  const endsAt = useRef(kept?.endsAt || 0);
  const box = useRef(null);
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  useEffect(() => {
    if (!['active', 'results'].includes(phase)) return;
    try { sessionStorage.setItem(keyFor(sessionId, testType), JSON.stringify({ phase, test, endsAt: endsAt.current, at, answers, result })); } catch { /* the round still works */ }
  }, [phase, test, at, answers, result, sessionId, testType]);
  // The button just pressed is gone, so the keyboard goes on from the new part.
  useEffect(() => { if (phase !== 'loading') box.current?.focus({ preventScroll: phase !== 'results' }); }, [phase]);
  const questions = test?.questions || [];
  const name = testType.toUpperCase();

  const finish = useCallback(() => {
    if (!questions.length) return;
    const scored = estimatePracticeScore(testType, questions, latest.current);
    setResult(scored);
    onScore?.(testType, scored.estimatedScore);
    setPhase('results');
  }, [questions, testType, onScore]);

  useEffect(() => {
    if (phase !== 'active') return undefined;
    const timer = setInterval(() => {
      const rest = Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000));
      setLeft(rest);
      if (!rest) finish();
    }, 250);
    return () => clearInterval(timer);
  }, [phase, finish]);

  const start = async () => {
    setPhase('loading'); setProblem(''); setAnswers({}); setResult(null); setAt(0); setSure(false);
    try {
      const response = await fetch('/api/test-simulation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
        body: JSON.stringify({ testType, conversationId: sessionId }),
      });
      const data = await response.json().catch(() => ({}));
      if (gone.current) return;
      if (!response.ok || !data.simulation) throw new Error(response.status < 500 ? data.error || '' : '');
      setTest(data.simulation);
      setLeft(data.simulation.durationSeconds);
      endsAt.current = Date.now() + data.simulation.durationSeconds * 1000;
      setPhase('active');
    } catch (error) {
      if (gone.current) return;
      setProblem(error.message && !/fetch|network|load failed/i.test(error.message) ? error.message : 'The test did not load.');
      setPhase('error');
    }
  };

  if (['idle', 'loading', 'error'].includes(phase)) {
    return (
      <section ref={box} tabIndex={-1} className="pj-empty" data-colour={testType === 'sat' ? 'lilac' : 'sky'}>
        <h2>{`${name} practice`}</h2>
        <p>{`20 new questions, ${testType === 'sat' ? 28 : 20} minutes. You see your score and every answer at the end.`}</p>
        {problem && <p role="alert"><b>{problem}</b></p>}
        <div className="pj-row">
          <button type="button" className="pj-btn pj-primary" disabled={phase === 'loading'} onClick={start}>{phase === 'loading' ? 'Writing your questions…' : phase === 'error' ? 'Try again' : 'Start'}</button>
          <button type="button" className="pj-btn" onClick={onClose}>Back</button>
        </div>
      </section>
    );
  }

  if (phase === 'results') {
    return (
      <>
        <section ref={box} tabIndex={-1} className="pj-ug-next" data-colour="lime">
          <span>{`Estimated ${name} score`}</span>
          <h2 className="pj-ug-score">{result.estimatedScore}</h2>
          <p>{`${result.correctCount} of ${questions.length} right. Scale ${result.scale}.`}</p>
          <ul className="pj-ug-chips">{Object.entries(result.sectionScores).map(([section, score]) => <li key={section}><span>{section}</span> <b>{score}</b></li>)}</ul>
          <p>This is practice, not an official score.</p>
          <div className="pj-row"><button type="button" className="pj-btn pj-primary" onClick={start}>New round</button><button type="button" className="pj-btn" onClick={onClose}>Back to tests</button></div>
        </section>
        <h2 className="pj-ug-title">Your answers</h2>
        <div className="pj-ug-answers">
          {questions.map((question, index) => {
            const right = answers[index] === question.correctIndex;
            return (
              <details key={question.id} data-right={right || undefined}>
                <summary><i aria-label={right ? 'Right' : 'Wrong'}>{index + 1}</i><span translate="no">{question.prompt}</span></summary>
                {question.stimulus && <p>{question.stimulus}</p>}
                {!right && answers[index] != null && <p><b>You chose</b> <span translate="no">{`${letter(answers[index])}. ${question.options[answers[index]]}`}</span></p>}
                <p><b>Answer</b> <span translate="no">{`${letter(question.correctIndex)}. ${question.options[question.correctIndex]}`}</span></p>
                <p>{question.explanation}</p>
              </details>
            );
          })}
        </div>
      </>
    );
  }

  const question = questions[at];
  const open = questions.length - Object.keys(answers).length;
  const last = at === questions.length - 1;
  return (
    <section ref={box} tabIndex={-1} className="pj-ug-test">
      <header>
        <b>{`${at + 1} of ${questions.length}`}</b>
        <i aria-hidden="true"><u style={{ width: `${((at + 1) / questions.length) * 100}%` }} /></i>
        <b role="timer" data-short={left < 120 || undefined}>{clock(left)}</b>
      </header>
      <div translate="no">
        {question.stimulus && <p className="pj-ug-passage">{question.stimulus}</p>}
        <h2>{question.prompt}</h2>
        <div className="pj-ug-options" role="group" aria-label={question.prompt}>
          {question.options.map((option, index) => (
            <button type="button" key={index} aria-pressed={answers[at] === index} onClick={() => setAnswers(prev => ({ ...prev, [at]: index }))}><i>{letter(index)}</i><span>{option}</span></button>
          ))}
        </div>
      </div>
      {sure && <p role="alert"><b>{`${open} ${open === 1 ? 'question has' : 'questions have'} no answer.`}</b></p>}
      <div className="pj-row">
        {at > 0 && <button type="button" className="pj-btn" onClick={() => { setAt(at - 1); setSure(false); }}>Back</button>}
        {!last && <button type="button" className="pj-btn pj-primary" onClick={() => setAt(at + 1)}>Next</button>}
        {last && <button type="button" className="pj-btn pj-primary" onClick={() => (open && !sure ? setSure(true) : finish())}>{sure ? 'Finish anyway' : 'Finish'}</button>}
        <button type="button" className="pj-link" onClick={onClose}>Come back later</button>
      </div>
    </section>
  );
}
