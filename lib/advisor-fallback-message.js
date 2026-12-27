export function isCvSubmissionMessage(text = '') {
  return String(text || '').trim().startsWith('Here is my CV');
}

// Shown when a reply fails. It must not claim anything was saved: saving is
// separate, and the save banner reports on it.
export function buildAdvisorFallbackMessage({
  errorName = '',
  userMessage = '',
  isSchoolListPhase = false,
  isCvSubmission = false,
  requestedProgramList = false,
} = {}) {
  if (userMessage) return userMessage;
  const isTimeout = errorName === 'AbortError';

  if (isCvSubmission) {
    return isTimeout
      ? 'Reading your CV took too long, so I have not analysed it yet. Please send it again.'
      : 'I could not read your CV just now, so it has not been analysed yet. Please send it again.';
  }
  if (isSchoolListPhase || requestedProgramList) {
    return isTimeout
      ? 'Your school list took too long to build. Tap “Build my school list now” to try again.'
      : 'I could not build your school list just now. Tap “Build my school list now” to try again.';
  }
  return isTimeout
    ? 'That took too long, so I have no answer yet. Please send your message again.'
    : 'I could not answer just now. Please send your message again.';
}
