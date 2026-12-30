// Choosing a plan switches it on at once, and staff see the choice under Plan
// Requests to arrange payment. INSTANT_PLANS=false goes back to asking first:
// the plan is then requested and staff switch it on.
export function instantPlans(env = process.env) {
  return env.INSTANT_PLANS !== 'false';
}
