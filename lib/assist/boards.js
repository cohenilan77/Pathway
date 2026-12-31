// Public job boards that answer without a key. A job is only ever shown after
// its own board has said, just now, that it is still open.
const TIMEOUT_MS = 8000;
const MAX_TEXT = 9000;
const SITE = /^(?:[A-Za-z0-9._-]|%20){1,80}$/;

export const JOB_DOMAINS = ['job-boards.greenhouse.io', 'job-boards.eu.greenhouse.io', 'boards.greenhouse.io', 'jobs.lever.co', 'jobs.eu.lever.co', 'jobs.ashbyhq.com'];

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', bull: '•' };
const decode = text => String(text || '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name) => {
  if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
});
// Some boards send their HTML escaped, so it is decoded before and after.
export const htmlToText = html => decode(decode(html).replace(/<(?:br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' '))
  .replace(/[ \t]+/g, ' ').replace(/ ?\n[\n ]*/g, '\n').trim();

const nice = site => site.replace(/%20/g, ' ').replace(/[-_.]+/g, ' ').replace(/\b\p{L}/gu, letter => letter.toUpperCase()).trim();
const day = (value) => {
  const time = typeof value === 'number' ? value : Date.parse(value || '');
  return Number.isFinite(time) && time > 0 ? new Date(time).toISOString().slice(0, 10) : '';
};
const cut = (value, limit) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, limit);

// { board, site, id? } for an address on one of the boards, otherwise null.
export function readJobUrl(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || !JOB_DOMAINS.includes(url.hostname)) return null;
  const [site, second, third] = url.pathname.split('/').filter(Boolean);
  if (!site || !SITE.test(site) || /^\.+$/.test(site) || site === 'embed') return null;
  if (url.hostname.endsWith('greenhouse.io')) return { board: 'greenhouse', site, ...(second === 'jobs' && /^\d+$/.test(third || '') ? { id: third } : {}) };
  const id = /^[0-9a-f-]{36}$/i.test(second || '') ? { id: second } : {};
  return { board: url.hostname.endsWith('lever.co') ? 'lever' : 'ashby', site, ...(url.hostname === 'jobs.eu.lever.co' ? { eu: true } : {}), ...id };
}

export const jobKey = ref => `${ref.board}:${ref.site}:${ref.id}`;
// The way back from a key, for a job saved earlier.
export function readJobKey(key, url) {
  const [board, site, id] = String(key || '').split(':');
  if (!['greenhouse', 'lever', 'ashby'].includes(board) || !SITE.test(site || '') || /^\.+$/.test(site) || !/^[0-9a-z-]{1,60}$/i.test(id || '')) return null;
  return { board, site, id, ...(readJobUrl(url)?.eu ? { eu: true } : {}) };
}

async function getJson(url, get) {
  const res = await get(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`job board ${res.status}`);
  return res.json();
}

const address = ref => ({
  greenhouse: `https://boards-api.greenhouse.io/v1/boards/${ref.site}/jobs`,
  lever: `https://api${ref.eu ? '.eu' : ''}.lever.co/v0/postings/${ref.site}`,
  ashby: `https://api.ashbyhq.com/posting-api/job-board/${ref.site}`,
}[ref.board]);

function shape(ref, raw) {
  const greenhouse = ref.board === 'greenhouse';
  const lever = ref.board === 'lever';
  const id = String(raw.id);
  const link = greenhouse ? raw.absolute_url : lever ? raw.hostedUrl : raw.jobUrl;
  if (!/^https:\/\//.test(link || '')) return null;
  const places = greenhouse ? [raw.location?.name] : lever ? [raw.categories?.location, ...(raw.categories?.allLocations || [])]
    : [raw.location, ...(raw.secondaryLocations || []).map(item => item?.location)];
  const kind = greenhouse ? '' : raw.workplaceType || (raw.isRemote ? 'Remote' : '');
  const place = [...new Set(places.filter(Boolean))].slice(0, 4).join(', ');
  const text = greenhouse ? htmlToText(raw.content)
    : lever ? [raw.descriptionPlain, ...(raw.lists || []).map(list => `${list.text}\n${htmlToText(list.content)}`), raw.additionalPlain].filter(Boolean).join('\n')
      : raw.descriptionPlain || htmlToText(raw.descriptionHtml);
  return {
    key: jobKey({ ...ref, id }), url: link, title: cut(greenhouse || !lever ? raw.title : raw.text, 160), company: cut(raw.company_name || nice(ref.site), 100),
    place: cut(/remote/i.test(kind) && !/remote/i.test(place) ? `${place}${place ? ', ' : ''}Remote` : place, 160),
    posted: day(greenhouse ? raw.first_published : lever ? raw.createdAt : raw.publishedAt),
    text: String(text || '').slice(0, MAX_TEXT),
  };
}

// The job as its board has it now, or null when it is closed.
export async function openJob(ref, get = fetch) {
  if (!ref?.id) return null;
  if (ref.board === 'ashby') {
    const board = await getJson(address(ref), get);
    const raw = (board?.jobs || []).find(job => String(job.id).toLowerCase() === ref.id.toLowerCase() && job.isListed !== false);
    return raw ? shape(ref, raw) : null;
  }
  const raw = await getJson(`${address(ref)}/${ref.id}`, get);
  return raw?.id ? shape(ref, raw) : null;
}

const words = text => String(text || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
const COMMON = new Set(['and', 'the', 'for', 'senior', 'junior', 'lead', 'head', 'manager', 'director', 'associate', 'specialist']);

// Openings of one employer whose title is close to the role looked for.
export async function boardJobs(ref, role, get = fetch) {
  const body = await getJson(ref.board === 'lever' ? `${address(ref)}?mode=json` : address(ref), get);
  const list = Array.isArray(body) ? body : body?.jobs || [];
  const wanted = words(role);
  const telling = wanted.filter(word => !COMMON.has(word));
  return list.filter(job => job?.isListed !== false).map((job) => {
    const title = words(job.title || job.text);
    return { id: String(job.id), score: wanted.filter(word => title.includes(word)).length, telling: !telling.length || telling.some(word => title.includes(word)) };
  }).filter(job => job.score && job.telling).sort((a, b) => b.score - a.score).slice(0, 3).map(job => ({ ...ref, id: job.id }));
}

const settled = async (items, run) => (await Promise.allSettled(items.map(run))).flatMap(result => (result.status === 'fulfilled' && result.value ? [result.value].flat() : []));

// Addresses found by a search, as jobs that are open right now.
export async function openJobs(urls, { role = '', skip = [], limit = 12, get = fetch } = {}) {
  const refs = urls.map(readJobUrl).filter(Boolean);
  const boards = [...new Map(refs.filter(ref => !ref.id).map(ref => [`${ref.board}:${ref.site}`, ref])).values()].slice(0, 5);
  const more = await settled(boards, ref => boardJobs(ref, role, get));
  const unique = [...new Map([...refs.filter(ref => ref.id), ...more].map(ref => [jobKey(ref), ref])).values()].filter(ref => !skip.includes(jobKey(ref)));
  const open = await settled(unique.slice(0, 20), ref => openJob(ref, get));
  return open.filter(job => job.title && job.text).slice(0, limit);
}
