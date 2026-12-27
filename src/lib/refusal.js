// A request the server turns away: what the card says, and the one thing it offers.
const ACTIONS = { signed_out: 'sign_in', suspended: 'contact', daily_limit: 'contact', unavailable: 'contact', rate_limit: 'retry' };

export function refusalOf(status, data) {
  const named = data?.refused || data?.metadata?.refused;
  if (ACTIONS[named]) return named;
  if (status === 401) return 'signed_out';
  return status === 429 ? 'rate_limit' : null;
}

// `unsent` is a file that never reached the server. `told` means the reason is
// already in the chat.
export function refusedCard({ refused, kind, fileName, problem, unsent, told }) {
  const title = kind === 'essay' ? 'No feedback this time. Your draft is unchanged.'
    : unsent ? `${fileName} was not read.`
      : kind === 'cv' ? 'Your CV was not checked.'
        : kind === 'list' ? 'Your school list was not built.' : 'Your message was not answered.';
  const action = ACTIONS[refused];
  const text = told ? '' : refused === 'signed_out' ? 'You are signed out.' : problem || '';
  return { title, text, action: action === 'retry' && unsent ? 'choose' : action };
}
