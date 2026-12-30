// What the button beside a next step does.
export function runStep(step, { send, startStory, setCandTab, setDocTab, setShowCvModal }) {
  if (!step) return;
  if (step.cv) { setShowCvModal(true); return; }
  // A fixed question is asked in the chat.
  if (step.ask || step.panel) { setCandTab('advisor'); return; }
  // A plan is only turned on from a card that shows its price.
  if (step.request) { setCandTab('settings'); return; }
  // The advisor asks; nothing is said for the candidate.
  if (step.story) {
    setCandTab('advisor');
    startStory();
    setTimeout(() => document.getElementById('pp-input')?.focus(), 0);
    return;
  }
  if (step.message) { setCandTab('advisor'); send(step.message); return; }
  if (step.doc) setDocTab(step.doc);
  setCandTab(step.tab);
}
