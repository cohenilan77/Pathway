// The helpers that work from the person's own file and the open web: job titles,
// open jobs, a prepared application, better CV lines and a school's own facts.
// Everything is worked out from what is saved, and saved again under `planner`.
import { requireAiAccess } from '../lib/ai-access.js';
import { traced } from '../lib/ai-call.js';
import { useOne } from '../lib/assist/limits.js';
import { background, findJobs, prepareApplication, suggestRoles } from '../lib/assist/career.js';
import { openJob, readJobKey } from '../lib/assist/boards.js';
import { savedAd } from '../lib/assist/web-jobs.js';
import { answeredLine, weakLines } from '../lib/assist/lines.js';
import { cachedFacts, lookUpFacts } from '../lib/assist/facts.js';
import { clip } from '../lib/assist/text.js';
import { JOBS, LINES, ROLES, appKey, factsKey } from '../lib/career-path.js';
import { getUserData } from '../lib/db.js';
import { getStore } from '../lib/store.js';
import { degreeInfo } from '../lib/degrees.js';
import { hasPlan } from '../lib/plans.js';
import { keepPlanner } from '../lib/keep-review.js';
import { LANGUAGES } from '../src/constants.js';

const MAX_AD = 12000;
const HELD_SECONDS = 210;
const refusal = (status, error, refused) => Object.assign(new Error(error), { status, refused });
const text = (value, max, name) => {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw refusal(400, `${name} must be text.`);
  if (value.length > max) throw refusal(413, `${name} is too long.`);
  return value.trim();
};
const USED = {
  roles: 'You have used your role suggestions for now.', jobs: 'You have used your job searches for now.', prepare: 'You have used your prepared applications for now.',
  lines: 'You have used your CV line fixes for now.', facts: 'You have used your school look-ups for now.',
};

// One use, handed back when nothing came of it.
async function counted(kind, user, run, free = () => false) {
  const use = await useOne(kind, user);
  if (!use.ok) {
    if (use.reason !== 'plan') throw refusal(503, 'This is not available right now. Please try again later.');
    throw refusal(403, USED[kind], use.plan === 'free' ? 'plan' : use.span);
  }
  try {
    const result = await run();
    if (!result || free(result)) await use.release();
    return result;
  } catch (error) {
    await use.release();
    throw error;
  }
}

