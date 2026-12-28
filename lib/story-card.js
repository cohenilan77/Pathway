// The application story as the student sees it: a few short parts, read from
// the saved strategy or, for drafts written out before that, from the message.

export const storyReadyMessage = version => (Number(version) > 1
  ? `Your story is updated (version ${version}). Does it feel true?`
  : 'Your story is ready. Does it feel true?');
export const isStoryMessage = text => /^Your story is (?:ready|updated \(version \d+\))\. Does it feel true\?/.test(String(text || '').trim());

export const CONFIRM_STORY = 'This feels true. I confirm this story.';
export const CHANGE_STORY = 'Change this in my story: ';
// The words put in the message box for the student to finish, in their language.
const CHANGE_STORY_IN = { Spanish: 'Cambia esto en mi historia: ' };
const CORRECTION_IN = { Spanish: 'Corrige esto: ' };
export const changeStoryText = language => CHANGE_STORY_IN[language] || CHANGE_STORY;
export const correctionText = language => CORRECTION_IN[language] || 'Correct this: ';
export const asksStoryChange = text => [CHANGE_STORY, ...Object.values(CHANGE_STORY_IN)].some(start => String(text || '').startsWith(start.trim()));

const plain = value => String(value ?? '')
  .replace(/<[^>]+>/g, ' ').replace(/\*\*|__|`/g, '').replace(/^\s*(?:#{1,6}|>|[-*•–]|\d+[.)])\s+/, '').replace(/\s+/g, ' ').trim();

// Whole sentences where they fit, whole words where they do not.
export function short(value, max) {
  const text = plain(value);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > max * 0.45 ? cut.slice(0, end + 1) : `${cut.replace(/[\s,;:–-]+\S*$/, '')}…`;
}

const pick = (item, keys) => {
  for (const key of keys) if (typeof item?.[key] === 'string' && item[key].trim()) return item[key];
  return '';
};
const pair = (item, titleKeys, detailKeys) => {
  if (item && typeof item === 'object') {
    const title = pick(item, titleKeys);
    const detail = pick(item, detailKeys);
    return title || detail ? { title: short(title || detail, 90), detail: title && detail ? short(detail, 200) : '' } : null;
  }
  const text = plain(item);
  if (!text) return null;
  const split = text.match(/^(.{3,70}?)(?::\s+|\s+[–—]\s+)(.+)$/);
  return split ? { title: short(split[1], 90), detail: short(split[2], 200) } : { title: short(text, 160), detail: '' };
};
const pairs = (items, titleKeys, detailKeys) => (Array.isArray(items) ? items : items ? [items] : [])
  .map(item => pair(item, titleKeys, detailKeys)).filter(Boolean);
const words = items => (Array.isArray(items) ? items : items ? [items] : [])
  .map(item => short(typeof item === 'object' ? pick(item, ['title', 'name', 'point', 'label', 'text', 'summary']) : item, 90)).filter(Boolean);

const finish = (view) => {
  const proof = view.proof || [];
  const risks = view.risks || [];
  return {
    ...view,
    proof: proof.slice(0, 3), moreProof: proof.slice(3, 8),
    risks: risks.slice(0, 2), moreRisks: risks.slice(2, 6),
  };
};

export function storyView(strategy, { profile = {}, pitch } = {}) {
  if (!strategy || typeof strategy !== 'object') return null;
  const goals = strategy.goals || {};
  const logic = strategy.educationLogic || {};
  const said = pitch || strategy.admissionsProposition || strategy.recommendedStrategy?.thesis || strategy.paperStory;
  const today = strategy.transition?.from || [profile.currentRole, profile.currentCompany].filter(Boolean).join(', ');
  const map = strategy.emphasisMap || {};
  const view = finish({
    title: short(strategy.memoryTag, 80),
    pitch: short(said, 420),
    path: [['Today', today], ['Next', goals.shortTerm], ['Later', goals.longTerm || goals.intendedImpact]]
      .map(([label, text]) => ({ label, text: short(text, 130) })).filter(item => item.text),
    why: [['Why this degree', logic.whyDegree], ['Why now', logic.whyNow]]
      .map(([title, text]) => ({ title, detail: short(text, 220) })).filter(item => item.detail),
    proof: pairs(strategy.proofInventory, ['title', 'claim', 'point', 'name', 'proof', 'strength'], ['evidence', 'detail', 'proof', 'source', 'impact', 'description']),
    risks: pairs(strategy.riskRegister, ['risk', 'title', 'concern', 'name', 'issue'], ['answer', 'mitigation', 'response', 'preempt', 'plan', 'detail']),
    schools: pairs(strategy.schoolStrategyCards, ['school', 'name', 'schoolName'], ['angle', 'fit', 'whySchool', 'positioning', 'strategy', 'why']),
    lead: words(map.amplify),
    quiet: words(map.quiet),
    others: pairs(strategy.alternatives, ['name', 'label', 'title', 'summary'], ['whyNot', 'reasonRejected', 'rejectedBecause', 'reason', 'why']),
    confirmed: strategy.confirmationStatus === 'confirmed',
  });
  return view.title || view.pitch || view.path.length > 1 ? view : null;
}

const HEADING = /^\s*(?:#{1,6}\s+(.+?)|\*\*([^*]{3,80}?):?\*\*:?)\s*#*\s*$/;
const TITLE = /\b(?:narrative|strategy|story)\b/i;
const PARTS = [
  ['others', /alternativ|rejected|other direction|not chosen/i],
  ['risks', /risk|pre-?empt|concern|weak|gap|question they|objection/i],
  ['quiet', /quiet|play down|de-?emphasi|minimi/i],
  ['lead', /amplify|emphasi/i],
  ['proof', /proof|evidence|strength|differentiat|impact/i],
  ['schools', /school|program/i],
  ['whyNow', /why now|timing/i],
  ['whyDegree', /why (?:an?|this|the)?\s*(?:mba|degree|master|phd|program)|education logic/i],
  ['tag', /memory tag|tagline|remember/i],
  ['later', /long[- ]term/i],
  ['next', /short[- ]term/i],
  ['goals', /goal/i],
  ['pitch', /proposition|pitch|recommend|thesis|core narrative|positioning|investment case|master theme/i],
];
const partOf = heading => PARTS.find(([, pattern]) => pattern.test(heading))?.[0] || 'rest';

// A draft that was written out as text. Null for any other message.
export function storyFromText(value) {
  const text = String(value || '');
  const lines = text.split('\n');
  const headings = lines.filter(line => HEADING.test(line)).length;
  const named = lines.some(line => HEADING.test(line) && TITLE.test(line) && /draft|strategy|narrative/i.test(line));
  if (text.length < 400 || headings < 3 || !named) return null;

  const found = {};
  let part = 'pitch';
  const add = (key, line) => { if (plain(line)) (found[key] ||= []).push(plain(line)); };
  for (const [index, raw] of lines.entries()) {
    // The row above a table's divider only names its columns.
    if (/^\s*\|.*\|\s*$/.test(raw) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[index + 1] || '')) continue;
    if (!raw.trim() || /^\s*(?:[-*_]\s*){3,}$/.test(raw) || /^\s*\|?[\s:|-]+\|?\s*$/.test(raw)) continue;
    const heading = raw.match(HEADING);
    if (heading) {
      const name = plain(heading[1] || heading[2]);
      if (!(TITLE.test(name) && /draft/i.test(name))) part = partOf(name);
      continue;
    }
    const cells = /^\s*\|.*\|\s*$/.test(raw) ? raw.split('|').map(plain).filter(Boolean) : null;
    const line = cells ? `${cells[0]}: ${cells.slice(1).join('. ')}` : raw;
    // "**Short-term goal:** …" names its own part.
    const label = line.match(/^\s*(?:[-*•]\s+|\d+[.)]\s+)?\*\*([^*]{3,60}?):?\*\*:?\s*(.+)$/);
    const own = label ? partOf(label[1]) : 'rest';
    if (own !== 'rest' && own !== part) add(own, label[2]);
    else if (!/does this feel true|what is missing or wrong/i.test(line)) add(part, line);
  }
  const goals = found.goals || [];
  const view = finish({
    title: short(found.tag?.[0]?.replace(/^["“”']|["“”']$/g, ''), 80),
    pitch: short(found.pitch?.join(' '), 420),
    path: [['Next', found.next?.[0] || goals[0]], ['Later', found.later?.[0] || goals[1]]]
      .map(([label, line]) => ({ label, text: short(line, 130) })).filter(item => item.text),
    why: [['Why this degree', found.whyDegree], ['Why now', found.whyNow]]
      .map(([title, line]) => ({ title, detail: short(line?.join(' '), 220) })).filter(item => item.detail),
    proof: pairs(found.proof), risks: pairs(found.risks), schools: pairs(found.schools),
    lead: words(found.lead), quiet: words(found.quiet), others: pairs(found.others),
    confirmed: false,
    full: text.trim(),
  });
  return view.pitch || view.title || view.proof.length ? view : null;
}
