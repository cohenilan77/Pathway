// What the button beside a next step does.
export function runStep(step, { send, setCandTab, setDocTab, setShowCvModal, setShowContactModal }) {
  if (!step) return;
  if (step.cv) { setShowCvModal(true); return; }
  if (step.request) { setShowContactModal(step.request); return; }
  if (step.message) { setCandTab('advisor'); send(step.message); return; }
  if (step.doc) setDocTab(step.doc);
  setCandTab(step.tab);
}
