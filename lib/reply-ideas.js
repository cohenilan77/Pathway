// Short answers to tap under the advisor's question, worked out from the
// question itself. Personal questions get none: those need their own words.
const EMOJI = /([ \t]*)(?:[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}][\u{FE0F}\u{200D}]*[ \t]*)+/gu;
export const withoutEmoji = text => String(text || '').replace(EMOJI, (found, before, at, all) => {
  const next = all[at + found.length];
  if (at === 0 || all[at - 1] === '\n') return before;
  return !next || /[\n.,!?;:)]/.test(next) ? '' : ' ';
});

export const LABELS = {
  'Recommend my portfolio': 'Recommend schools for me',
  'This feels true. I confirm this story.': 'Yes, this is my story',
  'Start my Narrative Strategy review using my existing evidence.': 'Build my story',
  'View University List': 'See my schools',
  'View Roadmap': 'See my plan',
  'Improve Activities': 'My activities',
  'View Testing': 'My tests',
  'Monthly Update': 'Tell you what’s new',
  Goodbye: 'That’s all for now',
};
// Shown on a button; what is sent stays as it was written.
export function shortLabel(option) {
  const text = withoutEmoji(option).trim();
  if (LABELS[text]) return LABELS[text];
  const cut = text.replace(/^(?:let[’']?s|i(?:[’']d like| would like| want) to|please)\s+/i, '').replace(/\.$/, '');
  return cut && cut !== text ? cut.charAt(0).toUpperCase() + cut.slice(1) : cut || text;
}

// Added by the server when the advisor gave no choices of its own.
const FILLER = /^(?:tell me more|not sure(?: yet)?|skip(?: for now)?)$/i;
export const onlyFiller = options => !!options?.length && options.every(option => FILLER.test(withoutEmoji(option).trim()));

const UNDERGRAD_NEXT = ['My activities', 'My tests', 'My schools'];
const GRADUATE_NEXT = ['My schools', 'My story', 'My essays'];
const OWN_WORDS = /^(?:why|tell|describe|walk|explain|share)\b|\b(?:what (?:made|moment|happened|makes|drives|did you (?:learn|do))|how did|how would you (?:describe|explain)|in your own words|an example|a time when|(?:can|could|would) you (?:tell|share|describe|explain|give|list|walk|send|paste|name|say))\b/i;

// "academics, testing, or the project?" is three answers already. Anything
// that reads like part of a sentence, not a name, means no buttons at all.
const NOT_A_NAME = /\b(?:i|you|we|they|he|she|it|me|us|is|are|was|were|do|does|did|have|has|had|can|could|would|should|will|if|that|which|who|when|where|how|because|still|own|ones?|not|something|anything|else|other|neither|both|after|before|about)\b/i;
const FRAME = /\b(?:focus(?: first)? on|start(?: first)? with|begin with|work on|prefer|lean(?:ing)?(?: more)? (?:to|towards?)|choose between|between|is it|is that)\s+(.+)$|[:—–]\s+([^:—–]+)$/i;
function namedChoices(question) {
  const plain = question.replace(/\?+$/, '').replace(/,?\s+(?:first|next|now|today)$/i, '');
  if (!/\bor\b|\bbetween\b.+\band\b/i.test(plain)) return [];
  const framed = plain.match(FRAME);
  const said = framed ? framed[1] || framed[2] : /^(?:[\w'’-]+ ){0,2}[\w'’-]+(?:, (?:[\w'’-]+ ?){1,3})*,? or (?:[\w'’-]+ ?){1,3}$/.test(plain) ? plain : '';
  if (!said) return [];
  const items = said.replace(/^(?:first )?(?:on|with|by) /i, '').split(/\s*,\s*(?:or\s+|and\s+)?|\s+or\s+/i)
    .flatMap(item => (/\bbetween\b/i.test(plain) ? item.split(/\s+and\s+/i) : [item]))
    .map(item => item.trim().replace(/^(?:on|with|in|your|the|a|an|my)\s+/i, '')).filter(Boolean);
  if (items.length < 2 || items.length > 4 || items.some(item => item.split(/\s+/).length > 3 || NOT_A_NAME.test(item))) return [];
  return items.map(item => item.charAt(0).toUpperCase() + item.slice(1));
}

const APPLY = '(?:study|apply|go to (?:college|university|uni|school)|do your (?:degree|mba|masters?|phd))';
const DEGREE_TIME = new RegExp(`^when (?:do|would|are|will) you\\b.*\\b(?:apply|applying|enrol|enroll|start (?:your |the |a )?(?:degree|college|university|uni|programs?|mba|masters?|phd|studies))\\b`, 'i');
const PLACES = new RegExp(`^(?:which|what) countr(?:y|ies)\\b.*\\b(?:study|apply|applying|consider|considering|aim|aiming|target|targeting|interest you|open to)\\b|^where (?:do|would|are) you (?:like|want|hope|plan|planning|hoping|see yourself)\\b.*\\b${APPLY}`, 'i');

export function replyIdeas(question, { undergrad = false } = {}) {
  const asked = withoutEmoji(question).trim().replace(/^(?:so|and|ok|okay|great|now),?\s+/i, '');
  if (!/\?$/.test(asked) || OWN_WORDS.test(asked)) return [];
  const named = namedChoices(asked);
  if (named.length) return named;
  if (/^(?:what|which) (?:grade|school year|year(?: of (?:high )?school)?) are you\b/i.test(asked)) return ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
  if (PLACES.test(asked)) return ['US', 'UK', 'Canada', 'Europe', 'Open to anywhere'];
  if (DEGREE_TIME.test(asked)) return ['This year', 'Next year', 'Not sure yet'];
  if (/^have you\b.*\b(?:taken|sat|booked|tried)\b.*\b(?:gmat|gre|sat|act|psat|toefl|ielts|admissions? tests?)\b/i.test(asked)) return ['Yes, I have a score', 'Booked, not taken yet', 'Not yet'];
  if (/^(?:what|which|where) (?:should|shall|would you like|do you want|can|will)\b.*\b(?:next|first|today|start|begin)\?$/i.test(asked) && /\b(?:work on|focus|do next|start|begin|look at|tackle|improve)\b/i.test(asked)) return [...(undergrad ? UNDERGRAD_NEXT : GRADUATE_NEXT), 'You choose'];
  if (/\bor\b/i.test(asked)) return [];
  if (/^(?:would you like me|do you want me|want me|shall|should (?:i|we)|ready|can i|may i)\b/i.test(asked)) return ['Yes, please', 'Not now'];
  if (/^(?:do|are|is|have|did|does|has|will|was|were|would) (?:you|your|this|that|it|there|any)\b/i.test(asked)) return ['Yes', 'No'];
  return [];
}
