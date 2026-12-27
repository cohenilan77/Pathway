// Keeps consultant and admin edits from being lost. A candidate's open tab saves
// its whole copy of the session, so each staff edit is stamped with a time and
// the tab reports which edits it has already loaded. Newer ones are kept.
//
// 'consultantNotes' lives inside the profile; every other key is a top-level field.
const read = (data, field) => (field === 'consultantNotes' ? data?.profile?.consultantNotes : data?.[field]);

function write(data, field, value) {
  if (field === 'consultantNotes') return { ...data, profile: { ...(data.profile || {}), consultantNotes: value } };
  return { ...data, [field]: value };
}

export function markStaffEdit(data, fields, now = Date.now()) {
  const staffEdits = { ...(data.staffEdits || {}) };
  // Always later than the previous stamp, so two quick edits stay distinct.
  for (const field of fields) staffEdits[field] = Math.max(now, (staffEdits[field] || 0) + 1);
  return { ...data, staffEdits };
}

export function keepStaffEdits(incoming, current) {
  const stored = current?.staffEdits;
  if (!stored) {
    const { staffEdits, ...data } = incoming;
    return { data, staffUpdates: null };
  }
  // The candidate started a new session, so edits to the old one no longer apply.
  if (incoming.sessionId && current.sessionId && incoming.sessionId !== current.sessionId) {
    return { data: { ...incoming, staffEdits: stored }, staffUpdates: null };
  }
  const seen = incoming.staffEdits || {};
  let data = { ...incoming, staffEdits: stored };
  let staffUpdates = null;
  for (const [field, at] of Object.entries(stored)) {
    if (at <= (Number(seen[field]) || 0)) continue;
    const value = read(current, field);
    data = write(data, field, value);
    staffUpdates = { ...(staffUpdates || {}), [field]: value ?? null };
  }
  return { data, staffUpdates };
}
