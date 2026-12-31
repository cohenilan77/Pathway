// Shows what the advisor said earlier in the language chosen since. The chat
// itself keeps the original, which the app reads; only what is drawn changes.
// Used by translatePage for text that is not in the word list.
const WORDS = {
  English: 'the and of to for with is my that your you what are this how from have which it can will be',
  Spanish: 'el los las y una con tu tus más qué está cómo tienes quieres del es lo al cuál puedo',
  French: 'le les des et une pour avec vous votre vos est dans du pas quel quelle je ce sur',
  Portuguese: 'os em um uma com você não seu sua mais são da na dos das qual ao posso é',
};
const LETTERS = { Spanish: /[ñ¿¡]/i, Portuguese: /[ãõ]/i, French: /[œèùîû]/i };
const SCRIPTS = { Hebrew: /\p{Script=Hebrew}/gu, Arabic: /\p{Script=Arabic}/gu, Chinese: /\p{Script=Han}/gu };
const lists = Object.entries(WORDS).map(([language, words]) => [language, new Set(words.split(' '))]);

// The language a text is written in, or '' when it is too short to say.
export function spokenLanguage(text) {
  const said = String(text || '');
  const all = (said.match(/\p{L}/gu) || []).length;
  if (!all) return '';
  for (const [language, script] of Object.entries(SCRIPTS)) if ((said.match(script) || []).length / all > 0.2) return language;
  const words = said.toLowerCase().match(/\p{L}+/gu) || [];
  const [first, second] = lists
    .map(([language, known]) => ({ language, score: words.filter(word => known.has(word)).length + (LETTERS[language]?.test(said) ? 2 : 0) }))
    .sort((a, b) => b.score - a.score);
  return first.score >= 2 && first.score > second.score ? first.language : '';
}

const MAX_LINES = 40;
const MAX_CHARS = 6000;
const KEPT = 400;
const TRIES = 3;
const PREFIX = 'pathway_said_';

// What has been translated, kept in this browser per person.
let mine = { userId: null, said: new Map() };
function open(userId) {
  if (mine.userId === userId) return mine;
  mine = { userId, said: new Map() };
  try { mine.said = new Map(JSON.parse(localStorage.getItem(PREFIX + userId)) || []); } catch { /* starts empty */ }
  return mine;
}
function keep(book) {
  if (book !== mine) return;
  while (book.said.size > KEPT) book.said.delete(book.said.keys().next().value);
  try { localStorage.setItem(PREFIX + book.userId, JSON.stringify([...book.said])); } catch { /* full or private */ }
}
// A new session or signing out leaves none of it behind.
export function forgetSaid() {
  mine = { userId: null, said: new Map() };
  try { Object.keys(localStorage).filter(key => key.startsWith(PREFIX)).forEach(key => localStorage.removeItem(key)); } catch { /* private browsing */ }
}

export function chatWords({ language, userId, token, conversationId, send = (...args) => fetch(...args), wait = 200, again = 4000 }) {
  open(userId);
  const tries = new Map();
  const queue = new Set();
  let redraw = () => {};
  let timer = null;
  let busy = false;
  let closed = !userId || !token;
  const key = text => `${language}\n${text}`;

  const later = (ms) => { if (!closed && !timer) timer = setTimeout(() => { timer = null; flush(); }, ms); };
  async function flush() {
    if (busy || closed || !queue.size) return;
    // The newest messages come first; within one request they keep their order.
    const texts = [];
    let size = 0;
    for (const text of [...queue].reverse()) {
      if (texts.length === MAX_LINES || size + text.length > MAX_CHARS) break;
      texts.unshift(text);
      size += text.length;
    }
    texts.forEach((text) => { queue.delete(text); tries.set(text, (tries.get(text) || 0) + 1); });
    const book = open(userId);
    busy = true;
    let missed = texts;
    try {
      const res = await send('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ language, texts, conversationId }) });
      // Signed out or used up: the original stays.
      if (res.status >= 400 && res.status < 500) closed = true;
      const got = res.ok ? (await res.json()).texts || [] : [];
      if (book !== mine) return;
      missed = texts.filter((text, index) => { if (typeof got[index] !== 'string') return true; book.said.set(key(text), got[index]); return false; });
      if (missed.length < texts.length) { keep(book); redraw(); }
    } catch { /* offline: asked again below */ } finally { busy = false; }
    const more = queue.size > 0;
    missed.filter(text => tries.get(text) < TRIES).forEach(text => queue.add(text));
    later(more ? 0 : again);
  }

  return {
    // The text to show, or null to leave it. What is missing is asked for.
    say(text, element) {
      const said = text.trim();
      if (closed && !mine.said.size) return null;
      const host = element?.closest('[data-said], .pp-you');
      if (!host || !/\p{L}/u.test(said)) return null;
      const found = userId && open(userId).said.get(key(said));
      if (found) return text.replace(said, () => found);
      // An answer that was tapped reads like its button; what was typed is not asked for.
      if (!host.hasAttribute('data-said') || closed || said.length > MAX_CHARS) return null;
      const from = spokenLanguage(said) || host.getAttribute('data-said');
      if (from === language || (!from && language === 'English')) return null;
      if ((tries.get(said) || 0) < TRIES && !queue.has(said) && !tries.has(said)) { queue.add(said); later(wait); }
      return null;
    },
    onArrival(run) { redraw = run; },
    close() { closed = true; clearTimeout(timer); },
  };
}
