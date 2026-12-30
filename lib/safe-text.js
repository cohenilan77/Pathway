// Staff and community screens print what candidates type. React cannot print an
// object, so values are kept as text. Account fields are
// refused when they are not short text; saved work is tidied instead, so that
// one bad value never costs a candidate the rest of their save.
import { UserError } from './user-error.js';

const ACCOUNT_FIELDS = {
  name: ['Name', 120],
  residency: ['Country of residence', 80],
  username: ['Username', 80],
  phone: ['Phone number', 40],
  linkedin: ['LinkedIn address', 300],
  email: ['Email', 254],
};

export function userFieldError(fields = {}) {
  for (const [key, [label, limit]] of Object.entries(ACCOUNT_FIELDS)) {
    const value = fields[key];
    if (value == null) continue;
    if (typeof value !== 'string') return `${label} must be text.`;
    if (value.trim().length > limit) return `${label} is too long.`;
  }
  const { age } = fields;
  if (age != null && age !== '' && !(['number', 'string'].includes(typeof age) && Number(age) >= 1 && Number(age) <= 150)) {
    return 'Enter a valid age.';
  }
  return '';
}

export function assertUserFields(fields) {
  const error = userFieldError(fields);
  if (error) throw new UserError(error);
}

// Number() and String() throw on some objects, so ask the type first.
const isNumber = (value) => (typeof value === 'number' || typeof value === 'string') && Number.isFinite(Number(value));

// No real data uses the names "toString" or "valueOf".
function withoutTraps(value, depth = 0) {
  if (!value || typeof value !== 'object') return value;
  if (depth > 40) return null;
  if (Array.isArray(value)) return value.map((item) => withoutTraps(item, depth + 1));
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => key !== 'toString' && key !== 'valueOf')
    .map(([key, item]) => [key, withoutTraps(item, depth + 1)]));
}

// Keeps a readable label: the text itself, or the title an object carries.
const label = (value) => short(isRecord(value) ? value.title || value.label || value.text : value, 500) || null;

function cleanScores(scores) {
  if (!isRecord(scores) || scores.overall == null || isNumber(scores.overall)) return scores;
  const { overall, ...rest } = scores;
  return rest;
}

// What the undergraduate calendar and task list print for each item.
const PRINTED = ['title', 'header', 'shortTitle', 'label', 'type', 'kind', 'area', 'status', 'priority',
  'description', 'message', 'notes', 'detail', 'body', 'summary', 'expectedImpact', 'date', 'deadline'];
const printable = (value) => (Array.isArray(value) ? value.every((item) => typeof item !== 'object' || item === null) : typeof value !== 'object' || value === null);

function printableItem(item) {
  const next = Object.fromEntries(Object.entries(item).filter(([key, value]) => !PRINTED.includes(key) || printable(value)));
  if (next.scores) next.scores = cleanScores(next.scores);
  return next;
}

// What a consultant or admin is sent. Stricter than what is stored, so nothing
// a candidate saved is lost by tidying it for the staff screen.
export function staffSessionData(data) {
  const next = cleanSessionData(data);
  if (!isRecord(next) || next.undergrad == null) return next;
  if (!isRecord(next.undergrad)) return { ...next, undergrad: null };
  const undergrad = { ...next.undergrad };
  for (const key of ['tasks', 'calendar', 'reminders', 'alerts', 'progress', 'roadmap']) {
    if (undergrad[key] != null) undergrad[key] = records(undergrad[key], printableItem);
  }
  if (!printable(undergrad.lastActiveAt)) delete undergrad.lastActiveAt;
  return { ...next, undergrad };
}

// An account read back from storage, safe to print even if it predates the checks.
export function printableAccount(user) {
  const safe = { ...user };
  for (const key of Object.keys(ACCOUNT_FIELDS)) {
    if (safe[key] != null && typeof safe[key] !== 'string') safe[key] = '';
  }
  if (safe.age != null && !isNumber(safe.age)) safe.age = null;
  return safe;
}

const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const short = (value, limit) => {
  if (typeof value === 'string') return value.slice(0, limit);
  return typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';
};

// Sets each named property that is present to limited text.
function withText(record, keys, limit) {
  const next = { ...record };
  for (const key of keys) if (next[key] != null) next[key] = short(next[key], limit);
  return next;
}

const records = (value, tidy) => (Array.isArray(value) ? value.filter(isRecord).map(tidy) : value == null ? value : []);

// Staff screens match schools and programmes by name, so a nameless one is not kept.
const named = (value) => typeof value === 'string' && !!value.trim();

// Insight lines: text, or the title of an item that carries one.
const lines = (value) => (Array.isArray(value)
  ? value.map((item) => short(isRecord(item) ? item.title || item.name || item.text : item, 1000)).filter(Boolean).slice(0, 50)
  : value == null ? value : []);

export function cleanSessionData(input) {
  if (!isRecord(input)) return input;
  const data = withoutTraps(input);
  const next = withText(data, ['cvText', 'essayText', 'essaySchool', 'essayQuestion', 'narrativeText'], 200000);
  for (const key of ['strengths', 'weaknesses']) if (key in next) next[key] = lines(next[key]);
  if (isRecord(next.profile)) next.profile = withText(next.profile, ['category', 'degree', 'grade', 'industry', 'name', 'residency'], 200);
  // Every chat entry gets a string text: staff screens search it.
  if ('chat' in next) next.chat = records(next.chat, (message) => ({ ...message, text: short(message.text, 50000) }));
  if ('documents' in next) next.documents = records(next.documents, (doc) => withText(doc, ['name', 'meta', 'text', 'type', 'status'], 200000));
  if ('programs' in next) {
    const programs = records(next.programs, (program) => withText(program, ['name', 'tier', 'location'], 300));
    next.programs = programs && programs.filter((program) => named(program.name));
  }
  // Chosen schools are names. Null stays null.
  if (next.chosenSchools != null) {
    next.chosenSchools = Array.isArray(next.chosenSchools)
      ? next.chosenSchools.map((school) => short(isRecord(school) ? school.name : school, 300)).filter(named)
      : [];
  }
  if (isRecord(next.essays)) {
    next.essays = Object.fromEntries(Object.entries(next.essays)
      // null is kept: in a save it means "delete this essay".
      .filter(([, essay]) => essay === null || isRecord(essay))
      .map(([school, essay]) => [school, essay && withText(essay, ['text', 'question'], 200000)]));
  }
  if (isRecord(next.cvFile)) next.cvFile = withText(next.cvFile, ['name', 'mimeType', 'pathname'], 500);
  if (next.scores) next.scores = cleanScores(next.scores);
  for (const key of ['override', 'stepIdx']) if (next[key] != null && !isNumber(next[key])) next[key] = 0;
  if (next.narrative != null) next.narrative = short(next.narrative, 500) || null;
  for (const key of ['nextAction', 'stage']) if (next[key] != null) next[key] = label(next[key]);
  return next;
}
