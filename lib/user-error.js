// An error whose message was written for the person using the product. Anything
// else (storage, AI provider, code faults) is logged and replaced.
export class UserError extends Error {
  expose = true;
}

export function publicMessage(err, fallback) {
  if (err?.expose) return err.message;
  console.error(`[error] ${fallback}`, err?.message);
  return fallback;
}
