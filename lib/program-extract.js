// The model does not always return the school list exactly as asked: it may
// leave out the tag, wrap the list in an object, add a trailing comma, or be
// cut off part way. Any of these used to throw the whole list away.
const looksLikeProgram = (item) => !!item && typeof item === 'object' && typeof item.name === 'string'
  && ['fit', 'tier', 'programGroup', 'selectivityLabel', 'selectivityScore', 'location'].some(key => key in item);

// Reads every complete object, skipping one that was cut off or is broken.
function completeObjects(text) {
  const found = [];
  let depth = 0, start = -1, inString = false, escaped = false, buffer = '';
  for (const char of text) {
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      // A raw line break is not allowed inside a JSON string.
      if (start >= 0) buffer += char === '\n' || char === '\r' ? ' ' : char;
      continue;
    }
    if (char === '"' && start >= 0) inString = true;
    if (char === '{') { if (depth === 0) { start = 0; buffer = ''; } depth += 1; }
    if (start >= 0) buffer += char;
    if (char === '}' && depth > 0) {
      depth -= 1;
      if (depth === 0) {
        try { found.push(JSON.parse(buffer.replace(/,\s*([}\]])/g, '$1'))); } catch { /* skip this one */ }
        start = -1;
      }
    }
  }
  return found;
}

export function readPrograms(body) {
  const text = String(body || '').trim().replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed;
    const wrapped = Object.values(parsed || {}).find(value => Array.isArray(value) && value.some(looksLikeProgram));
    if (wrapped) return wrapped;
  } catch { /* repaired below */ }
  // Start inside the array, so a cut-off {"programs":[…  wrapper is skipped too.
  const from = text.indexOf('[');
  return completeObjects(from >= 0 ? text.slice(from + 1) : text).filter(looksLikeProgram);
}

// Rewrites whatever list the reply holds as one valid <PROGRAMS> block.
export function repairProgramsInRaw(raw) {
  if (typeof raw !== 'string') return raw;
  const write = (programs) => `<PROGRAMS>${JSON.stringify(programs)}</PROGRAMS>`;
  if (/<PROGRAMS>/i.test(raw)) {
    return raw.replace(/<PROGRAMS>([\s\S]*?)(?:<\/PROGRAMS>|(?=<(?:PROFILE|SCORES|STRENGTHS|WEAKNESSES|TASKS|INSIGHTS|CHOSEN_SCHOOLS)>)|$)/gi, (block, body) => {
      const programs = readPrograms(body);
      return programs.length ? write(programs) : block;
    });
  }
  let repaired = false;
  return raw.replace(/```[a-z]*\s*([\s\S]*?)(?:```|$)/gi, (block, body) => {
    const programs = repaired ? [] : readPrograms(body).filter(looksLikeProgram);
    // One example in a normal answer is not a school list.
    if (programs.length < 3) return block;
    repaired = true;
    return write(programs);
  });
}
