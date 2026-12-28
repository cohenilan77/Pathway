// Whether choosing a plan switches it on at once. On for the private test
// version, off on the live site, where a plan is asked for and staff switch it
// on after payment. INSTANT_PLANS=true or false overrides either.
export function instantPlans(env = process.env) {
  if (env.INSTANT_PLANS) return env.INSTANT_PLANS === 'true';
  return env.VERCEL_ENV === 'preview';
}
