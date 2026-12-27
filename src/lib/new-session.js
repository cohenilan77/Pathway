// What "New session" does. A used free analysis cannot be run again, so that
// account keeps its work; the server holds it to the same rule (lib/plans.js).
export const newSessionKeeps = ({ plan, scores, trackKey }) => plan === 'free' && !!scores && !['undergraduate', 'admin', 'consultant'].includes(trackKey);

export const newSessionText = keeps => (keeps
  ? 'Start a new chat? Your CV, result, school list and essays are kept.'
  : 'Start a new session? This deletes your chat, profile, result, school list, documents, essays, tasks and reminders. It cannot be undone.');
