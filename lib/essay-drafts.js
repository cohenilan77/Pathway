// A reply from the model never replaces something the candidate wrote. Shared by
// the browser and /api/advisor so both decide the same way.

const flat = (value) => String(value || '').replace(/\s+/g, ' ').trim();
const schoolKey = (value) => String(value || '').toLowerCase()
  .replace(/\b(?:mba|school|of|business)\b/g, '').replace(/[^a-z0-9]/g, '');

// Where the text of an <ESSAY> block may go, given what the candidate has:
// 'new' (nothing to protect), 'same' (their own words), or 'suggestion' with
// the editor school it belongs beside.
export function essayPlacement(essay, { essays, essayText, essaySchool } = {}, message = '') {
  const text = flat(essay?.text);
  const draft = flat(essayText);
  const aboutDraft = !!draft && (!essaySchool || schoolKey(essaySchool) === schoolKey(essay?.school)
    || flat(message).includes(draft));
  const own = aboutDraft ? draft : flat(essays?.[essay?.school]?.text);
  if (!own) return { kind: 'new' };
  if (!text || text === own) return { kind: 'same' };
  return { kind: 'suggestion', school: aboutDraft ? essaySchool || '' : essay.school };
}
