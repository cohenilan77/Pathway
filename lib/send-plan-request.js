// The AI plan request, as the request window sends it. True only when the server
// says it stored the request. Asking again updates the same open request.
export async function sendPlanRequest({ token, name, email, program }, send = fetch, limit = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), limit);
  try {
    const res = await send('/api/contact', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ name, email, phone: '', program: program || '', message: 'I\'d like to switch to the AI plan.', plan: 'ai' }),
    });
    return res.ok && !!(await res.json()).saved;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
