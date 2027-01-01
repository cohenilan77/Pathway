// Universities' own pages, for countries with no open register of programs. First
// the page list a university publishes for search engines, then the links on its
// course lists. One request at a time per site, its robots.txt is followed, and
// a refusal (403 or 429) is final.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { UA as AGENT, each } from './sources.mjs';

const UA = { ...AGENT, 'Accept-Language': 'en' };
async function getFile(url, ms = 15000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms), redirect: 'follow' });
  if (!r.ok) throw new Error(String(r.status));
  const b = Buffer.from(await r.arrayBuffer());
  return (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b).toString('utf8');
}

// ── Page lists ──
const DEG = /(?:^|[-_/.])(?:msc|meng|mphil|mres|llm|llb|mba|emba|phd|dphil|bsc|beng|ba|bba|ma|mpa|mpp|mph|mfa|mmath|mphys|mchem|msci|med|march|mmus|bmus|bfa|barch|edd|engd|dba|mim|mfin|mst|mlitt|master|masters|bachelor|bachelors|doctorate|doctoral)(?:[-_/.]|$)|\b(?:master-?s?-(?:of|in|degree|program)|bachelor-?s?-(?:of|in|degree|program))/i;
const MORE = /(?:^|[-_/])(?:m-sc|b-sc|m-eng|b-eng|m-a|b-a|ll-m|grado-en|grau-en|grau-de|master-en|master-universitario|master-universitari|doctorado-en|licenciatura-em|licenciatura-en|mestrado-em|mestrado|doutoramento-em|licenciatura|magistr\w*|doktor\w*|mesterszak\w*|alapszak\w*|bakalar\w*|masterat|licenta|metaptychiako|diplomski|preddiplomski)(?:[-_/.]|$)/i;
const COURSE = /\/(?:courses?|programmes?|programs?|degrees?|study|studies|undergraduate|postgraduate|graduate|taught|research-degrees?|masters?|bachelors?|degree-finder|course-finder|academics?|education|prospective|admissions?|studium|studiengaenge?|studienangebot|formations?|masters?|grado|grados|posgrado|corsi|en)\//i;
const NOT = /\/(?:news|events?|blog|stories|story|people|staff|profile|profiles|press|media|alumni|jobs?|vacanc|publications?|podcast|video|article|articles|tag|category|author|modules?|units?|nieuws|actualit|aktuelles|notizie|noticias|faq|scholarships?|fees|apply|\d{4}\/\d{2})(?:[/\-.]|$)|\.(?:pdf|jpg|png|docx?)$/i;
const locs = xml => [...xml.matchAll(/<(?:loc|url)>\s*(?:<!\[CDATA\[)?\s*(https?:[^<\]\s]+)/g)].map(m => m[1].replace(/&amp;/g, '&'));
async function site(home) {
  const origin = new URL(home.startsWith('http') ? home : `https://${home}`).origin.replace(/^http:/, 'https:');
  const out = { origin, urls: [], maps: 0, error: '' }; const end = Date.now() + 70000;
  let queue = [];
  try {
    const robots = await getFile(`${origin}/robots.txt`, 10000).catch(e => { if (/403|429/.test(e.message)) throw e; return ''; });
    const star = robots.split(/user-agent:/i).filter(b => /^\s*\*/.test(b)).join('\n');
    if (/^\s*disallow:\s*\/\s*$/im.test(star)) { out.error = 'robots'; return out; }
    queue = [...robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(m => m[1]).map(u => u.startsWith('http') ? u : origin + u);
  } catch (e) { out.error = e.message; return out; }
  if (!queue.length) queue = [`${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`];
  { const host = new URL(origin).hostname.replace(/^www\./, ''); queue.push(...['courses', 'study'].map(h => `https://${h}.${host}/sitemap.xml`), `${origin}/sitemap-index.xml`, `${origin}/sitemap_index.xml`); }
  const seen = new Set(), keep = new Set(); let total = 0;
  const rank = u => /course|program|degree|stud|master|bachelor|postgrad|undergrad|formation/i.test(u) ? 0 : /news|event|people|staff|image|media|blog|post/i.test(u) ? 2 : 1;
  while (queue.length && out.maps < 30 && Date.now() < end) {
    queue.sort((a, b) => rank(a) - rank(b));
    const u = queue.shift(); if (seen.has(u)) continue; seen.add(u);
    try {
      const xml = await getFile(u); out.maps++;
      const l = locs(xml);
      if (/<sitemapindex/i.test(xml)) queue.push(...l); else for (const p of l) { total++; const path = p.replace(/^https?:\/\/[^/]+/, ''); if (!NOT.test(path) && (DEG.test(path) || MORE.test(path)) && (COURSE.test(path) || /course|stud|degree|program/.test(new URL(p).hostname))) keep.add(p); }
    } catch (e) { out.error ||= e.message; if (/403|429/.test(e.message)) break; }
    await new Promise(r => setTimeout(r, 150));
  }
  out.total = total; out.urls = [...keep].slice(0, 4000); return out;
}

// ── Course lists ──
const LIST = /cours|program|degree|stud(?:y|ie|ium|ent|er)|master|bachelor|postgrad|undergrad|graduate|grado|m[aá]ster|posgrado|estudi|oferta|ensino|curso|licenciatura|mestrado|utbildning|uddannelse|education|academ|opleiding|formation|a-z|english|obor|program|szak|felv|specializ|facult|admission|magist|σπουδ|metapt/i;
const SKIP = /news|event|blog|\/people|staff|login|calendar|library|alumni|facebook|twitter|instagram|youtube|linkedin|mailto:|tel:|javascript:|\.(?:pdf|jpe?g|png|docx?|xlsx?|zip|mp4)(?:$|\?)|#|privacy|cookie|career|job|vacan|research-group|sport|accommodation|contact/i;
const DEGREE = /\b(?:M\.?\s?Sc|MEng|M\.?\s?A|MPhil|MRes|LL\.?\s?M|MBA|MPA|MPP|MPH|B\.?\s?Sc|BEng|B\.?\s?A|BBA|LL\.?\s?B|Ph\.?\s?D|DPhil|Master(?:['’]?s)?|Bachelor(?:['’]?s)?|Grado|Grau|M[aá]ster|Licenciatura|Mestrado|Doutoramento|Doctorado|Doctoral)\b/;
const DEGURL = /(?:^|[-_/.])(?:msc|m-sc|meng|ma|mphil|mres|llm|ll-m|mba|mpa|mpp|mph|bsc|b-sc|beng|ba|bba|llb|phd|dphil|master|masters|bachelor|bachelors|grado|grau|licenciatura|mestrado|doutoramento|doctorado)(?:[-_/.]|$)/i;
const unhtml = s => s.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;|&#160;/g, ' ').replace(/&#0?39;|&rsquo;|&#8217;/g, "'").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim();
async function getPage(url) { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(12000), redirect: 'follow' }); if (!r.ok) throw new Error(String(r.status)); if (!/html/.test(r.headers.get('content-type') || '')) throw new Error('not a page'); return { html: (await r.text()).slice(0, 3e6), url: r.url }; }
// A page that is a program by its folder.
const INFOLDER = /\/(?:masters?|bachelors?|postgraduate-taught|undergraduate|licenciatura|mestrado(?:-integrado)?|[\w-]*(?:degree|study)-program(?:me)?s)\/(?:programmes\/|courses\/)?[\w%-]+\/?$/i;
// Course lists that a home page does not lead to.
const STARTS = {
  'ed.ac.uk': ['https://study.ed.ac.uk/programmes/postgraduate-taught', 'https://study.ed.ac.uk/programmes/undergraduate'], 'warwick.ac.uk': ['https://warwick.ac.uk/study/postgraduate/courses/', 'https://warwick.ac.uk/study/undergraduate/courses/'],
  'tcd.ie': ['https://www.tcd.ie/courses/postgraduate/az/', 'https://www.tcd.ie/courses/undergraduate/az/'], 'uni-goettingen.de': ['https://www.uni-goettingen.de/en/3811.html'], 'lmu.de': ['https://www.lmu.de/en/study/all-degrees-and-programs/'],
  'muni.cz': ['https://www.muni.cz/en/bachelors-and-masters-study-programmes'], 'uminho.pt': ['https://www.uminho.pt/EN/education/educational-offer'], 'uni-lj.si': ['https://www.uni-lj.si/en/study/study-programmes'], 'ku.dk': ['https://www.ku.dk/studies/masters', 'https://www.ku.dk/studies/bachelor'], 'auth.gr': ['https://www.auth.gr/en/studies/'],
};
async function crawl(home, seconds = 55, pages = 30) {
  const out = { pages: 0, error: '', links: [] }; const end = Date.now() + seconds * 1000;
  const origin = new URL(home).origin.replace(/^http:/, 'https:'); const base = new URL(origin).hostname.replace(/^www\./, '').split('.').slice(/\.(?:ac|edu|co)\.\w\w$/.test(origin) ? -3 : -2).join('.');
  const rules = {};
  const allowed = async (u) => { const o = u.origin; if (!rules[o]) { try { const r = await fetch(`${o}/robots.txt`, { headers: UA, signal: AbortSignal.timeout(8000) }); if (r.status === 403 || r.status === 429) rules[o] = ['/']; else { const t = r.ok ? await r.text() : ''; const star = t.split(/(?=user-agent:)/i).filter(b => /^user-agent:\s*\*/i.test(b)).join('\n'); rules[o] = [...star.matchAll(/^\s*disallow:\s*(\S+)/gim)].map(m => m[1]); } } catch { rules[o] = []; } } return !rules[o].some(p => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')).test(u.pathname + u.search)); };
  const queue = [[`${origin}/`, 0, 0], ...(STARTS[base] || []).map(url => [url, 20, 0])]; const seen = new Set(); const kept = new Map();
  while (queue.length && out.pages < pages && Date.now() < end) {
    queue.sort((a, b) => b[1] - a[1]); const [url, , depth] = queue.shift(); if (seen.has(url)) continue; seen.add(url);
    try {
      const at = new URL(url); if (!await allowed(at)) { out.blocked = (out.blocked || 0) + 1; if (!out.pages) { out.error = 'robots'; break; } continue; }
      const page = await getPage(url); out.pages++; let here = 0; const next = [];
      for (const m of page.html.matchAll(/<a\b[^>]*?href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
        let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), page.url); } catch { continue; }
        if (!u.hostname.endsWith(base) || SKIP.test(u.href) ) continue; u.hash = ''; const text = unhtml(m[2]).slice(0, 200);
        if (text.length > 3 && (DEGREE.test(text) || DEGURL.test(u.pathname) || INFOLDER.test(u.pathname))) { if (!kept.has(u.href) || kept.get(u.href).length < text.length) { if (!kept.has(u.href)) here++; kept.set(u.href, text); } }
        if (depth < 4 && !seen.has(u.href) && (LIST.test(u.pathname + u.search) || LIST.test(text))) next.push([u.href, text]);
      }
      for (const [href, text] of next) { const s = `${href} ${text}`; let score = (/a-z|all[- ]|course-?(?:finder|search|list)|find[- ]a|degree[- ]programm|programmes?\b|courses\b|studiengaenge|studiengänge|studienangebot|oferta|masters?\b|bachelors?\b|postgraduate|undergraduate|grados|m[aá]steres/i.test(s) ? 5 : 1) + Math.min(6, here / 4) - depth; if (/[?&](?:page|p|start|offset)=\d+/.test(href)) score += here > 5 ? 5 : -2; if (/\/en\b|english/i.test(href)) score += 1; if (DEGURL.test(new URL(href).pathname) && !/masters?\/?$|bachelors?\/?$|programmes?\/?$/.test(href)) score -= 5; queue.push([href, score, depth + 1]); }
    } catch (e) { out.error ||= e.message; if (/403|429/.test(e.message)) break; }
    await new Promise(r => setTimeout(r, 200));
  }
  out.links = [...kept].slice(0, 2500); return out;
}

