// Openings from the whole web, and LinkedIn's public listings as a web search
// has them. A job is shown as open only when its own page was opened just now
// and reads as open. LinkedIn's pages are not opened: they are given as links.
import { createHash } from 'node:crypto';
import { getStore } from '../store.js';
import { DATA_ONLY, FINDER, ask, readJson, searched } from './ask.js';
import { dateIn } from './facts.js';
import { clip, isIn, list } from './text.js';

const DAY = 86400000;
const KEEP_SECONDS = 45 * 86400;
const OLD_DAYS = 120;
const MAX_TEXT = 9000;
const CLOSED = /no longer (?:accepting|available|open|active|exists?)|(?:job|position|vacancy|role|posting|advert|listing|opportunity)\s+(?:has |have |is |was |are )?(?:now |already |been |since )*(?:closed|expired|filled|removed|ended)|applications?\s+(?:for this \w+ )?(?:are |have |is )?(?:now )?closed|not accepting applications|המשרה (?:אינה|לא|כבר לא) |המשרה (?:נסגרה|אוישה)/i;

const site = (url) => { try { const at = new URL(url); return at.protocol === 'https:' ? at.hostname.toLowerCase().replace(/^www\./, '') : ''; } catch { return ''; } };
const isLinkedIn = url => /(?:^|\.)linkedin\.com$/.test(site(url));
const bare = (url) => { try { const at = new URL(url); at.hash = ''; return at.href; } catch { return ''; } };

export const webKey = url => `web:page:${createHash('sha256').update(bare(url)).digest('hex').slice(0, 24)}`;
const adKey = key => `job-ad:${key}`;
// The ad as it was read, for preparing an application later.
export const savedAd = key => (/^web:page:[0-9a-f]{24}$/.test(key) ? getStore().get(adKey(key)).catch(() => null) : null);

const pagesIn = blocks => new Map(blocks.filter(block => block.type === 'web_fetch_tool_result' && block.content?.type === 'web_fetch_result' && block.content.content?.source?.type === 'text')
  .map(block => [bare(block.content.url), `${block.content.content.title || ''}\n${block.content.content.source.data || ''}`]));

// The jobs a model read, kept only when the page itself says so and is open.
export function readJobs(json, pages, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  const seen = new Set();
  return list(json?.jobs).flatMap((job) => {
    const url = bare(job.url);
    const text = pages.get(url);
    if (!text || !site(url) || isLinkedIn(url) || seen.has(url) || CLOSED.test(text) || text.trim().length < 300) return [];
    if (!isIn(job.title, text) || !isIn(job.company, text)) return [];
    const said = part => (isIn(part?.quote, text) ? dateIn(part.date, part.quote) : null);
    const posted = said(job.posted);
    const closes = said(job.closes);
    if (closes?.year && closes.date < today) return [];
    if (posted?.year && (now - Date.parse(posted.date) > OLD_DAYS * DAY || posted.date > today)) return [];
    seen.add(url);
    return [{
      key: webKey(url), url, title: clip(job.title, 160), company: clip(job.company, 100), place: isIn(job.place, text) ? clip(job.place, 160) : '',
      posted: posted?.year ? posted.date : '', closes: closes?.year ? closes.date : '', site: site(url), text: text.slice(0, MAX_TEXT),
    }];
  });
}

export async function webJobs({ user, role, place, skip = [], now = Date.now() }) {
  const { json, blocks } = await ask({
    user, feature: 'career_web_search', model: FINDER, maxTokens: 2500,
    system: `You find job openings on the open web. Make up to 3 different short searches with web_search: the title with the place, then close and more common titles with the place, in the language employers there use. Then open the most promising pages with web_fetch, up to 5: each must be the page of one single job, on an employer's own site or a job site, never a list of jobs. ${DATA_ONLY}
Then answer only with JSON: {"jobs":[{"url":"address of the page you opened","title":"copied exactly","company":"copied exactly","place":"copied exactly","posted":{"date":"YYYY-MM-DD","quote":"copied exactly from the page, with the date in it"},"closes":{"date":"YYYY-MM-DD","quote":"copied exactly from the page, with the date in it"}}]}
Leave out "posted" or "closes" when the page gives no date. Leave out a job whose page says it is closed, filled or expired, and one that is in another place. Never write a job from memory.`,
    content: `Job title: ${role}\nPlace: ${place}\nToday: ${new Date(now).toISOString().slice(0, 10)}`,
    tools: [
      { type: 'web_search_20250305', name: 'web_search', max_uses: 3, blocked_domains: ['linkedin.com'] },
      { type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 5, max_content_tokens: 4500 },
    ],
  });
  const results = searched(blocks);
  const jobs = readJobs(json, pagesIn(blocks), now).filter(job => !skip.includes(job.key));
  await Promise.all(jobs.map(job => getStore().set(adKey(job.key), { title: job.title, company: job.company, place: job.place, text: job.text }, { ex: KEEP_SECONDS }).catch(() => {})));
  // Pages it wanted to open and could not are still worth a look.
  const refused = new Set(blocks.filter(block => block.type === 'web_fetch_tool_result' && block.content?.type === 'web_fetch_tool_result_error' && ['url_not_allowed', 'url_not_accessible'].includes(block.content.error_code)).map(block => block.tool_use_id));
  const wanted = new Set(blocks.filter(block => block.type === 'server_tool_use' && refused.has(block.id)).map(block => bare(block.input?.url)));
  return { jobs, links: linksOf(results.filter(item => wanted.has(bare(item.url))), now).slice(0, 2) };
}

function linksOf(results, now) {
  const seen = new Set();
  return results.flatMap((item) => {
    const url = bare(item.url);
    const title = clip(String(item.title || '').replace(/\s*[|–-]\s*LinkedIn.*$/i, '').replace(/^[\d.,+]+\s+(?=\D)/, '').replace(/\s*\d*\s*\((?:[\d,.+]+ )?(?:new|חדש\p{L}*)\)\s*$/iu, ''), 160);
    const age = now - Date.parse(item.page_age || '');
    if (!site(url) || !title || seen.has(url) || age > OLD_DAYS * DAY) return [];
    seen.add(url);
    return [{ url, title, site: isLinkedIn(url) ? 'LinkedIn' : site(url) }];
  });
}

export async function linkedInJobs({ user, role, place, now = Date.now() }) {
  const { text, blocks } = await ask({
    user, feature: 'career_linkedin_search', model: FINDER, maxTokens: 900,
    system: `You look for LinkedIn job pages with the web_search tool. Make up to 2 short searches: the title with the place, then a close, more common title with the place. ${DATA_ONLY}
Then answer only with JSON: {"urls":["up to 4 addresses from the results, best first"]}. Choose only pages of jobs, single jobs before lists of jobs, for that place and for this or close work. Leave the list empty when none fits.`,
    content: `Job title: ${role}\nPlace: ${place}`,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2, allowed_domains: ['linkedin.com'] }],
  });
  const results = searched(blocks).filter(item => isLinkedIn(item.url) && new URL(item.url).pathname.startsWith('/jobs/'));
  const picked = (Array.isArray(readJson(text)?.urls) ? readJson(text).urls : []).map(url => bare(url));
  return linksOf(picked.flatMap(url => results.find(item => bare(item.url) === url) || []), now).slice(0, 3);
}
