// What the button beside a next step does.
export function runStep(step, { send, startStory, setCandTab, setDocTab, setShowCvModal, setShowContactModal }) {
  if (!step) return;
  if (step.cv) { setShowCvModal(true); return; }
  if (step.request) { setShowContactModal(step.request); return; }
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
