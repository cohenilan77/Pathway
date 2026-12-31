// Checks on what a model wrote, against the person's own words and the page or
// job ad it was given. What does not pass is not shown.
import { addsFact } from '../essay-facts.js';

const same = text => String(text || '').toLowerCase().replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―−]/g, '-')
  .replace(/[•·▪●*]/g, ' ').replace(/\s+/g, ' ').trim();
const trimmed = text => same(text).replace(/^["'\s-]+|["'\s.,;:-]+$/g, '');

// Whether `quote` stands word for word in `source`.
export function isIn(quote, source) {
  const part = trimmed(quote);
  if (part.length < 3) return false;
  const text = same(source);
  const at = text.indexOf(part);
  if (at < 0) return false;
  // Not from or to the middle of a word.
  const letter = /[\p{L}\p{N}]/u;
  return !(letter.test(text[at - 1] || '') && letter.test(part[0])) && !(letter.test(text[at + part.length] || '') && letter.test(part.at(-1)));
}

export const clip = (value, limit) => {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\s+/g, ' ').trim() : '';
  return text.length > limit ? `${text.slice(0, limit).replace(/\s+\S*$/, '')}…` : text;
};
export const list = value => (Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : []);

// A line of a CV may be split over several by the PDF. A new line that starts
// in lower case, or follows one that ends in the middle of a phrase, continues it.
export function joinWrapped(text) {
  const out = [];
  for (const raw of String(text || '').split(/\n/)) {
    const line = raw.trim();
    const last = out.at(-1);
    if (last && line && !/^[•·▪●*\-–]/.test(line) && !/[.!?:;]$/.test(last)
      && (/^[\p{Ll}(&]/u.test(line) || /(?:,|\b(?:and|or|of|the|a|an|in|on|to|for|with|by|at|from))$/i.test(last))) out[out.length - 1] = `${last} ${line}`;
    else out.push(line);
  }
  return out.join('\n');
}

// Numbers only from the person; names also from the ad, which a note may mention.
export const invents = (text, own, around = []) => addsFact(text, own) === 'number' || addsFact(text, [...own, ...around]) === 'name';

const LIGHT = new Set('about across after also and are been before both build built business company each for from good have help high into join lead leading made make more most our over own people play role strong team teams that the their them they this through use used using want what when where which while will with work worked working years year you your new key'.split(' '));
const stem = word => word.replace(/(?:ing|ed|es|s|ly|ment|er|or)$/, '').slice(0, 7);
const bag = text => String(text || '').toLowerCase().match(/[\p{L}][\p{L}\p{N}+#]{2,}/gu) || [];
// The sentences of a note that say something about the person which only the ad says.
const SAYS_OF_SELF = /\b(?:I|my|me)\b/;
const WISH = /\b(?:would like|want|hope|keen|look(?:ing)? forward|interested|learn|apply|applying|discuss|talk)\b/i;
export const unearned = (note, own, ad) => (String(note || '').match(/[^.!?\n]+[.!?]*/g) || []).filter(part => SAYS_OF_SELF.test(part) && !WISH.test(part) && borrows(part, own, ad));

// A skill taken from the ad that the person never said they have.
export function borrows(text, own, ad) {
  const mine = new Set(bag(own.join('\n')).map(stem));
  const theirs = new Set(bag(ad).map(stem));
  return bag(text).some(word => !LIGHT.has(word) && !mine.has(stem(word)) && theirs.has(stem(word)));
}