const NO_REGISTER = 'gb ie de at be bg cy cz dk ee es gr hr hu lt lu lv mt pt ro si sk'.split(' ');
// Reads the sites of each country's first `most` universities into the cache.
export async function readSites(save, cache, { countries = NO_REGISTER, most = 110, atOnce = 14, again = false, say = () => {} } = {}) {
  const jobs = countries.filter(cc => NO_REGISTER.includes(cc)).flatMap(cc => JSON.parse(readFileSync(path.join(cache, `openalex/${cc}.json`), 'utf8')).results.filter(row => row.homepage_url).slice(0, most).map(row => ({ cc, row, id: row.id.split('/').pop() })));
  const has = name => !again && existsSync(path.join(cache, name));
  let done = 0;
  await each(jobs, atOnce, async ({ cc, row, id }) => {
    const map = `sites/${cc}-${id}.json`; const list = `lists/${cc}-${id}.json`;
    let found = has(map) ? JSON.parse(readFileSync(path.join(cache, map), 'utf8')) : null;
    if (!found) { found = await site(row.homepage_url).catch(error => ({ error: error.message, urls: [] })); save(map, { name: row.display_name, c: cc, ...found }); }
    if ((found.urls || []).length < 25 && !/403|429|robots/.test(found.error || '') && !has(list)) save(list, { name: row.display_name, home: row.homepage_url, ...await crawl(row.homepage_url).catch(error => ({ error: error.message, links: [] })) });
    done += 1; if (done % 50 === 0) say(`${done} of ${jobs.length} university sites read`);
  });
}
