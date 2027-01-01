// What a UK program asks for, read from its own page: a degree class for a
// master's or a doctorate, A-level grades for a bachelor's. A grade counts only
// next to a heading about entry, so words elsewhere on a page are not taken for
// one. One page at a time per site, its robots.txt is followed, and a refusal
// (403 or 429) is final.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { UA as AGENT } from './sources.mjs';

const UA = { ...AGENT, 'Accept-Language': 'en' };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export const pageText = html => html.replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;|&#160;/g, ' ').replace(/&#0?39;|&rsquo;|&#8217;/g, "'")
  .replace(/&#(\d+);/g, (all, code) => (code < 0x110000 ? String.fromCodePoint(+code) : ' ')).replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim();

// ── Reading a page ──
const HEADING = /\b(?:entry (?:requirements?|standard|criteria)|typical (?:uk )?(?:entry|offer|a[- ]?level)|(?:uk )?degree (?:requirements?|classification)|academic (?:entry )?(?:requirements?|qualifications?)|standard entry|minimum qualifications?|standard offer|(?:required |minimum offer )?a[- ]?levels?(?= ?:| requirements?| grades?| offer| typical| [A-E*]{3}))/gi;
const CLASS = /\b(?:(first[- ]class|1st[- ]class|first(?=,? (?:or|and) (?:an? |good |strong )?(?:upper|second|2[:.])))|(upper[- ]second|2[:.]1)|(lower[- ]second|2[:.]2|2nd class|second[- ]class))(?![\d.]?\d)/gi;
const ABOUT_DEGREE = /degree|hono(?:u)?rs|bachelor|hons|classification|BA\b|BSc|LLB|undergraduate|division|equivalent/i;

function classIn(part) {
  const found = [...part.matchAll(CLASS)].map(match => ({ at: match.index, end: match.index + match[0].length, text: match[0], value: match[1] ? 'First' : match[2] ? '2:1' : '2:2' }))
    // "first-class facilities", "your first year", "version 2.1".
    .filter(item => (/^2:/.test(item.text) ? true : ABOUT_DEGREE.test(part.slice(Math.max(0, item.at - 50), item.end + 45))));
  // All three in a row explain the grades, rather than ask for one.
  if (new Set(found.slice(0, 3).map(item => item.value)).size === 3 && found[2].at - found[0].at < 130) return null;
  const first = found[0]; if (!first) return null;
  // "a first or upper second", "2:1 or first": the lower one is what is asked.
  const near = found.find(item => item !== first && item.at - first.end < 45 && /\b(?:or|to|minimum)\b|\//i.test(part.slice(first.end, item.at)));
  return near && first.value === 'First' ? near.value : first.value;
}

const GRADES = /(?<![A-Za-z*])((?:A\*|[A-E]){3})(?:\s*(?:-|–|—|to|\/|or)\s*((?:A\*|[A-E]){3}))?(?![A-Za-z*])/g;
const LOWERED = /contextual|widening|reduced|access to|lower offer|foundation|eligib|highers?\b|sitting|btec/i;
const worth = grades => grades.match(/A\*|[A-E]/g).reduce((sum, mark) => sum + { 'A*': 6, A: 5, B: 4, C: 3, D: 2, E: 1 }[mark], 0);

function gradesIn(part) {
  for (const match of part.matchAll(GRADES)) {
    const before = part.slice(Math.max(0, match.index - 45), match.index);
    if (LOWERED.test(before)) continue;
    // Best grade first, as offers are written; DDD is how a BTEC is written.
    const real = [match[1], match[2]].filter(Boolean).every(grades => !/E|^DDD$/.test(grades) && grades.match(/A\*|[A-E]/g).every((mark, at, all) => !at || worth(all[at - 1]) >= worth(mark)));
    if (!real) continue;
    // The broadcaster, a word such as "ACE", or a list of letters.
    const exact = !/^(?:BBC|ABC|ACE|BAD|BED|DAD|CAD|BEE|ADD|ACC)$/.test(match[1]) || match[2] || /a[- ]?levels?[^.]{0,30}$|offer:?\s*$|requirements?:?\s*$|grades?:?\s*$/i.test(before);
    if (!exact) continue;
    const pair = [match[1], match[2]].filter(Boolean).sort((a, b) => worth(b) - worth(a));
    return [...new Set(pair)].join('-');
  }
  return null;
}

// '' when the page does not say it plainly.
export function entryOf(text, kind) {
  const said = String(text || '');
  const read = kind === 'b' ? gradesIn : classIn;
  for (const match of said.matchAll(HEADING)) {
    const found = read(said.slice(match.index, match.index + (kind === 'b' ? 260 : 420)));
    if (found) return found;
  }
  return '';
}

// ── Reading the sites ──
async function rulesOf(origin) {
  try {
    const reply = await fetch(`${origin}/robots.txt`, { headers: UA, signal: AbortSignal.timeout(10000) });
    if ([403, 429].includes(reply.status)) return { no: ['/'], ms: 0 };
    const star = (reply.ok ? await reply.text() : '').split(/(?=user-agent:)/i).filter(block => /^user-agent:\s*\*/i.test(block)).join('\n');
    return { no: [...star.matchAll(/^\s*disallow:\s*(\S+)/gim)].map(match => match[1]), ms: 1000 * Number(star.match(/crawl-delay:\s*([\d.]+)/i)?.[1] || 0) };
  } catch { return { no: ['/'], ms: 0 }; }
}
const blocked = (rules, at) => rules.no.some(rule => new RegExp(`^${rule.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}`).test(at));

// { [page]: entry } for the programs given, kept in the cache as it goes.
export async function readEntry(save, cache, schools, { again = false, say = () => {} } = {}) {
  const file = 'entry/gb.json'; const held = existsSync(path.join(cache, file)) ? JSON.parse(readFileSync(path.join(cache, file), 'utf8')) : {};
  const rules = {};
  await Promise.all(schools.filter(school => school.country === 'UK').map(async (school) => {
    let failed = 0;
    for (const program of school.programs) {
      if (!program.url || (!again && held[program.url] !== undefined)) continue;
      const at = new URL(program.url); rules[at.origin] ||= await rulesOf(at.origin);
      if (blocked(rules[at.origin], at.pathname + at.search)) continue;
      try {
        const reply = await fetch(program.url, { headers: UA, signal: AbortSignal.timeout(15000) });
        if ([403, 429].includes(reply.status)) break;
        if (!reply.ok) throw new Error(String(reply.status));
        held[program.url] = entryOf(pageText((await reply.text()).slice(0, 3e6)), program.kind); failed = 0;
      } catch { failed += 1; if (failed > 12) break; }
      await wait(Math.max(350, rules[at.origin].ms));
    }
    save(file, held); say(`${school.name}: read`);
  }));
  return held;
}
