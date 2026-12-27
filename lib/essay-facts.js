// A suggested replacement may only say what the candidate has said. This is a
// narrow check: a number or a name that is in none of their own material turns
// the replacement into a question. It cannot catch every invented fact.

const NUMBER_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'twenty', 'thirty', 'forty', 'fifty', 'hundred', 'hundreds', 'thousand', 'thousands', 'million', 'millions', 'billion', 'half', 'halved', 'double', 'doubled', 'triple', 'tripled'];
const NOT_NAMES = new Set(['i', 'i\'m', 'i\'ve', 'i\'d', 'i\'ll']);
const STARTERS = new Set(['a', 'an', 'the', 'we', 'our', 'my', 'this', 'that', 'these', 'those', 'it', 'they', 'he', 'she', 'when', 'after', 'before', 'as', 'in', 'on', 'at', 'for', 'with', 'by', 'from', 'to', 'and', 'but', 'so', 'because', 'while', 'once', 'then', 'now', 'today', 'there', 'here', 'leading', 'led', 'building', 'built', 'working', 'having', 'although', 'though', 'since', 'during', 'over', 'within', 'if', 'what', 'how', 'why', 'no', 'not', 'each', 'every', 'one', 'first', 'last', 'together', 'instead', 'however', 'finally', 'during', 'by', 'their', 'his', 'her', 'its', 'you', 'your']);

const values = value => (value == null ? [] : typeof value === 'object' ? Object.values(value).flatMap(values) : [String(value)]);
const plain = text => String(text).toLowerCase().replace(/[’]/g, "'").replace(/'s\b/g, '');
const digits = text => (plain(text).match(/\d+(?:[.,]\d+)*/g) || []).map(item => item.replace(/,/g, ''));
const wordsOf = text => plain(text).match(/[\p{L}\p{N}']+/gu) || [];

// The names in a sentence: capitalised words that are not there only because
// they open it.
function names(text) {
  const found = [];
  for (const sentence of String(text).replace(/[’]/g, "'").split(/(?<=[.!?:;])\s+|\n+/)) {
    const words = sentence.match(/[\p{L}][\p{L}\p{N}'&-]*/gu) || [];
    words.forEach((word, index) => {
      if (!/^\p{Lu}/u.test(word) || NOT_NAMES.has(word.toLowerCase())) return;
      if (index === 0 && STARTERS.has(word.toLowerCase())) return;
      // An ordinary opening word ("Shipping it") is followed by ordinary words.
      if (index === 0 && !/^\p{Lu}.*\p{Lu}/u.test(word) && !/^\p{Lu}/u.test(words[1] || '')) return;
      found.push(plain(word));
    });
  }
  return found;
}

// What the replacement adds that the sources do not have: 'number', 'name' or null.
export function addsFact(replacement, sources) {
  const text = values(sources).join('\n');
  const known = new Set(wordsOf(text));
  const numbers = new Set(digits(text));
  if (digits(replacement).some(item => !numbers.has(item))) return 'number';
  if (wordsOf(replacement).some(word => NUMBER_WORDS.includes(word) && !known.has(word))) return 'number';
  return names(replacement).some(name => !known.has(name)) ? 'name' : null;
}

// Words that carry no claim of their own.
const PLAIN = new Set(('a an the and or but so if as at by for from in into of on onto to with about over under after before during than then '
  + 'that which who whom whose what when where while because i me my mine we us our ours you your he him his she her it its they them their '
  + 'this these those there here is am are was were be been being do does did have has had will would can could may might shall should must '
  + 'also very just too only still how why each other some any all both').split(' '));

// Endings are dropped so that "managed" and "managing" read as "manage".
const stem = word => {
  const cut = word.replace(/(?:ing|ed|es|s|ly)$/, '');
  return (cut.length >= 3 ? cut : word).replace(/([^aeiou])\1$/, '$1').replace(/(?<=.{2})e$/, '');
};

// Whether the replacement says more than the candidate wrote, rather than
// cutting, reordering or rephrasing it. Unsure counts as more.
export function addsClaim(replacement, sources) {
  const known = new Set(wordsOf(values(sources).join('\n')).map(stem));
  return wordsOf(replacement).some(word => !PLAIN.has(word) && !known.has(stem(word)));
}

const ASK = {
  number: 'Can you add the result, with your own number?',
  name: 'Can you say who or where this was, in your own words?',
};

export function checkReplacements(review, sources) {
  return {
    ...review,
    specificFeedback: (review.specificFeedback || []).map((item) => {
      const added = item.replacement ? addsFact(item.replacement, sources) : null;
      if (!added) return item;
      const { replacement: _dropped, ...kept } = item;
      return { ...kept, ask: ASK[added] };
    }),
  };
}