const actions = {
  async roles({ user, saved, body, language, at }) {
    const { careerWant, careerDirection, careerPlace: place } = saved.profile || {};
    // A direction saved before this path began says what they want.
    const want = careerWant || (careerDirection ? `A job in ${careerDirection}` : '');
    if (!want || !place) throw refusal(400, 'Say what you want next and where first.');
    const own = background(saved);
    if (!own.cv && !own.answers) throw refusal(400, 'Add your CV first.');
    const refused = Array.isArray(body.refused) ? body.refused.filter(item => typeof item === 'string').map(item => item.slice(0, 80)).slice(-12) : [];
    const items = await counted('roles', user, async () => {
      const found = await suggestRoles({ user, own, want: clip(want, 80), place: clip(place, 80), refused, language });
      return found.length ? found : null;
    });
    return items && { [ROLES]: { at, items, place, want } };
  },

  async jobs({ user, saved, body, language, at }) {
    const role = text(body.role, 80, 'The job title');
    const place = clip(saved.profile?.careerPlace, 80);
    if (!role || !place) throw refusal(400, 'Choose a job title first.');
    const skip = Object.entries(saved.planner || {}).filter(([key, value]) => key.startsWith('job-no:') && value).map(([key]) => key.slice(7));
    const found = await counted('jobs', user, async () => {
      const all = await findJobs({ user, own: background(saved), role, place, skip, language });
      return all.items.length || all.links.length ? all : null;
    }, all => !all.items.length || !!all.partial); // Links alone, or half a search, are not counted.
    // Jobs found earlier for the same role stay when this search has only links.
    const before = saved.planner?.[JOBS];
    if (found && !found.items.length && before?.items?.length && before.role === role && before.place === place) return { [JOBS]: { ...before, links: found.links, partial: found.partial, at, checked: before.checked || before.at } };
    return found && { [JOBS]: { at, role, place, ...found } };
  },

  async prepare({ user, saved, body, language, at }) {
    const own = background(saved);
    if (!own.cv && !own.answers) throw refusal(400, 'Add your CV first.');
    const pasted = text(body.ad, MAX_AD, 'The job ad');
    const listed = pasted ? null : saved.planner?.[JOBS]?.items?.find(job => job.key === body.key);
    if (!pasted && !listed) throw refusal(400, 'Choose a job first.');
    if (pasted && pasted.length < 200) throw refusal(400, 'Paste the whole job ad, with what they ask for.');
    let job = { text: pasted };
    if (listed) {
      const web = listed.key.startsWith('web:');
      job = web ? await savedAd(listed.key) : await openJob(readJobKey(listed.key, listed.url));
      if (!job && web) throw refusal(410, 'I no longer have this ad. Open the job and paste its text here.', 'closed');
      if (!job) throw refusal(410, 'This job has just closed. Choose another one.', 'closed');
    }
    const made = await counted('prepare', user, () => prepareApplication({ user, own, job, name: clip(saved.profile?.name || user.name, 80), language }));
    if (!made) return null;
    const key = listed ? listed.key : `pasted:${at}`;
    return { [appKey(key)]: { at, key, url: listed?.url || '', place: listed?.place || '', ...made } };
  },

  async lines({ user, saved, body, language, at }) {
    if (!String(saved.cvText || '').trim()) throw refusal(400, 'Add your CV first.');
    const before = saved.planner?.[LINES] || {};
    const no = [...new Set([...(before.no || []), ...(Array.isArray(body.no) ? body.no : []).filter(item => typeof item === 'string').map(item => item.slice(0, 500))])].slice(-30);
    const profile = saved.profile || {};
    const goal = profile.category === 'Personal Development' ? `a new job: ${clip(profile.careerWant, 80)}` : `${degreeInfo(profile).name || profile.degree || 'a degree'} application`;
    const items = await counted('lines', user, async () => {
      const found = await weakLines({ user, cvText: saved.cvText, goal, skip: [...no, ...(before.items || []).map(item => item.line)], count: hasPlan(user, 'ai') ? 2 : 1, language });
      return found.length ? found : null;
    });
    return items && { [LINES]: { at, items, no } };
  },

  async answer({ user, saved, body, language, at }) {
    const answer = text(body.answer, 1000, 'Your answer');
    const before = saved.planner?.[LINES];
    const item = before?.items?.[Number(body.index)];
    if (!item?.ask || !answer) throw refusal(400, 'Write a short answer first.');
    const better = await answeredLine({ user, cvText: saved.cvText, line: item.line, question: item.ask, answer, language });
    return better ? { [LINES]: { ...before, at, items: before.items.map(other => (other === item ? { ...other, better, ask: '', answer } : other)) } } : null;
  },

  async facts({ user, saved, body, at }) {
    const school = text(body.school, 160, 'The school name');
    if (!school || !(saved.chosenSchools || []).includes(school)) throw refusal(400, 'Choose this school first.');
    const degree = saved.profile?.category === 'Undergraduate' ? 'Undergraduate' : clip(saved.profile?.degree || saved.profile?.category, 60);
    const facts = await cachedFacts(school, degree) || await counted('facts', user, () => lookUpFacts({ user, school, degree }));
    return facts && { [factsKey(school)]: { ...facts, at } };
  },
};

const NOTHING = {
  roles: 'I could not suggest roles just now.', jobs: 'I found no open job I could confirm.', prepare: 'I could not prepare it.',
  lines: 'I found no line to improve just now.', answer: 'I could not write it from that answer. Add one more detail.', facts: 'I could not find this on the school’s own pages.',
};

async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const user = await requireAiAccess(req, res, { name: 'assist', limit: 25 });
  if (!user) return undefined;
  const body = req.body || {};
  const run = Object.hasOwn(actions, body.action) ? actions[body.action] : null;
  if (!run) return res.status(400).json({ error: 'Unknown request.' });
  // Two taps, or two open pages, are one piece of work.
  const held = `assist-busy:${user.id}`;
  let holding = false;
  try {
    holding = !!(await getStore().set(held, 1, { nx: true, ex: HELD_SECONDS }));
    if (!holding) return res.status(409).json({ error: 'I am still working on the last one.', refused: 'working' });
    const saved = (await getUserData(user.id)) || {};
    const at = Number.isSafeInteger(body.askedAt) && body.askedAt > 0 ? body.askedAt : Date.now();
    const language = LANGUAGES.includes(body.language) ? body.language : undefined;
    const planner = await run({ user, saved, body, language, at });
    if (!planner) return res.status(200).json({ nothing: NOTHING[body.action] });
    const kept = await keepPlanner(user.id, planner, saved.sessionId).catch((error) => { console.error('[assist] not kept:', error.message); return planner; });
    // A new session began in the meantime: this belongs to the one before it.
    if (!kept) return res.status(409).json({ error: 'You started a new session.', refused: 'replaced' });
    return res.status(200).json({ planner: kept });
  } catch (error) {
    if (error.status && error.refused !== undefined) return res.status(error.status).json({ error: error.message, refused: error.refused });
    if (error.status && error.status < 500 && !error.headers && !error.error) return res.status(error.status).json({ error: error.message });
    console.error('[assist]', error.message);
    return res.status(502).json({ error: 'This did not come through. Please try again.' });
  } finally {
    if (holding) await getStore().del(held).catch(() => {});
  }
}

export default traced('assist', handler, { callMs: 110_000, budgetMs: 185_000 });
