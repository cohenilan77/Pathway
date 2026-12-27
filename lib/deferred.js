// What is saved for a question answered "not sure yet": it is not asked again,
// and it counts as no answer everywhere else.
export const DEFERRED = 'To decide';

export const withoutDeferred = (values = {}) => Object.fromEntries(
  Object.entries(values || {}).filter(([, value]) => value !== DEFERRED),
);
