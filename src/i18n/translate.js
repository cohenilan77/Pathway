// Shows the app's own text in the chosen language. The app keeps working in
// English underneath: only what is drawn on the page changes, so nothing that
// reads or sends the English wording is affected. Text that is not in the word
// list (what students type, what the AI writes, names) is left as it is.
//
// A language is one file: { code, words: { English: translation }, patterns: [[/regex/, (t, ...groups) => text]] }.
const PACKS = {
  Spanish: () => import('./es.js'),
};
export const hasPack = language => !!PACKS[language];

const ATTRIBUTES = ['aria-label', 'placeholder', 'title'];
const LEFT_ALONE = 'script, style, textarea, [contenteditable="true"], [translate="no"]';

const flat = text => text.replace(/\s+/g, ' ').replace(/[‘’]/g, "'").trim();
const lower = text => text.charAt(0).toLowerCase() + text.slice(1);
const upper = text => text.charAt(0).toUpperCase() + text.slice(1);

// A translator for one language. Returns null for text it does not know.
export function translator({ words, patterns = [] }) {
  const known = new Map(Object.entries(words).map(([from, to]) => [flat(from), to]));
  const one = (text) => {
    if (known.has(text)) return known.get(text);
    if (known.has(upper(text))) return lower(known.get(upper(text)));
    for (const [pattern, write] of patterns) {
      const match = pattern.exec(text);
      // A pattern may still say it does not know this text.
      const said = match && write(part => find(part) ?? part, ...match.slice(1));
      if (said != null) return said;
    }
    const ended = /^(.+)\.$/.exec(text);
    return ended && known.has(ended[1]) ? `${known.get(ended[1])}.` : null;
  };
  // Several sentences are shown in the language only when all of them are known.
  function find(text) {
    const said = flat(String(text ?? ''));
    if (!said) return null;
    const whole = one(said);
    if (whole != null) return whole;
    const sentences = said.split(/(?<=[.!?])\s+/);
    if (sentences.length < 2) return null;
    const parts = sentences.map(one);
    return parts.every(part => part != null) ? parts.join(' ') : null;
  }
  // The spaces around a piece of text belong to the layout and are kept.
  return (text) => {
    const found = find(text);
    return found == null ? null : `${/^\s*/.exec(text)[0]}${found}${/\s*$/.exec(text)[0]}`;
  };
}

// Translates what is under `root` now and whatever is drawn there later. The
// returned function puts the English back.
export function translatePage(pack, root = document.body) {
  const translate = translator(pack);
  const texts = new Map();
  const attributes = new Map();

  const doText = (node) => {
    if (texts.get(node)?.to === node.nodeValue || !node.parentElement || node.parentElement.closest(LEFT_ALONE)) return;
    const from = node.nodeValue;
    const to = translate(from);
    if (to == null || to === from) { texts.delete(node); return; }
    texts.set(node, { from, to });
    node.nodeValue = to;
  };
  const doAttribute = (element, name) => {
    const from = element.getAttribute(name);
    const saved = attributes.get(element);
    if (!from || saved?.[name]?.to === from || element.closest('[translate="no"]')) return;
    const to = translate(from);
    if (to == null || to === from) { if (saved) delete saved[name]; return; }
    attributes.set(element, { ...saved, [name]: { from, to } });
    element.setAttribute(name, to);
  };
  const doTree = (node) => {
    if (node.nodeType === Node.TEXT_NODE) { doText(node); return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) doText(walk.currentNode);
    for (const element of [node, ...node.querySelectorAll(ATTRIBUTES.map(name => `[${name}]`).join(','))]) {
      for (const name of ATTRIBUTES) if (element.hasAttribute(name)) doAttribute(element, name);
    }
  };
  // What has left the page is forgotten.
  const tidy = () => {
    for (const map of [texts, attributes]) for (const node of map.keys()) if (!node.isConnected) map.delete(node);
  };

  const observer = new MutationObserver((changes) => {
    let removed = false;
    for (const change of changes) {
      if (change.type === 'characterData') doText(change.target);
      else if (change.type === 'attributes') doAttribute(change.target, change.attributeName);
      else {
        change.addedNodes.forEach(doTree);
        removed ||= change.removedNodes.length > 0;
      }
    }
    if (removed && texts.size + attributes.size > 500) tidy();
  });
  const html = document.documentElement;
  const before = html.lang;
  html.lang = pack.code;
  doTree(root);
  observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });

  return () => {
    observer.disconnect();
    html.lang = before;
    for (const [node, { from, to }] of texts) if (node.nodeValue === to) node.nodeValue = from;
    for (const [element, saved] of attributes) {
      for (const [name, { from, to }] of Object.entries(saved)) if (element.getAttribute(name) === to) element.setAttribute(name, from);
    }
  };
}

const loaded = {};
export const packNow = language => loaded[language] || null;
export async function loadPack(language) {
  if (PACKS[language] && !loaded[language]) loaded[language] = (await PACKS[language]()).default;
  return packNow(language);
}

// For the browser's own question boxes, which are not part of the page.
export function sayIn(language, text) {
  const pack = packNow(language);
  return (pack && translator(pack)(text)) || text;
}

// Before the first screen is drawn, so a reload never shows English first. A
// slow connection is not waited for: the words then change once they arrive.
export async function prepareLanguage(wait = 1500) {
  let saved = null;
  try { saved = localStorage.getItem('pathway_language'); } catch { /* private browsing */ }
  if (!hasPack(saved)) return;
  await Promise.race([loadPack(saved).catch(() => {}), new Promise(done => { setTimeout(done, wait); })]);
}
